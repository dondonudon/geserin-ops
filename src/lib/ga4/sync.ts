import "server-only";

import { chunk } from "@/lib/search-console/normalize";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/types";
import { DEFAULT_METRICS, runGa4ReportAllPages } from "./client";
import { normalizeChannelRows, normalizeSourceRows } from "./normalize";
import type { Ga4ReportRow } from "./types";

/**
 * GA4 synchronization service.
 *
 * Same shape as `search-console/sync.ts` on purpose: lifecycle (overlap guard,
 * run log, batched idempotent upserts, partial failure) is plain orchestration
 * over an injectable `Ga4SyncStore`, so it is tested with a fake store and never
 * touches Google or the database. `createSupabaseGa4Store` is the thin adapter.
 *
 * Both datasets fail independently: a broken source/medium report must not
 * discard the channel rows that already arrived.
 */

type Db = ReturnType<typeof createAdminClient>;
type ChannelDailyInsert = Database["public"]["Tables"]["ga4_daily"]["Insert"];
type SourceDailyInsert = Database["public"]["Tables"]["ga4_source_daily"]["Insert"];

export const STALE_RUN_MS = 30 * 60 * 1000;
export const UPSERT_BATCH_SIZE = 500;

export type Ga4SyncType = "scheduled" | "manual" | "backfill";

export type SyncGa4Input = {
	propertyId: string;
	startDate: string;
	endDate: string;
	syncType: Ga4SyncType;
	/** Human label stored on first sight of this property id. */
	label?: string;
};

export type Ga4SyncResult = {
	syncRunId: string;
	propertyId: string;
	startDate: string;
	endDate: string;
	channelRowsSynced: number;
	sourceRowsSynced: number;
	skippedRows: number;
	status: "success" | "partial";
};

export class Ga4SyncConflictError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "Ga4SyncConflictError";
	}
}

// ---------------------------------------------------------------------------
// Store abstraction
// ---------------------------------------------------------------------------

export interface Ga4SyncStore {
	/** The metric tables FK to ga4_properties, so the row must exist first. */
	ensureProperty(propertyId: string, label: string): Promise<void>;
	getActiveRun(propertyId: string): Promise<{ id: string; started_at: string } | null>;
	failRun(runId: string, message: string): Promise<void>;
	startRun(input: {
		propertyId: string;
		syncType: Ga4SyncType;
		startDate: string;
		endDate: string;
	}): Promise<string>;
	upsertChannelDaily(rows: ChannelDailyInsert[]): Promise<void>;
	upsertSourceDaily(rows: SourceDailyInsert[]): Promise<void>;
	finishRun(
		runId: string,
		patch: {
			status: "success" | "partial";
			channelRowsSynced: number;
			sourceRowsSynced: number;
			metadata: Record<string, unknown>;
		},
	): Promise<void>;
}

