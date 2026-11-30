import type { SupabaseClient } from "@supabase/supabase-js";
import { summarize as summarizeGa4 } from "@/lib/ga4/metrics";
import { getActiveGa4Property, getGa4DailyRows } from "@/lib/ga4/queries";
import { summarizeAds } from "@/lib/google-ads/metrics";
import { getActiveAdsCustomers, getAdsCampaignRows } from "@/lib/google-ads/queries";
import { WEBSITE_INTAKE_SOURCE } from "@/lib/lead-intake";
import type { DateWindow } from "@/lib/search-console/dates";
import { getActiveProperty, getSeoSummary } from "@/lib/search-console/queries";
import type { Database } from "@/lib/supabase/types";

/**
 * Server-side reads for the growth overview. One function returns everything one
 * period needs, so the page can call it twice (current + previous) without
 * fanning out twelve queries of its own.
 *
 * Every source also reports its **first available date**. That is what the funnel
 * uses to decide whether a stage can be plotted at all — see `lib/growth/funnel`.
 */

type Db = SupabaseClient<Database>;

const PAGE_SIZE = 1000;

export type GrowthSnapshot = {
	window: DateWindow;
	gsc: { clicks: number; impressions: number; dataFrom: string | null };
	ads: {
		spendIdr: number;
		clicks: number;
		impressions: number;
		/** Primary conversions — 0 when no action is included in the Conversions column. */
		conversions: number;
		/** Every recorded conversion; the figure the dashboard reports. */
		allConversions: number;
		dataFrom: string | null;
	};
	ga4: { sessions: number; conversions: number; dataFrom: string | null };
	/** `website` is the subset created by the public intake route. */
	leads: { total: number; website: number; dataFrom: string | null };
	/** Delivered in period: `move_date` inside the window, cancelled excluded. */
	jobs: { delivered: number; revenueIdr: number; dataFrom: string | null };
};

/** First date a table has relevant rows, as `YYYY-MM-DD` (or null when empty). */
async function firstDate(
	query: PromiseLike<{ data: unknown; error: { message: string } | null }>,
	// Column may be a timestamptz; the funnel reasons in calendar days.
	pick: (row: Record<string, unknown>) => unknown,
): Promise<string | null> {
	const { data, error } = await query;
	if (error) throw new Error(error.message);
	const rows = (data as Record<string, unknown>[] | null) ?? [];
	const value = rows[0] ? pick(rows[0]) : null;
	if (typeof value !== "string") return null;
	return value.slice(0, 10);
}

/** Sum `jobs.revenue` across a window, paged so a busy month cannot truncate. */
async function sumRevenue(db: Db, window: DateWindow): Promise<number> {
	let total = 0;
	for (let from = 0; ; from += PAGE_SIZE) {
		const { data, error } = await db
			.from("jobs")
			.select("revenue")
			.gte("move_date", window.startDate)
			.lte("move_date", window.endDate)
			// Cancelled jobs keep their revenue value; counting it would report
			// money that was never earned. Same rule as /reports.
			.neq("status", "cancelled")
			.range(from, from + PAGE_SIZE - 1);
		if (error) throw error;
		const rows = data ?? [];
		total += rows.reduce((sum, row) => sum + (row.revenue ?? 0), 0);
		if (rows.length < PAGE_SIZE) break;
	}
	return total;
}

export async function getGrowthSnapshot(db: Db, window: DateWindow): Promise<GrowthSnapshot> {
	const [property, ga4Property, adsCustomers] = await Promise.all([
		getActiveProperty(db),
		getActiveGa4Property(db),
		getActiveAdsCustomers(db),
	]);

	const adsCustomerIds = adsCustomers.map((account) => account.customerId);

	// Counts use `head: true`, so PostgREST answers with a count and ships no rows.
	const startIso = `${window.startDate}T00:00:00Z`;
	const endIso = `${window.endDate}T23:59:59.999Z`;

	const [seo, ga4Rows, adsRows, leadsCount, leadsWebsiteCount, jobsCount, revenueIdr] =
		await Promise.all([
			property ? getSeoSummary(db, property.id, window) : { clicks: 0, impressions: 0 },
			ga4Property ? getGa4DailyRows(db, ga4Property.propertyId, window) : [],
			getAdsCampaignRows(db, adsCustomerIds, window),
			db
				.from("leads")
				.select("id", { count: "exact", head: true })
				.gte("created_at", startIso)
				.lte("created_at", endIso),
			db
				.from("leads")
				.select("id", { count: "exact", head: true })
				.eq("intake_source", WEBSITE_INTAKE_SOURCE)
				.gte("created_at", startIso)
				.lte("created_at", endIso),
			db
				.from("jobs")
				.select("id", { count: "exact", head: true })
				.gte("move_date", window.startDate)
				.lte("move_date", window.endDate)
				.neq("status", "cancelled"),
			sumRevenue(db, window),
		]);

	for (const result of [leadsCount, leadsWebsiteCount, jobsCount]) {
		if (result.error) throw new Error(result.error.message);
	}

	const ads = summarizeAds(adsRows);
	const ga4 = summarizeGa4(ga4Rows);

	const [gscFrom, ga4From, adsFrom, leadsFrom, jobsFrom] = await Promise.all([
		property
			? firstDate(
					db
						.from("seo_query_daily")
						.select("metric_date")
						.eq("property_id", property.id)
						.order("metric_date", { ascending: true })
						.limit(1),
					(row) => row.metric_date,
				)
			: Promise.resolve(null),
		ga4Property
			? firstDate(
					db
						.from("ga4_daily")
						.select("metric_date")
						.eq("property_id", ga4Property.propertyId)
						.order("metric_date", { ascending: true })
						.limit(1),
					(row) => row.metric_date,
				)
			: Promise.resolve(null),
		adsCustomerIds.length > 0
			? firstDate(
					db
						.from("ads_campaign_daily")
						.select("metric_date")
						.in("customer_id", adsCustomerIds)
						.order("metric_date", { ascending: true })
						.limit(1),
					(row) => row.metric_date,
				)
			: Promise.resolve(null),
		firstDate(
			db.from("leads").select("created_at").order("created_at", { ascending: true }).limit(1),
			(row) => row.created_at,
		),
		firstDate(
			db
				.from("jobs")
				.select("move_date")
				.not("move_date", "is", null)
				.order("move_date", { ascending: true })
				.limit(1),
			(row) => row.move_date,
		),
	]);

	return {
		window,
		gsc: { clicks: seo.clicks, impressions: seo.impressions, dataFrom: gscFrom },
		ads: {
			spendIdr: ads.spendIdr,
			clicks: ads.clicks,
			impressions: ads.impressions,
			conversions: ads.conversions,
			allConversions: ads.allConversions,
			dataFrom: adsFrom,
		},
		ga4: { sessions: ga4.sessions, conversions: ga4.conversions, dataFrom: ga4From },
		leads: {
			total: leadsCount.count ?? 0,
			website: leadsWebsiteCount.count ?? 0,
			dataFrom: leadsFrom,
		},
		jobs: { delivered: jobsCount.count ?? 0, revenueIdr, dataFrom: jobsFrom },
	};
}
