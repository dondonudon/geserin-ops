import "server-only";

import { chunk } from "@/lib/search-console/normalize";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/types";
import { adsIsConfigured, buildCampaignQuery, searchStream } from "./client";
import { normalizeCampaignRows } from "./normalize";
import type { AdsCampaignRow } from "./types";

/**
 * Google Ads synchronization service.
 *
 * Same lifecycle as the SEO/GA4 services: overlap guard, run log, batched
 * idempotent upserts, and an injectable store so it is testable without Google
 * or the database.
 *
 * It differs in one deliberate way — **dormancy is a first-class outcome**. An
 * account with no Ads credentials, or with no campaign that has ever served,
 * produces `status: "skipped"` or a `success` run with zero rows. Neither is a
 * failure, so the daily cron never goes red while the owner is still setting up
 * billing, and the platform starts producing data on its own the first day a
 * campaign serves.
 */

type Db = ReturnType<typeof createAdminClient>;
type CampaignDailyInsert = Database["public"]["Tables"]["ads_campaign_daily"]["Insert"];

export const STALE_RUN_MS = 30 * 60 * 1000;
export const UPSERT_BATCH_SIZE = 500;

export type AdsSyncType = "scheduled" | "manual" | "backfill";

export type SyncAdsInput = {
	customerId: string;
	startDate: string;
	endDate: string;
	syncType: AdsSyncType;
	label?: string;
};

export type AdsSyncResult =
	| { status: "skipped"; reason: string }
	| {
			status: "success";
			syncRunId: string;
			customerId: string;
			startDate: string;
			endDate: string;
			campaignRowsSynced: number;
			skippedRows: number;
	  };

export class AdsSyncConflictError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "AdsSyncConflictError";
	}
}

// ---------------------------------------------------------------------------
// Store abstraction
// ---------------------------------------------------------------------------

export interface AdsSyncStore {
	ensureCustomer(customerId: string, label: string): Promise<void>;
	getActiveRun(customerId: string): Promise<{ id: string; started_at: string } | null>;
	failRun(runId: string, message: string): Promise<void>;
	startRun(input: {
		customerId: string;
		syncType: AdsSyncType;
		startDate: string;
		endDate: string;
	}): Promise<string>;
	upsertCampaignDaily(rows: CampaignDailyInsert[]): Promise<void>;
	finishRun(
		runId: string,
		patch: { status: "success"; campaignRowsSynced: number; metadata: Record<string, unknown> },
	): Promise<void>;
}

