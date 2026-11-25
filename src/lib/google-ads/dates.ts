/**
 * Pure date-window helpers for the Ads sync.
 *
 * Ads reporting is final sooner than GA4's — one day is enough — but the same
 * rule applies: "today" is supplied by the caller (Jakarta), never derived here.
 */

import { shiftDate } from "@/lib/search-console/dates";

export type AdsWindow = { startDate: string; endDate: string };

export const ADS_FINALIZATION_LAG_DAYS = 1;
/**
 * Short default window: the daily run only needs to re-cover recent days.
 * History comes from `ads:backfill` once a campaign has actually run.
 */
export const ADS_DEFAULT_LOOKBACK_DAYS = 7;

export function adsSyncWindow(
	today: string,
	options: { lookbackDays?: number; lagDays?: number } = {},
): AdsWindow {
	const lookbackDays = options.lookbackDays ?? ADS_DEFAULT_LOOKBACK_DAYS;
	const lagDays = options.lagDays ?? ADS_FINALIZATION_LAG_DAYS;
	if (lookbackDays < 1) throw new Error("lookbackDays must be >= 1");

	const endDate = shiftDate(today, -lagDays);
	const startDate = shiftDate(endDate, -(lookbackDays - 1));
	return { startDate, endDate };
}
