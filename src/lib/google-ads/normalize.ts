/**
 * Pure normalization of Google Ads rows into storable shapes.
 * No I/O — unit-tested directly.
 */

import type { AdsCampaignRow } from "./types";

export type NormalizedCampaignDaily = {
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

export type NormalizeResult<T> = { rows: T[]; skipped: number };

/** Guards shared with the GA4 normalizer, kept local to avoid coupling modules. */
function toCount(value: string | undefined): number {
	const n = Number(value ?? 0);
	if (!Number.isFinite(n) || n < 0) return 0;
	return Math.round(n);
}

function toFloat(value: string | undefined): number {
	const n = Number(value ?? 0);
	if (!Number.isFinite(n) || n < 0) return 0;
	return n;
}

/**
 * Ads reports spend in micros (millionths of the account currency unit).
 *
 * This database stores money as BIGINT whole rupiah — `jobs.revenue` does the
 * same — so the conversion happens here, exactly once, and rounds rather than
 * truncates (a half-rupiah of spend should not silently vanish).
 */
export function costMicrosToIdr(costMicros: string | undefined): number {
	const micros = Number(costMicros ?? 0);
	if (!Number.isFinite(micros) || micros < 0) return 0;
	return Math.round(micros / 1_000_000);
}

/**
 * Normalize `campaign` report rows.
 *
 * A row needs a campaign id and a `YYYY-MM-DD` segment date; anything else is
 * skipped and counted rather than inserted with nulls.
 */
export function normalizeCampaignRows(
	rows: AdsCampaignRow[],
): NormalizeResult<NormalizedCampaignDaily> {
	const out: NormalizedCampaignDaily[] = [];
	let skipped = 0;

	for (const row of rows) {
		const campaignId = row.campaign?.id;
		const date = row.segments?.date;
		if (!campaignId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
			skipped += 1;
			continue;
		}

		out.push({
			metric_date: date,
			campaign_id: campaignId,
			campaign_name: row.campaign?.name ?? "",
			impressions: toCount(row.metrics?.impressions),
			clicks: toCount(row.metrics?.clicks),
			cost_idr: costMicrosToIdr(row.metrics?.costMicros),
			conversions: toFloat(row.metrics?.conversions),
			all_conversions: toFloat(row.metrics?.allConversions),
		});
	}

	return { rows: out, skipped };
}
