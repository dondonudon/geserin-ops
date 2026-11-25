/**
 * Pure date-window helpers for the GA4 sync.
 *
 * Same rule as the Search Console helpers: dates are plain "YYYY-MM-DD" strings
 * and "today" is always supplied by the caller (Jakarta), never derived here.
 */

import { shiftDate } from "@/lib/search-console/dates";

export type Ga4Window = { startDate: string; endDate: string };

/**
 * How far back the window stops.
 *
 * `1` matches what GA4's own UI shows by default (yesterday), and that
 * alignment is the point: the dashboard is meant to agree with the UI it
 * mirrors. Yesterday's numbers are still being finalized, but every run
 * re-covers a 7-day band, so the next run overwrites them — provisional for a
 * day, then corrected.
 *
 * `2` was the original choice and it made a brand-new dashboard look broken:
 * with data only from yesterday onwards, nothing at all appears for two days.
 */
export const GA4_FINALIZATION_LAG_DAYS = 1;

/** 90 days is enough to see a quarter of trend and well inside GA4 retention. */
export const GA4_DEFAULT_LOOKBACK_DAYS = 90;

export function ga4SyncWindow(
	today: string,
	options: { lookbackDays?: number; lagDays?: number } = {},
): Ga4Window {
	const lookbackDays = options.lookbackDays ?? GA4_DEFAULT_LOOKBACK_DAYS;
	const lagDays = options.lagDays ?? GA4_FINALIZATION_LAG_DAYS;
	if (lookbackDays < 1) throw new Error("lookbackDays must be >= 1");

	const endDate = shiftDate(today, -lagDays);
	const startDate = shiftDate(endDate, -(lookbackDays - 1));
	return { startDate, endDate };
}
