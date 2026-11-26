import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { todayInJakarta } from "@/lib/utils";
import { AdsError } from "./client";
import { adsSyncWindow } from "./dates";
import { AdsSyncConflictError, syncAdsCustomer } from "./sync";

/**
 * Scheduled (cron) Ads sync, same contract as the GA4 one.
 *
 * The important difference is dormancy: an account with no credentials returns
 * `status: "skipped"` and that is **not** a failure. While the owner is still
 * setting up billing, the daily cron must stay green — a red cron would make a
 * genuinely broken credential indistinguishable from "not started yet".
 */

export type ScheduledAdsOutcome = {
	customerId: string;
	status: "success" | "skipped" | "failed";
	campaignRowsSynced?: number;
	reason?: string;
	errorCode?: string;
};

export type ScheduledAdsSummary = {
	window: { startDate: string; endDate: string };
	results: ScheduledAdsOutcome[];
	/** false only when a customer hard-failed. Dormancy is not a failure. */
	ok: boolean;
};

export type ScheduledAdsDeps = {
	listActiveCustomers: () => Promise<Array<{ customerId: string; label: string }>>;
	syncCustomer: (input: {
		customerId: string;
		label: string;
		startDate: string;
		endDate: string;
		syncType: "scheduled";
	}) => Promise<{ status: "success" | "skipped"; reason?: string; campaignRowsSynced?: number }>;
	today?: () => string;
};

function defaultDeps(): ScheduledAdsDeps {
	return {
		listActiveCustomers: async () => {
			const db = createAdminClient();
			const { data, error } = await db
				.from("ads_customers")
				.select("customer_id, label")
				.eq("is_active", true)
				// Deterministic order: a sync's log should read the same way twice.
				.order("customer_id", { ascending: true });
			if (error) throw error;
			return (data ?? []).map((row) => ({ customerId: row.customer_id, label: row.label }));
		},
		syncCustomer: (input) => syncAdsCustomer(input),
	};
}

export async function runScheduledAdsSync(
	deps: ScheduledAdsDeps = defaultDeps(),
): Promise<ScheduledAdsSummary> {
	const today = (deps.today ?? todayInJakarta)();
	const window = adsSyncWindow(today);

	console.log(`[ads-cron] starting sync, window ${window.startDate} → ${window.endDate}`);

	const customers = await deps.listActiveCustomers();
	// Log the enumeration itself, not just the per-customer results: when a
	// registered account goes missing from a run, the count is the only evidence.
	console.log(
		`[ads-cron] ${customers.length} active customer(s): ${customers.map((c) => c.customerId).join(", ") || "(none)"}`,
	);

	const results: ScheduledAdsOutcome[] = [];

	for (const customer of customers) {
		try {
			const res = await deps.syncCustomer({
				customerId: customer.customerId,
				label: customer.label,
				startDate: window.startDate,
				endDate: window.endDate,
				syncType: "scheduled",
			});

			if (res.status === "skipped") {
				// Recorded, logged, and green: nothing is wrong, there is just no
				// Ads account wired up yet.
				console.log(`[ads-cron] ${customer.customerId} skipped: ${res.reason ?? "not configured"}`);
				results.push({
					customerId: customer.customerId,
					status: "skipped",
					reason: res.reason ?? "not_configured",
				});
				continue;
			}

			console.log(`[ads-cron] ${customer.customerId}: ${res.campaignRowsSynced ?? 0} rows`);
			results.push({
				customerId: customer.customerId,
				status: "success",
				campaignRowsSynced: res.campaignRowsSynced ?? 0,
			});
		} catch (err) {
			if (err instanceof AdsSyncConflictError) {
				results.push({
					customerId: customer.customerId,
					status: "skipped",
					reason: "already_running",
				});
				continue;
			}
			const errorCode = err instanceof AdsError ? err.code : "SYNC_ERROR";
			console.error(
				`[ads-cron] ${customer.customerId} failed (${errorCode}):`,
				err instanceof Error ? err.message : err,
			);
			results.push({ customerId: customer.customerId, status: "failed", errorCode });
		}
	}

	const ok = !results.some((r) => r.status === "failed");
	const count = (status: ScheduledAdsOutcome["status"]) =>
		results.filter((r) => r.status === status).length;
	console.log(
		`[ads-cron] done: ${count("success")} ok, ${count("skipped")} skipped, ${count("failed")} failed`,
	);

	return { window, results, ok };
}
