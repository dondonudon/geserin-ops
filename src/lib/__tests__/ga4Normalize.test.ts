import { describe, expect, it } from "vitest";
import {
	normalizeChannelRows,
	normalizeSourceRows,
	parseGa4Date,
	toFloat,
	toInt,
} from "@/lib/ga4/normalize";
import type { Ga4ReportRow } from "@/lib/ga4/types";

/** GA4 sends every value as a string, including numbers. */
function row(dimensions: string[], metrics: string[]): Ga4ReportRow {
	return {
		dimensionValues: dimensions.map((value) => ({ value })),
		metricValues: metrics.map((value) => ({ value })),
	};
}

describe("parseGa4Date", () => {
	it("converts the compact GA4 date to a Postgres DATE", () => {
		expect(parseGa4Date("20261125")).toBe("2026-11-25");
	});

	it("rejects already-separated and malformed dates", () => {
		expect(parseGa4Date("2026-11-25")).toBeNull();
		expect(parseGa4Date("202611")).toBeNull();
		expect(parseGa4Date(undefined)).toBeNull();
	});
});

describe("toInt / toFloat", () => {
	it("parses numeric strings", () => {
		expect(toInt("12")).toBe(12);
		expect(toInt("12.6")).toBe(13);
		expect(toFloat("0.6234")).toBeCloseTo(0.6234, 6);
	});

	it("collapses garbage and negatives to zero rather than NaN", () => {
		expect(toInt("abc")).toBe(0);
		expect(toInt("-5")).toBe(0);
		expect(toFloat(undefined)).toBe(0);
		expect(Number.isNaN(toFloat("n/a"))).toBe(false);
	});
});

describe("normalizeChannelRows", () => {
	it("maps a well-formed row", () => {
		const { rows, skipped } = normalizeChannelRows([
			row(["20261125", "Organic Search"], ["12", "10", "1", "0.5"]),
		]);

		expect(skipped).toBe(0);
		expect(rows).toEqual([
			{
				metric_date: "2026-11-25",
				channel_group: "Organic Search",
				sessions: 12,
				active_users: 10,
				conversions: 1,
				engagement_rate: 0.5,
			},
		]);
	});

	it("keeps fractional conversions instead of rounding them away", () => {
		const { rows } = normalizeChannelRows([row(["20261125", "Paid"], ["1", "1", "0.25", "1"])]);
		expect(rows[0]?.conversions).toBe(0.25);
	});

	it("keeps '(not set)' — dropping it would disagree with the GA4 UI", () => {
		const { rows, skipped } = normalizeChannelRows([
			row(["20261125", "(not set)"], ["3", "3", "0", "0"]),
		]);
		expect(skipped).toBe(0);
		expect(rows[0]?.channel_group).toBe("(not set)");
	});

	it("skips rows with a bad date or missing channel and counts them", () => {
		const { rows, skipped } = normalizeChannelRows([
			row(["2026-11-25", "Organic"], ["1", "1", "0", "0"]),
			row(["20261125"], ["1", "1", "0", "0"]),
		]);
		expect(rows).toHaveLength(0);
		expect(skipped).toBe(2);
	});
});

describe("normalizeSourceRows", () => {
	it("maps date + source + medium", () => {
		const { rows, skipped } = normalizeSourceRows([
			row(["20261101", "google", "organic"], ["7", "6", "1", "0.4"]),
		]);

		expect(skipped).toBe(0);
		expect(rows[0]).toMatchObject({
			metric_date: "2026-11-01",
			source: "google",
			medium: "organic",
			sessions: 7,
			active_users: 6,
		});
	});

	it("skips a row missing medium", () => {
		const { rows, skipped } = normalizeSourceRows([
			row(["20261101", "google"], ["7", "6", "1", "0.4"]),
		]);
		expect(rows).toHaveLength(0);
		expect(skipped).toBe(1);
	});
});
