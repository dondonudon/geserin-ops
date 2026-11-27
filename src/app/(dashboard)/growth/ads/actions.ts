"use server";

import { revalidatePath } from "next/cache";
import { adsSyncWindow } from "@/lib/google-ads/dates";
import { getActiveAdsCustomers, getLatestAdsSync } from "@/lib/google-ads/queries";
import { AdsSyncConflictError, syncAdsCustomer } from "@/lib/google-ads/sync";
import { type RefreshResult, recentlyStarted } from "@/lib/growth/refresh";
import { createClient } from "@/lib/supabase/server";
import { todayInJakarta } from "@/lib/utils";

/**
 * Manually sync every watched Ads account over the daily window.
 *
 * The throttle is keyed on the newest run across *all* accounts, because the
 * button refreshes all of them: a per-account window would let a second click
 * refetch the accounts whose own runs are older. A dormant account (no
 * credentials) is not a failure, but a click that changed nothing is not a
 * success either — it reports an error rather than claiming "Refreshed."
 */
export async function refreshAdsData(): Promise<RefreshResult> {
	const supabase = await createClient();
	const {
		data: { user },
	} = await supabase.auth.getUser();
	if (!user) return { ok: false, reason: "error" };

	const accounts = await getActiveAdsCustomers(supabase);
	if (accounts.length === 0) return { ok: false, reason: "error" };

	const latest = await getLatestAdsSync(
		supabase,
		accounts.map((account) => account.customerId),
	);
	if (recentlyStarted(latest?.startedAt)) return { ok: false, reason: "throttled" };

	const window = adsSyncWindow(todayInJakarta());
	let synced = 0;
	let failed = 0;
	let running = false;

	for (const account of accounts) {
		try {
			const res = await syncAdsCustomer({
				customerId: account.customerId,
				label: account.label,
				startDate: window.startDate,
				endDate: window.endDate,
				syncType: "manual",
			});
			if (res.status === "skipped") {
				console.log(
					`[ads-refresh] ${account.customerId} skipped: ${res.reason ?? "not configured"}`,
				);
				continue;
			}
			synced += 1;
		} catch (err) {
			if (err instanceof AdsSyncConflictError) {
				running = true;
				continue;
			}
			failed += 1;
			console.error(
				`[ads-refresh] ${account.customerId} failed:`,
				err instanceof Error ? err.message : err,
			);
		}
	}

	if (failed > 0) return { ok: false, reason: "error" };
	if (synced === 0) return { ok: false, reason: running ? "running" : "error" };

	revalidatePath("/growth/ads");
	return { ok: true };
}