export function createSupabaseGa4Store(db: Db = createAdminClient()): Ga4SyncStore {
	return {
		async ensureProperty(propertyId, label) {
			const { error } = await db
				.from("ga4_properties")
				.upsert({ property_id: propertyId, label }, { onConflict: "property_id" });
			if (error) throw error;
		},
		async getActiveRun(propertyId) {
			const { data, error } = await db
				.from("ga4_sync_runs")
				.select("id, started_at")
				.eq("property_id", propertyId)
				.eq("status", "running")
				.order("started_at", { ascending: false })
				.limit(1)
				.maybeSingle();
			if (error) throw error;
			return data;
		},
		async failRun(runId, message) {
			const { error } = await db
				.from("ga4_sync_runs")
				.update({
					status: "failed",
					error_message: message.slice(0, 500),
					completed_at: new Date().toISOString(),
				})
				.eq("id", runId);
			if (error) throw error;
		},
		async startRun(input) {
			const { data, error } = await db
				.from("ga4_sync_runs")
				.insert({
					property_id: input.propertyId,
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
		async upsertChannelDaily(rows) {
			const { error } = await db
				.from("ga4_daily")
				.upsert(rows, { onConflict: "property_id,metric_date,channel_group" });
			if (error) throw error;
		},
		async upsertSourceDaily(rows) {
			const { error } = await db
				.from("ga4_source_daily")
				.upsert(rows, { onConflict: "property_id,metric_date,source,medium" });
			if (error) throw error;
		},
		async finishRun(runId, patch) {
			const { error } = await db
				.from("ga4_sync_runs")
				.update({
					status: patch.status,
					channel_rows_synced: patch.channelRowsSynced,
					source_rows_synced: patch.sourceRowsSynced,
					completed_at: new Date().toISOString(),
					metadata:
						patch.metadata as Database["public"]["Tables"]["ga4_sync_runs"]["Update"]["metadata"],
				})
				.eq("id", runId);
			if (error) throw error;
		},
	};
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

type FetchRows = (input: {
	propertyId: string;
	startDate: string;
	endDate: string;
}) => Promise<Ga4ReportRow[]>;

export type SyncGa4Deps = {
	store: Ga4SyncStore;
	fetchChannelRows: FetchRows;
	fetchSourceRows: FetchRows;
	now?: () => Date;
	batchSize?: number;
};

function defaultSyncDeps(): SyncGa4Deps {
	return {
		store: createSupabaseGa4Store(),
		fetchChannelRows: ({ propertyId, startDate, endDate }) =>
			runGa4ReportAllPages(
				{
					startDate,
					endDate,
					dimensions: ["date", "sessionDefaultChannelGroup"],
					metrics: [...DEFAULT_METRICS],
				},
				{ propertyId },
			),
		fetchSourceRows: ({ propertyId, startDate, endDate }) =>
			runGa4ReportAllPages(
				{
					startDate,
					endDate,
					dimensions: ["date", "sessionSource", "sessionMedium"],
					metrics: [...DEFAULT_METRICS],
				},
				{ propertyId },
			),
	};
}

const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/**
 * Sync one property for a date range. Idempotent: rows upsert on their primary
 * keys, so re-running the same window is safe.
 */
export async function syncGa4Property(
	input: SyncGa4Input,
	deps: SyncGa4Deps = defaultSyncDeps(),
): Promise<Ga4SyncResult> {
	const { store, fetchChannelRows, fetchSourceRows } = deps;
	const now = deps.now ?? (() => new Date());
	const batchSize = deps.batchSize ?? UPSERT_BATCH_SIZE;

	await store.ensureProperty(input.propertyId, input.label ?? input.propertyId);

	const active = await store.getActiveRun(input.propertyId);
	if (active) {
		const ageMs = now().getTime() - new Date(active.started_at).getTime();
		if (ageMs < STALE_RUN_MS) {
			throw new Ga4SyncConflictError(
				`A GA4 sync for property ${input.propertyId} is already running (started ${active.started_at}).`,
			);
		}
		await store.failRun(active.id, "Superseded: run exceeded the stale threshold.");
	}

	const runId = await store.startRun({
		propertyId: input.propertyId,
		syncType: input.syncType,
		startDate: input.startDate,
		endDate: input.endDate,
	});

	const window = {
		propertyId: input.propertyId,
		startDate: input.startDate,
		endDate: input.endDate,
	};
	const syncedAt = now().toISOString();
	const metadata: Record<string, unknown> = {};
	const errors: string[] = [];

	// Dataset A — date + channel group
	let channelRowsSynced = 0;
	try {
		const raw = await fetchChannelRows(window);
		const { rows, skipped } = normalizeChannelRows(raw);
		const inserts: ChannelDailyInsert[] = rows.map((r) => ({
			property_id: input.propertyId,
			metric_date: r.metric_date,
			channel_group: r.channel_group,
			sessions: r.sessions,
			active_users: r.active_users,
			conversions: r.conversions,
			engagement_rate: r.engagement_rate,
			synced_at: syncedAt,
		}));
		for (const batch of chunk(inserts, batchSize)) await store.upsertChannelDaily(batch);
		channelRowsSynced = rows.length;
		metadata.channelSkipped = skipped;
		metadata.channelFetched = raw.length;
	} catch (err) {
		errors.push(`channel: ${errorMessage(err)}`);
	}

	// Dataset B — date + source + medium
	let sourceRowsSynced = 0;
	try {
		const raw = await fetchSourceRows(window);
		const { rows, skipped } = normalizeSourceRows(raw);
		const inserts: SourceDailyInsert[] = rows.map((r) => ({
			property_id: input.propertyId,
			metric_date: r.metric_date,
			source: r.source,
			medium: r.medium,
			sessions: r.sessions,
			active_users: r.active_users,
			conversions: r.conversions,
			engagement_rate: r.engagement_rate,
			synced_at: syncedAt,
		}));
		for (const batch of chunk(inserts, batchSize)) await store.upsertSourceDaily(batch);
		sourceRowsSynced = rows.length;
		metadata.sourceSkipped = skipped;
		metadata.sourceFetched = raw.length;
	} catch (err) {
		errors.push(`source: ${errorMessage(err)}`);
	}

	if (errors.length === 2) {
		const message = errors.join(" | ");
		await store.failRun(runId, message);
		throw new Error(message);
	}

	const status = errors.length === 1 ? "partial" : "success";
	if (errors.length === 1) metadata.error = errors[0];

	await store.finishRun(runId, { status, channelRowsSynced, sourceRowsSynced, metadata });

	return {
		syncRunId: runId,
		propertyId: input.propertyId,
		startDate: input.startDate,
		endDate: input.endDate,
		channelRowsSynced,
		sourceRowsSynced,
		skippedRows:
			((metadata.channelSkipped as number | undefined) ?? 0) +
			((metadata.sourceSkipped as number | undefined) ?? 0),
		status,
	};
}
