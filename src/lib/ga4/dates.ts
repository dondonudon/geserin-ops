/**
 * Pure date-window helpers for the GA4 sync.
 *
 * Same rule as the Search Console helpers: dates are plain "YYYY-MM-DD" strings
 * and "today" is always supplied by the caller (Jakarta), never derived here.
 */

import { shiftDate } from "@/lib/search-console/dates";

export type Ga4Window = { startDate: string; endDate: string };

/**
 * GA4 keeps finalizing a day's data for roughly 24–48 h. Ending the window
 * before that boundary means a scheduled run does not write low numbers that a
 * later run then has to correct.
 */
export const GA4_FINALIZATION_LAG_DAYS = 2;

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
