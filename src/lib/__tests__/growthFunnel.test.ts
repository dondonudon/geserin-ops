import { describe, expect, it } from "vitest";
import {
	buildFunnel,
	combineCoverage,
	countDays,
	daysInWindow,
	gatedRatio,
	periodChange,
	type SourceCoverage,
	sourceCoverage,
} from "@/lib/growth/funnel";
import type { DateWindow } from "@/lib/search-console/dates";

const WINDOW: DateWindow = { startDate: "2026-11-01", endDate: "2026-11-28" };

function coverage(source: SourceCoverage["source"], dataFrom: string | null): SourceCoverage {
	return sourceCoverage(source, dataFrom, WINDOW);
}

describe("countDays", () => {
	it("counts inclusively", () => {
		expect(countDays("2026-11-01", "2026-11-01")).toBe(1);
		expect(countDays("2026-11-01", "2026-11-28")).toBe(28);
	});

	it("returns 0 when the range is inverted", () => {
		expect(countDays("2026-11-28", "2026-11-01")).toBe(0);
	});

	it("measures the window inclusively", () => {
		expect(daysInWindow(WINDOW)).toBe(28);
	});
});

describe("sourceCoverage", () => {
	it("is complete when the source predates the window", () => {
		const result = coverage("gsc", "2026-05-05");

		expect(result.coveredDays).toBe(28);
		expect(result.ratio).toBe(1);
		expect(result.sufficient).toBe(true);
	});

	it("is partial when the source starts inside the window", () => {
		// 21 Nov → 28 Nov is 8 days of 28.
		const result = coverage("ga4", "2026-11-21");

		expect(result.coveredDays).toBe(8);
		expect(result.sufficient).toBe(false);
	});

	it("is never sufficient when the source has no data at all", () => {
		const result = coverage("ads", null);

		expect(result.dataFrom).toBeNull();
		expect(result.coveredDays).toBe(0);
		expect(result.sufficient).toBe(false);
	});

	it("is zero when the first date falls after the window ends", () => {
		expect(coverage("ads", "2026-12-05").coveredDays).toBe(0);
	});

	it("treats 90% as the threshold", () => {
		// 26/28 = 92.9% is trustworthy; 25/28 = 89.3% is not.
		expect(coverage("gsc", "2026-11-03").sufficient).toBe(true);
		expect(coverage("gsc", "2026-11-04").sufficient).toBe(false);
	});
});

describe("combineCoverage", () => {
	it("takes the weakest part, not an average", () => {
		const combined = combineCoverage([
			coverage("gsc", "2026-05-05"),
			coverage("ads", "2026-11-26"),
		]);

		// Averaging 100% with 11% would land near 55% — still wrong, and still
		// above the floor. The total is only as complete as the worst source.
		expect(combined.sufficient).toBe(false);
		expect(combined.coveredDays).toBe(3);
		expect(combined.source).toBe("combined");
	});

	it("is sufficient only when every part is", () => {
		expect(
			combineCoverage([coverage("gsc", "2026-05-05"), coverage("ads", "2026-01-01")]).sufficient,
		).toBe(true);
	});

	it("reports no start date when a part has never reported", () => {
		expect(
			combineCoverage([coverage("gsc", "2026-05-05"), coverage("ads", null)]).dataFrom,
		).toBeNull();
	});
});

describe("gatedRatio", () => {
	it("refuses to divide on incomplete coverage", () => {
		const result = gatedRatio(73_932, 42, coverage("ads", "2026-11-26"));

		expect(result.value).toBeNull();
		expect(result.reason).toBe("insufficient_coverage");
	});

	it("refuses to divide by zero, and says so differently", () => {
		const result = gatedRatio(73_932, 0, coverage("ads", "2026-01-01"));

		expect(result.value).toBeNull();
		expect(result.reason).toBe("no_denominator");
	});

	it("divides when both the coverage and the denominator allow it", () => {
		expect(gatedRatio(90_000, 45, coverage("gsc", "2026-01-01")).value).toBe(2_000);
	});
});

describe("periodChange", () => {
	it("returns null without a baseline", () => {
		expect(periodChange(42, 0)).toBeNull();
	});

	it("returns the signed ratio", () => {
		expect(periodChange(50, 100)).toBeCloseTo(-0.5);
	});
});

describe("buildFunnel", () => {
	const full = coverage("gsc", "2026-05-05");
	const partial = coverage("ga4", "2026-11-21");

	it("marks an uncovered stage as a gap and gives it no numbers", () => {
		const steps = buildFunnel([
			{ key: "clicks", chain: "search", kind: "count", value: 100, coverage: full },
			{ key: "sessions", chain: "site", kind: "count", value: 4, coverage: partial },
		]);
		const sessions = steps[1];

		expect(sessions?.measurable).toBe(false);
		expect(sessions?.step).toBeNull();
	});

	it("computes a step between adjacent stages of the same chain", () => {
		const steps = buildFunnel([
			{ key: "leads", chain: "business", kind: "count", value: 42, coverage: full },
			{ key: "jobs", chain: "business", kind: "count", value: 6, coverage: full },
		]);

		expect(steps[1]?.chainBreakBefore).toBe(false);
		expect(steps[1]?.step?.value).toBeCloseTo(6 / 42);
	});

	it("never computes a step across a chain boundary", () => {
		const steps = buildFunnel([
			{ key: "clicks", chain: "search", kind: "count", value: 100, coverage: full },
			{ key: "sessions", chain: "site", kind: "count", value: 90, coverage: full },
		]);

		// 90 sessions from 100 clicks looks like a healthy 90% conversion and is
		// meaningless: sessions include traffic clicks never had.
		expect(steps[1]?.chainBreakBefore).toBe(true);
		expect(steps[1]?.step).toBeNull();
	});

	it("expresses the money stage as value per unit of the stage above", () => {
		const steps = buildFunnel([
			{ key: "jobs", chain: "business", kind: "count", value: 6, coverage: full },
			{ key: "revenue", chain: "business", kind: "money", value: 28_450_000, coverage: full },
		]);
		const revenue = steps[1];

		expect(revenue?.step).toBeNull();
		expect(revenue?.perUnit?.value).toBeCloseTo(28_450_000 / 6);
	});

	it("gates the money stage on the same coverage rule", () => {
		const steps = buildFunnel([
			{ key: "jobs", chain: "business", kind: "count", value: 6, coverage: full },
			{ key: "revenue", chain: "business", kind: "money", value: 1_000_000, coverage: partial },
		]);

		expect(steps[1]?.measurable).toBe(false);
		expect(steps[1]?.perUnit).toBeNull();
	});
});
