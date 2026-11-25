/**
 * Pure normalization of raw GA4 report rows into storable shapes.
 * No I/O — unit-tested directly.
 *
 * Everything GA4 returns is a string. Two conversions matter:
 *  - `date` arrives as "20261125" (no separators), and Postgres DATE wants
 *    "2026-11-25".
 *  - `engagementRate` and `conversions` are fractional, so they must not be
 *    rounded into integers.
 */

import type { Ga4ReportRow } from "./types";

export type NormalizedChannelDaily = {
	metric_date: string;
	channel_group: string;
	sessions: number;
	active_users: number;
	conversions: number;
	engagement_rate: number;
};

export type NormalizedSourceDaily = {
	metric_date: string;
	source: string;
	medium: string;
	sessions: number;
	active_users: number;
	conversions: number;
	engagement_rate: number;
};

export type NormalizeResult<T> = {
	rows: T[];
	/** Rows dropped because expected dimension keys were missing/empty. */
	skipped: number;
};

/** "20261125" → "2026-11-25"; anything that isn't 8 digits → null. */
export function parseGa4Date(value: string | undefined): string | null {
	if (!value || !/^\d{8}$/.test(value)) return null;
	return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

/** String → non-negative integer. Unparseable/negative values become 0. */
export function toInt(value: string | undefined): number {
	const n = Number(value ?? 0);
	if (!Number.isFinite(n) || n < 0) return 0;
	return Math.round(n);
}

/** String → non-negative float. Unparseable/negative values become 0. */
export function toFloat(value: string | undefined): number {
	const n = Number(value ?? 0);
	if (!Number.isFinite(n) || n < 0) return 0;
	return n;
}

/**
 * Normalize rows from `["date", "sessionDefaultChannelGroup"]`.
 *
 * GA4 returns "(not set)" for unattributed sessions rather than omitting the
 * row; that is a real channel in its reports, so it is stored verbatim instead
 * of being dropped — dropping it would make session totals disagree with the
 * GA4 UI.
 */
export function normalizeChannelRows(
	rows: Ga4ReportRow[],
): NormalizeResult<NormalizedChannelDaily> {
	const out: NormalizedChannelDaily[] = [];
	let skipped = 0;

	for (const row of rows) {
		const [rawDate, channelGroup] = row.dimensionValues ?? [];
		const metricDate = parseGa4Date(rawDate?.value);
		if (!metricDate || !channelGroup?.value) {
			skipped += 1;
			continue;
		}
		const [sessions, activeUsers, conversions, engagementRate] = row.metricValues ?? [];
		out.push({
			metric_date: metricDate,
			channel_group: channelGroup.value,
			sessions: toInt(sessions?.value),
			active_users: toInt(activeUsers?.value),
			conversions: toFloat(conversions?.value),
			engagement_rate: toFloat(engagementRate?.value),
		});
	}

	return { rows: out, skipped };
}

/** Normalize rows from `["date", "sessionSource", "sessionMedium"]`. */
export function normalizeSourceRows(rows: Ga4ReportRow[]): NormalizeResult<NormalizedSourceDaily> {
	const out: NormalizedSourceDaily[] = [];
	let skipped = 0;

	for (const row of rows) {
		const [rawDate, source, medium] = row.dimensionValues ?? [];
		const metricDate = parseGa4Date(rawDate?.value);
		// GA4 reports a missing source/medium as "(not set)" strings, not as null,
		// so an empty value here is a genuinely malformed row.
		if (!metricDate || !source?.value || !medium?.value) {
			skipped += 1;
			continue;
		}
		const [sessions, activeUsers, conversions, engagementRate] = row.metricValues ?? [];
		out.push({
			metric_date: metricDate,
			source: source.value,
			medium: medium.value,
			sessions: toInt(sessions?.value),
			active_users: toInt(activeUsers?.value),
			conversions: toFloat(conversions?.value),
			engagement_rate: toFloat(engagementRate?.value),
		});
	}

	return { rows: out, skipped };
}