export function createSupabaseAdsStore(db: Db = createAdminClient()): AdsSyncStore {
	return {
		async ensureCustomer(customerId, label) {
			const { error } = await db
				.from("ads_customers")
				.upsert({ customer_id: customerId, label }, { onConflict: "customer_id" });
			if (error) throw error;
		},
		async getActiveRun(customerId) {
			const { data, error } = await db
				.from("ads_sync_runs")
				.select("id, started_at")
				.eq("customer_id", customerId)
				.eq("status", "running")
				.order("started_at", { ascending: false })
				.limit(1)
				.maybeSingle();
			if (error) throw error;
			return data;
		},
		async failRun(runId, message) {
			const { error } = await db
				.from("ads_sync_runs")
				.update({
					// "skipped" is a valid terminal state, but a thrown failure is a
					// real failure; keep it distinguishable.
					status: "failed",
					error_message: message.slice(0, 500),
					completed_at: new Date().toISOString(),
				})
				.eq("id", runId);
			if (error) throw error;
		},
		async startRun(input) {
			const { data, error } = await db
				.from("ads_sync_runs")
				.insert({
					customer_id: input.customerId,
					sync_type: input.syncType,
					status: "running",
					start_date: input.startDate,
					end_date: input.endDate,
				})
				.select("id")
				.single();
			if (error) throw error;
			return data.id;
		},
		async upsertCampaignDaily(rows) {
			const { error } = await db
				.from("ads_campaign_daily")
				.upsert(rows, { onConflict: "customer_id,metric_date,campaign_id" });
			if (error) throw error;
		},
		async finishRun(runId, patch) {
			const { error } = await db
				.from("ads_sync_runs")
				.update({
					status: patch.status,
					campaign_rows_synced: patch.campaignRowsSynced,
					completed_at: new Date().toISOString(),
					metadata:
						patch.metadata as Database["public"]["Tables"]["ads_sync_runs"]["Update"]["metadata"],
				})
				.eq("id", runId);
			if (error) throw error;
		},
	};
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

export type SyncAdsDeps = {
	store: AdsSyncStore;
	fetchRows: (input: {
		customerId: string;
		startDate: string;
		endDate: string;
	}) => Promise<AdsCampaignRow[]>;
	/** Defaults to the env-based check; injected in tests. */
	isConfigured?: () => boolean;
	now?: () => Date;
	batchSize?: number;
};

function defaultSyncDeps(): SyncAdsDeps {
	return {
		store: createSupabaseAdsStore(),
		fetchRows: ({ customerId, startDate, endDate }) =>
			searchStream(buildCampaignQuery(startDate, endDate), { customerId }),
		isConfigured: () => adsIsConfigured(),
	};
}

/**
 * Sync one Ads customer for a date range.
 *
 * Returns `skipped` — without writing a run row — when credentials are absent.
 * That is intentional: a run row has an FK on the customer, and there is no
 * customer id to point at when the env var itself is missing.
 */
export async function syncAdsCustomer(
	input: SyncAdsInput,
	deps: SyncAdsDeps = defaultSyncDeps(),
): Promise<AdsSyncResult> {
	const { store, fetchRows } = deps;
	const now = deps.now ?? (() => new Date());
	const batchSize = deps.batchSize ?? UPSERT_BATCH_SIZE;
	const isConfigured = deps.isConfigured ?? (() => adsIsConfigured());

	if (!isConfigured()) {
		return { status: "skipped", reason: "Google Ads credentials are not configured." };
	}

	await store.ensureCustomer(input.customerId, input.label ?? input.customerId);

	const active = await store.getActiveRun(input.customerId);
	if (active) {
		const ageMs = now().getTime() - new Date(active.started_at).getTime();
		if (ageMs < STALE_RUN_MS) {
			throw new AdsSyncConflictError(
				`An Ads sync for customer ${input.customerId} is already running (started ${active.started_at}).`,
			);
		}
		await store.failRun(active.id, "Superseded: run exceeded the stale threshold.");
	}

	const runId = await store.startRun({
		customerId: input.customerId,
		syncType: input.syncType,
		startDate: input.startDate,
		endDate: input.endDate,
	});

	const metadata: Record<string, unknown> = {};
	try {
		const raw = await fetchRows({
			customerId: input.customerId,
			startDate: input.startDate,
			endDate: input.endDate,
		});
		const { rows, skipped } = normalizeCampaignRows(raw);

		const inserts: CampaignDailyInsert[] = rows.map((r) => ({
			customer_id: input.customerId,
			metric_date: r.metric_date,
			campaign_id: r.campaign_id,
			campaign_name: r.campaign_name,
			impressions: r.impressions,
			clicks: r.clicks,
			cost_idr: r.cost_idr,
			conversions: r.conversions,
			all_conversions: r.all_conversions,
			synced_at: now().toISOString(),
		}));
		for (const batch of chunk(inserts, batchSize)) await store.upsertCampaignDaily(batch);

		// Zero rows is a legitimate outcome (no campaign has served yet), so it is
		// recorded as success with a count of 0 rather than as an error.
		metadata.skipped = skipped;
		metadata.fetched = raw.length;
		if (raw.length === 0) metadata.note = "No campaign rows returned for this window.";

		await store.finishRun(runId, {
			status: "success",
			campaignRowsSynced: rows.length,
			metadata,
		});

		return {
			status: "success",
			syncRunId: runId,
			customerId: input.customerId,
			startDate: input.startDate,
			endDate: input.endDate,
			campaignRowsSynced: rows.length,
			skippedRows: skipped,
		};
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		await store.failRun(runId, message);
		throw err;
	}
}
