import { type NextRequest, NextResponse } from "next/server";
import { runScheduledGa4Sync } from "@/lib/ga4/scheduled";
import { runScheduledAdsSync } from "@/lib/google-ads/scheduled";
import { runGrowthCron } from "@/lib/growth/cron";
import { runScheduledSync } from "@/lib/search-console/scheduled";

/**
 * Daily growth sync, invoked by Vercel Cron (see vercel.json).
 *
 * The path still says `seo-sync` because it was the first source; it now chains
 * all three: Search Console → GA4 → Google Ads. Renaming it is a one-line
 * vercel.json change, deliberately deferred until the combined runtime gets near
 * the cap — `runGrowthCron`'s budget check surfaces that moment as an explicit
 * `skipped_budget` result rather than letting the platform kill the function
 * mid-run and lose the response entirely.
 *
 * Auth: a bearer `CRON_SECRET` header only — never a query param, body, or
 * cookie. Vercel Cron sends `Authorization: Bearer <CRON_SECRET>` automatically
 * when CRON_SECRET is configured. This route is exempted from the Supabase auth
 * gate in middleware.ts, so this check is the sole gate.
 *
 * Returns 200 when every source ran and considered itself healthy, 500 otherwise
 * (so Vercel surfaces failures), with per-source detail always included.
 */

export const dynamic = "force-dynamic";
/**
 * Also pin the fetch cache off explicitly.
 *
 * supabase-js issues plain GETs, and Next's patched `fetch` will happily serve a
 * cached PostgREST response. A cached customer/property list silently freezes the
 * sync: newly registered accounts never get picked up, with no error anywhere.
 * `force-dynamic` is supposed to imply this; stating it means a later refactor
 * cannot quietly drop it.
 */
export const fetchCache = "force-no-store";
// Requires a Vercel plan that allows a 60s function (Pro+). Lower for Hobby.
export const maxDuration = 60;

/** Wrap a source's own summary so it survives into the response unchanged. */
const asStep = (summary: { ok: boolean }) => ({ ok: summary.ok, detail: summary });

export async function GET(request: NextRequest) {
	const secret = process.env.CRON_SECRET;
	const authorization = request.headers.get("authorization");

	if (!secret || authorization !== `Bearer ${secret}`) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const summary = await runGrowthCron([
		{ source: "seo", run: async () => asStep(await runScheduledSync()) },
		{ source: "ga4", run: async () => asStep(await runScheduledGa4Sync()) },
		{ source: "ads", run: async () => asStep(await runScheduledAdsSync()) },
	]);

	return NextResponse.json(summary, { status: summary.ok ? 200 : 500 });
}
