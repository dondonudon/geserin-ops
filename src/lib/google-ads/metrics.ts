/**
 * Pure Google Ads rollups for the ads dashboard. No I/O — unit-tested directly.
 *
 * Two rules here, both borrowed deliberately from the GA4 tab so the two tabs
 * cannot disagree about what a number means:
 *
 * 1. **Rates are reweighted, never averaged.** A mean of per-row CPCs counts a
 *    3-click campaign the same as a 300-click one. CPC is `Σcost / Σclicks`.
 * 2. **A day with no rows is not a zero.** `dailySpend` only returns days that
 *    have rows, for the same reason `dailySessions` does: an absent day is
 *    "not reported yet", and drawing it as 0 invents a cliff.
 *
 * Money is whole rupiah (`cost_idr` is BIGINT IDR, not micros) — micros are
 * converted exactly once, during normalization, never here.
 */

export type AdsMetricRow = {
	customer_id: string;
	metric_date: string;
	campaign_id: string;
	campaign_name: string;
	impressions: number;
	clicks: number;
	cost_idr: number;
	conversions: number;
	/** Everything Ads recorded, including actions excluded from its Conversions column. */
	all_conversions: number;
};

export type AdsTotals = {
	impressions: number;
	clicks: number;
	/** Whole rupiah. */
	spendIdr: number;
	/** Primary conversions only — 0 on an account that includes no action in that column. */
	conversions: number;
	/** Every recorded conversion. This is the figure the dashboard reports. */
	allConversions: number;
	/**
	 * Cost per click, weighted: `Σcost / Σclicks`. 0 when nothing was clicked —
	 * not `Infinity`, and not a silent `NaN` leaking into the UI.
	 */
	cpcIdr: number;
	/** Clicks / impressions. 0 when nothing was served. */
	ctr: number;
};

const sum = (rows: AdsMetricRow[], pick: (row: AdsMetricRow) => number): number =>
	rows.reduce((total, row) => total + pick(row), 0);

export function summarizeAds(rows: AdsMetricRow[]): AdsTotals {
	const impressions = sum(rows, (row) => row.impressions);
	const clicks = sum(rows, (row) => row.clicks);
	const spendIdr = sum(rows, (row) => row.cost_idr);

	return {
		impressions,
		clicks,
		spendIdr,
		conversions: sum(rows, (row) => row.conversions),
		allConversions: sum(rows, (row) => row.all_conversions),
		cpcIdr: clicks > 0 ? spendIdr / clicks : 0,
		ctr: impressions > 0 ? clicks / impressions : 0,
	};
}

/**
 * Percentage change against the previous period.
 *
 * `null` when there is no baseline (previous = 0), so callers say "New" rather
 * than "+∞%" or a meaningless "+100%". Same guard as the SEO and GA4 tabs.
 */
export function percentChange(current: number, previous: number): number | null {
	if (previous === 0) return null;
	return (current - previous) / previous;
}

/** Share of a total, 0 when the total is 0. */
export function shareOfSpend(spend: number, total: number): number {
	return total > 0 ? spend / total : 0;
}

export type AccountBreakdown = AdsTotals & { customerId: string };

/**
 * One row per advertiser account.
 *
 * Kept separate rather than folded into a single site-wide total because the two
 * accounts are not the same kind of spend: one is a search campaign we control,
 * the other is a Smart campaign that writes its own copy. Blending them would
 * hide which one is producing what.
 */
export function aggregateByAccount(rows: AdsMetricRow[]): AccountBreakdown[] {
	const groups = new Map<string, AdsMetricRow[]>();
	for (const row of rows) {
		const bucket = groups.get(row.customer_id);
		if (bucket) bucket.push(row);
		else groups.set(row.customer_id, [row]);
	}

	return Array.from(groups.entries())
		.map(([customerId, groupRows]) => ({ customerId, ...summarizeAds(groupRows) }))
		.sort((a, b) => b.spendIdr - a.spendIdr || a.customerId.localeCompare(b.customerId));
}

export type CampaignBreakdown = AdsTotals & {
	customerId: string;
	campaignId: string;
	campaignName: string;
};

/**
 * One row per campaign, keyed by `customer_id + campaign_id`.
 *
 * The customer is part of the key on purpose: two accounts under one manager are
 * allowed to have campaigns with the same name, and merging them would attribute
 * one advertiser's spend to the other.
 */
export function aggregateByCampaign(rows: AdsMetricRow[]): CampaignBreakdown[] {
	const groups = new Map<string, { row: AdsMetricRow; rows: AdsMetricRow[] }>();
	for (const row of rows) {
		const key = `${row.customer_id}\u0000${row.campaign_id}`;
		const bucket = groups.get(key);
		if (bucket) bucket.rows.push(row);
		else groups.set(key, { row, rows: [row] });
	}

	return Array.from(groups.values())
		.map(({ row, rows: groupRows }) => ({
			customerId: row.customer_id,
			campaignId: row.campaign_id,
			// Ads can return an empty name for a campaign created via API before it
			// is named; fall back to the id so the table always identifies the row.
			campaignName: row.campaign_name || row.campaign_id,
			...summarizeAds(groupRows),
		}))
		.sort((a, b) => b.spendIdr - a.spendIdr || a.campaignName.localeCompare(b.campaignName));
}

/** Per-day spend, only for days that actually have rows. */
export type DailySpendPoint = { date: string; spendIdr: number };

export function dailySpend(rows: AdsMetricRow[]): DailySpendPoint[] {
	const perDay = new Map<string, number>();
	for (const row of rows) {
		perDay.set(row.metric_date, (perDay.get(row.metric_date) ?? 0) + row.cost_idr);
	}
	return Array.from(perDay.entries())
		.map(([date, spendIdr]) => ({ date, spendIdr }))
		.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** The newest day with any row — lets the page say how current the data is. */
export function newestDay(rows: AdsMetricRow[]): string | null {
	let newest: string | null = null;
	for (const row of rows) {
		if (newest === null || row.metric_date > newest) newest = row.metric_date;
	}
	return newest;
}
