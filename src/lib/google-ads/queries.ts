import type { SupabaseClient } from "@supabase/supabase-js";
import type { DateWindow } from "@/lib/search-console/dates";
import type { Database } from "@/lib/supabase/types";
import type { AdsMetricRow } from "./metrics";

/**
 * Server-side read helpers for the ads dashboard. RLS-enforced server client
 * only — migration 019 grants SELECT on the ads_* tables to `authenticated`
 * explicitly, so the service-role key is never needed to render a page.
 *
 * Paged rather than fetched in one shot: PostgREST caps a response at 1000 rows,
 * and 90 days × campaigns × accounts passes that easily. Silent truncation would
 * under-report spend, which is the one error a money dashboard must never make.
 */

type Db = SupabaseClient<Database>;

const PAGE_SIZE = 1000;

export type AdsCustomer = { customerId: string; label: string };

/**
 * Every account the sync is watching.
 *
 * The set of accounts is *data* — the `ads_customers` registry — not
 * configuration, which is why this reads the table instead of an env var. A
 * deployment can hold several advertiser accounts under one manager.
 */
export async function getActiveAdsCustomers(db: Db): Promise<AdsCustomer[]> {
	const { data, error } = await db
		.from("ads_customers")
		.select("customer_id, label")
		.eq("is_active", true)
		.order("customer_id", { ascending: true });
	if (error) throw error;

	return (data ?? []).map((row) => ({ customerId: row.customer_id, label: row.label }));
}

/** Page through the campaign rows for a window across the given accounts. */
async function selectAll<T>(fetchPage: (from: number, to: number) => Promise<T[]>): Promise<T[]> {
	const out: T[] = [];
	for (let page = 0; page < 50; page += 1) {
		const from = page * PAGE_SIZE;
		const rows = await fetchPage(from, from + PAGE_SIZE - 1);
		out.push(...rows);
		if (rows.length < PAGE_SIZE) break;
	}
	return out;
}

export async function getAdsCampaignRows(
	db: Db,
	customerIds: string[],
	window: DateWindow,
): Promise<AdsMetricRow[]> {
	if (customerIds.length === 0) return [];

	return selectAll(async (from, to) => {
		const { data, error } = await db
			.from("ads_campaign_daily")
			.select(
				"customer_id, metric_date, campaign_id, campaign_name, impressions, clicks, cost_idr, conversions, all_conversions",
			)
			.in("customer_id", customerIds)
			.gte("metric_date", window.startDate)
			.lte("metric_date", window.endDate)
			.order("metric_date", { ascending: true })
			.range(from, to);
		if (error) throw error;

		return (data ?? []).map((row) => ({
			customer_id: row.customer_id,
			metric_date: row.metric_date,
			campaign_id: row.campaign_id,
			campaign_name: row.campaign_name,
			impressions: row.impressions,
			clicks: row.clicks,
			cost_idr: row.cost_idr,
			conversions: row.conversions,
			all_conversions: row.all_conversions,
		}));
	});
}

export type LatestAdsSync = {
	status: string;
	syncType: string;
	endDate: string;
	completedAt: string | null;
	startedAt: string;
	errorMessage: string | null;
};

/** Most recent run across every account — feeds the shared sync-status card. */
export async function getLatestAdsSync(
	db: Db,
	customerIds: string[],
): Promise<LatestAdsSync | null> {
	if (customerIds.length === 0) return null;

	const { data, error } = await db
		.from("ads_sync_runs")
		.select("status, sync_type, end_date, completed_at, started_at, error_message")
		.in("customer_id", customerIds)
		.order("started_at", { ascending: false })
		.limit(1)
		.maybeSingle();
	if (error) throw error;
	if (!data) return null;

	return {
		status: data.status,
		syncType: data.sync_type,
		endDate: data.end_date,
		completedAt: data.completed_at,
		startedAt: data.started_at,
		errorMessage: data.error_message,
	};
}

export type AccountRunState = {
	status: string;
	startedAt: string;
	/** Rows the run wrote. 0 with status `success` means "ran fine, nothing served". */
	rowsSynced: number;
};

/**
 * The most recent run per account.
 *
 * Needed for the empty state: "no data" is not one state. An account whose last
 * run succeeded with 0 rows is dormant-but-healthy; one whose run failed is a
 * problem. Rendering both as "no impressions yet" would hide a broken sync behind
 * a calm sentence.
 */
export async function getLatestAdsRunsByAccount(
	db: Db,
	customerIds: string[],
): Promise<Record<string, AccountRunState>> {
	if (customerIds.length === 0) return {};

	// A handful per account is enough: we only keep the first (newest) of each.
	const { data, error } = await db
		.from("ads_sync_runs")
		.select("customer_id, status, started_at, campaign_rows_synced")
		.in("customer_id", customerIds)
		.order("started_at", { ascending: false })
		.limit(customerIds.length * 5);
	if (error) throw error;

	const latest: Record<string, AccountRunState> = {};
	for (const row of data ?? []) {
		if (latest[row.customer_id]) continue;
		latest[row.customer_id] = {
			status: row.status,
			startedAt: row.started_at,
			rowsSynced: row.campaign_rows_synced,
		};
	}
	return latest;
}

/** The newest day with any row, so the page can say how current it is. */
export async function getAdsDataThrough(db: Db, customerIds: string[]): Promise<string | null> {
	if (customerIds.length === 0) return null;

	const { data, error } = await db
		.from("ads_campaign_daily")
		.select("metric_date")
		.in("customer_id", customerIds)
		.order("metric_date", { ascending: false })
		.limit(1)
		.maybeSingle();
	if (error) throw error;
	return data?.metric_date ?? null;
}
