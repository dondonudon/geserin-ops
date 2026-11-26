import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { todayInJakarta } from "@/lib/utils";
import { Ga4Error } from "./client";
import { ga4SyncWindow } from "./dates";
import { Ga4SyncConflictError, syncGa4Property } from "./sync";

/**
 * Scheduled (cron) GA4 sync, separated from the HTTP route so it can be tested
 * with injected deps. Same contract as `search-console/scheduled.ts`:
 * per-property failures are isolated, and only a normalized error code escapes —
 * never a raw message or credential material.
 *
 * The cron re-covers a short band rather than the property's full history:
 * GA4 keeps finalizing recent days, so yesterday's numbers can still change.
 * History belongs in `ga4:backfill`, not in a daily job.
 */

/** Recent days re-covered on every run. GA4 finalization lags 2 days. */
export const SCHEDULED_LOOKBACK_DAYS = 7;

export type ScheduledGa4Outcome = {
	propertyId: string;
	status: "success" | "skipped" | "failed";
	channelRowsSynced?: number;
	sourceRowsSynced?: number;
	reason?: string;
	errorCode?: string;
};

export type ScheduledGa4Summary = {
	window: { startDate: string; endDate: string };
	results: ScheduledGa4Outcome[];
	/** false only when a property hard-failed; skips are not failures. */
	ok: boolean;
};

export type ScheduledGa4Deps = {
	listActiveProperties: () => Promise<Array<{ propertyId: string; label: string }>>;
	syncProperty: (input: {
		propertyId: string;
		label: string;
		startDate: string;
		endDate: string;
		syncType: "scheduled";
	}) => Promise<{ channelRowsSynced: number; sourceRowsSynced: number }>;
	today?: () => string;
};

function defaultDeps(): ScheduledGa4Deps {
	return {
		listActiveProperties: async () => {
			const db = createAdminClient();
			const { data, error } = await db
				.from("ga4_properties")
				.select("property_id, label")
				.eq("is_active", true)
				.order("property_id", { ascending: true });
			if (error) throw error;
			return (data ?? []).map((row) => ({ propertyId: row.property_id, label: row.label }));
		},
		syncProperty: (input) => syncGa4Property(input),
	};
}

export async function runScheduledGa4Sync(
	deps: ScheduledGa4Deps = defaultDeps(),
): Promise<ScheduledGa4Summary> {
	const today = (deps.today ?? todayInJakarta)();
	const window = ga4SyncWindow(today, { lookbackDays: SCHEDULED_LOOKBACK_DAYS });

	console.log(`[ga4-cron] starting sync, window ${window.startDate} → ${window.endDate}`);

	const properties = await deps.listActiveProperties();
	console.log(`[ga4-cron] ${properties.length} active property(ies)`);

	const results: ScheduledGa4Outcome[] = [];

	for (const property of properties) {
		try {
			const res = await deps.syncProperty({
				propertyId: property.propertyId,
				label: property.label,
				startDate: window.startDate,
				endDate: window.endDate,
				syncType: "scheduled",
			});
			console.log(
				`[ga4-cron] ${property.propertyId}: ${res.channelRowsSynced} channel + ${res.sourceRowsSynced} source rows`,
			);
			results.push({
				propertyId: property.propertyId,
				status: "success",
				channelRowsSynced: res.channelRowsSynced,
				sourceRowsSynced: res.sourceRowsSynced,
			});
		} catch (err) {
			if (err instanceof Ga4SyncConflictError) {
				results.push({
					propertyId: property.propertyId,
					status: "skipped",
					reason: "already_running",
				});
				continue;
			}
			const errorCode = err instanceof Ga4Error ? err.code : "SYNC_ERROR";
			console.error(
				`[ga4-cron] ${property.propertyId} failed (${errorCode}):`,
				err instanceof Error ? err.message : err,
			);
			results.push({ propertyId: property.propertyId, status: "failed", errorCode });
		}
	}

	const ok = !results.some((r) => r.status === "failed");
	const count = (status: ScheduledGa4Outcome["status"]) =>
		results.filter((r) => r.status === status).length;
	console.log(
		`[ga4-cron] done: ${count("success")} ok, ${count("skipped")} skipped, ${count("failed")} failed`,
	);

	return { window, results, ok };
}
