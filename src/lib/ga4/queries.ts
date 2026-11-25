import type { SupabaseClient } from "@supabase/supabase-js";
import type { DateWindow } from "@/lib/search-console/dates";
import type { Database } from "@/lib/supabase/types";
import type { Ga4ChannelRow, Ga4SourceRow } from "./metrics";

/**
 * Server-side read helpers for the analytics dashboard. RLS-enforced server
 * client only — the ga4_* tables grant SELECT to `authenticated` explicitly
 * (migration 018), so the service-role key is never needed for reads.
 *
 * Rows are paged rather than queried in one shot: PostgREST caps a response at
 * 1000 rows, and 90 days of source×medium can exceed that even for a small site.
 * Silent truncation would under-report sessions, which is the one error a
 * dashboard must never make.
 */

type Db = SupabaseClient<Database>;

const PAGE_SIZE = 1000;

export type Ga4Property = {
	propertyId: string;
	label: string;
};

/**
 * Which GA4 property this deployment reports on.
 *
 * Same reasoning as `pickActiveProperty` for Search Console: Geserin Ops and IM
 * Ops share a database, so "the only active property" is not a safe assumption.
 * `GA4_PROPERTY_ID` (already required by the sync and backfill) pins a
 * deployment; when unset or unmatched we fall back to the oldest active
 * property so single-property installs keep working.
 */
export function pickActiveGa4Property(
	properties: Ga4Property[],
	preferredPropertyId: string | undefined,
): Ga4Property | null {
	const preferred = preferredPropertyId?.trim();
	if (preferred) {
		const match = properties.find((property) => property.propertyId === preferred);
		if (match) return match;
	}
	return properties[0] ?? null;
}

export async function getActiveGa4Property(db: Db): Promise<Ga4Property | null> {
	const { data, error } = await db
		.from("ga4_properties")
		.select("property_id, label")
		.eq("is_active", true)
		.order("created_at", { ascending: true });
	if (error) throw error;

	const properties = (data ?? []).map((row) => ({
		propertyId: row.property_id,
		label: row.label,
	}));
	return pickActiveGa4Property(properties, process.env.GA4_PROPERTY_ID);
}

export type LatestGa4Sync = {
	status: string;
	syncType: string;
	endDate: string;
	completedAt: string | null;
	startedAt: string;
	errorMessage: string | null;
};

/** Most recent sync run (any status) — feeds the shared sync-status card. */
export async function getLatestGa4Sync(db: Db, propertyId: string): Promise<LatestGa4Sync | null> {
	const { data, error } = await db
		.from("ga4_sync_runs")
		.select("status, sync_type, end_date, completed_at, started_at, error_message")
		.eq("property_id", propertyId)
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

/** Page through any ga4_* select until a short page arrives. */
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

/** Daily rows by channel for a window (channel breakdown + trend source). */
export async function getGa4DailyRows(
	db: Db,
	propertyId: string,
	window: DateWindow,
): Promise<Ga4ChannelRow[]> {
	return selectAll(async (from, to) => {
		const { data, error } = await db
			.from("ga4_daily")
			.select("metric_date, channel_group, sessions, active_users, conversions, engagement_rate")
			.eq("property_id", propertyId)
			.gte("metric_date", window.startDate)
			.lte("metric_date", window.endDate)
			.order("metric_date", { ascending: true })
			.range(from, to);
		if (error) throw error;

		return (data ?? []).map((row) => ({
			metric_date: row.metric_date,
			channel_group: row.channel_group,
			sessions: row.sessions,
			active_users: row.active_users,
			conversions: row.conversions,
			engagement_rate: row.engagement_rate,
		}));
	});
}

/** Daily rows by source/medium for a window. */
export async function getGa4SourceRows(
	db: Db,
	propertyId: string,
	window: DateWindow,
): Promise<Ga4SourceRow[]> {
	return selectAll(async (from, to) => {
		const { data, error } = await db
			.from("ga4_source_daily")
			.select("metric_date, source, medium, sessions, active_users, conversions, engagement_rate")
			.eq("property_id", propertyId)
			.gte("metric_date", window.startDate)
			.lte("metric_date", window.endDate)
			.order("metric_date", { ascending: true })
			.range(from, to);
		if (error) throw error;

		return (data ?? []).map((row) => ({
			metric_date: row.metric_date,
			source: row.source,
			medium: row.medium,
			sessions: row.sessions,
			active_users: row.active_users,
			conversions: row.conversions,
			engagement_rate: row.engagement_rate,
		}));
	});
}

/** The newest day with any data, so the UI can say how current it is. */
export async function getGa4DataThrough(db: Db, propertyId: string): Promise<string | null> {
	const { data, error } = await db
		.from("ga4_daily")
		.select("metric_date")
		.eq("property_id", propertyId)
		.order("metric_date", { ascending: false })
		.limit(1)
		.maybeSingle();
	if (error) throw error;
	return data?.metric_date ?? null;
}
