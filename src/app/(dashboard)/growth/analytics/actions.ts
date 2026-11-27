"use server";

import { revalidatePath } from "next/cache";
import { ga4SyncWindow } from "@/lib/ga4/dates";
import { getActiveGa4Property, getLatestGa4Sync } from "@/lib/ga4/queries";
import { Ga4SyncConflictError, syncGa4Property } from "@/lib/ga4/sync";
import { type RefreshResult, recentlyStarted } from "@/lib/growth/refresh";
import { createClient } from "@/lib/supabase/server";
import { todayInJakarta } from "@/lib/utils";

/**
 * Manually sync the active GA4 property over the daily window. Same contract as
 * `refreshSeoData`: authenticated users only, throttled, and an overlapping run
 * is rejected by the sync's own guard. GA4 finalizes yesterday, so a refresh
 * re-fetches the same window the cron covers — it cannot surface today's data.
 */
export async function refreshGa4Data(): Promise<RefreshResult> {
	const supabase = await createClient();
	const {
		data: { user },
	} = await supabase.auth.getUser();
	if (!user) return { ok: false, reason: "error" };

	const property = await getActiveGa4Property(supabase);
	if (!property) return { ok: false, reason: "error" };

	const latest = await getLatestGa4Sync(supabase, property.propertyId);
	if (recentlyStarted(latest?.startedAt)) return { ok: false, reason: "throttled" };

	const window = ga4SyncWindow(todayInJakarta());
	try {
		await syncGa4Property({
			propertyId: property.propertyId,
			label: property.label,
			startDate: window.startDate,
			endDate: window.endDate,
			syncType: "manual",
		});
	} catch (err) {
		if (err instanceof Ga4SyncConflictError) return { ok: false, reason: "running" };
		console.error("[ga4-refresh] failed:", err instanceof Error ? err.message : err);
		return { ok: false, reason: "error" };
	}

	revalidatePath("/growth/analytics");
	return { ok: true };
}
