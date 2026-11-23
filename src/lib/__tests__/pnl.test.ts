import { describe, expect, it } from "vitest";
import {
	aggregatePnl,
	buildPnl,
	buildPnlForMonth,
	isRecognized,
	monthsOfYear,
	type PnlSourceData,
	UNALLOCATED,
} from "@/lib/pnl";
import { summarizeProfit } from "@/lib/profit";

const jobProfit = (jobId: string, revenue: number, actualSpend: number) => ({
	job_id: jobId,
	job_number: jobId,
	revenue,
	actual_spend: actualSpend,
	current_profit: revenue - actualSpend,
});

describe("isRecognized", () => {
	it("recognises a job once its move date has been reached", () => {
		expect(isRecognized("2026-11-05", "2026-11-23")).toBe(true);
		expect(isRecognized("2026-11-23", "2026-11-23")).toBe(true); // moves today
		expect(isRecognized("2026-11-30", "2026-11-23")).toBe(false); // future move
	});

	it("ignores jobs without a move date", () => {
		expect(isRecognized(null, "2026-11-23")).toBe(false);
		expect(isRecognized(undefined, "2026-11-23")).toBe(false);
	});
});

describe("buildPnl", () => {
	it("agrees with summarizeProfit — one source of truth", () => {
		const profitRows = [jobProfit("a", 1_700_000, 910_000), jobProfit("b", 2_000_000, 500_000)];
		const operational = [
			{ category: "Utilities", amount: 127_000 },
			{ category: "Marketing", amount: 200_000 },
		];

		const pnl = buildPnl({
			period: "2026-09",
			jobCount: 2,
			profitRows,
			jobExpenses: [
				{ category: "Labor", amount: 1_210_000 },
				{ category: "Transport", amount: 200_000 },
			],
			operationalExpenses: operational,
		});
		const summary = summarizeProfit(profitRows, 327_000);

		expect(pnl.revenue).toBe(summary.completedRevenue);
		expect(pnl.directTotal).toBe(summary.jobCost);
		expect(pnl.grossProfit).toBe(summary.grossProfit);
		expect(pnl.opexTotal).toBe(summary.operationalTotal);
		expect(pnl.operatingProfit).toBe(summary.operatingProfit);
		expect(pnl.totalCost).toBe(summary.totalCost);
		expect(pnl.operatingMargin).toBe(summary.operatingMargin);
	});

	it("rolls job costs and overhead up by category, largest first", () => {
		const pnl = buildPnl({
			period: "2026-09",
			jobCount: 1,
			profitRows: [jobProfit("a", 5_000_000, 1_000_000)],
			jobExpenses: [
				{ category: "Transport", amount: 100_000 },
				{ category: "Labor", amount: 700_000 },
				{ category: "Labor", amount: 200_000 },
			],
			operationalExpenses: [{ category: "Utilities", amount: 50_000 }],
		});

		expect(pnl.directCosts).toEqual([
			{ category: "Labor", amount: 900_000 },
			{ category: "Transport", amount: 100_000 },
		]);
		expect(pnl.directCosts.reduce((s, l) => s + l.amount, 0)).toBe(pnl.directTotal);
	});

	it("surfaces an unallocated residual when category rows do not sum to the total", () => {
		// Mimics a truncated expense fetch: the authoritative total says 1M but only
		// 600k of category rows arrived. The statement must not silently understate.
		const pnl = buildPnl({
			period: "2026-09",
			jobCount: 1,
			profitRows: [jobProfit("a", 5_000_000, 1_000_000)],
			jobExpenses: [{ category: "Labor", amount: 600_000 }],
			operationalExpenses: [],
		});

		expect(pnl.directTotal).toBe(1_000_000);
		expect(pnl.directCosts).toContainEqual({ category: UNALLOCATED, amount: 400_000 });
		expect(pnl.directCosts.reduce((s, l) => s + l.amount, 0)).toBe(1_000_000);
	});

	it("reports a loss when overhead exists but no revenue was recognised", () => {
		const pnl = buildPnl({
			period: "2026-09",
			jobCount: 0,
			profitRows: [],
			jobExpenses: [],
			operationalExpenses: [{ category: "Utilities", amount: 250_000 }],
		});

		expect(pnl.operatingProfit).toBe(-250_000);
		expect(pnl.operatingMargin).toBeNull();
	});

	it("tolerates categories stored as null or with stray whitespace", () => {
		const pnl = buildPnl({
			period: "2026-09",
			jobCount: 1,
			profitRows: [jobProfit("a", 1_000_000, 100_000)],
			jobExpenses: [
				{ category: "  Labor ", amount: 60_000 },
				{ category: null, amount: 40_000 },
			],
			operationalExpenses: [],
		});

		expect(pnl.directCosts).toEqual([
			{ category: "Labor", amount: 60_000 },
			{ category: UNALLOCATED, amount: 40_000 },
		]);
	});
});

describe("buildPnlForMonth", () => {
	const source: PnlSourceData = {
		jobs: [
			{ id: "nov", move_date: "2026-11-05" },
			{ id: "nov-future", move_date: "2026-11-30" },
			{ id: "oct", move_date: "2026-10-20" },
		],
		profitRows: [
			jobProfit("nov", 3_000_000, 1_000_000),
			jobProfit("nov-future", 9_000_000, 9_000_000),
			jobProfit("oct", 2_000_000, 500_000),
		],
		jobExpenses: [
			// Booked in October but belongs to the November job — must still land in
			// November's cost, matching job_profit_summary.actual_spend.
			{ job_id: "nov", category: "Labor", amount: 1_000_000 },
			{ job_id: "nov-future", category: "Labor", amount: 9_000_000 },
			{ job_id: "oct", category: "Labor", amount: 500_000 },
		],
		operationalExpenses: [
			{ category: "Utilities", amount: 70_000, incurred_at: "2026-11-02" },
			{ category: "Utilities", amount: 30_000, incurred_at: "2026-10-02" },
		],
	};

	it("includes only jobs whose move has happened in that month", () => {
		const pnl = buildPnlForMonth(source, "2026-11", "2026-11-23");

		expect(pnl.jobCount).toBe(1); // nov-future has not moved yet
		expect(pnl.revenue).toBe(3_000_000);
		expect(pnl.operatingProfit).toBe(3_000_000 - 1_000_000 - 70_000);
	});

	it("attributes a job's whole cost to its revenue month, not its incurred month", () => {
		const pnl = buildPnlForMonth(source, "2026-11", "2026-11-23");

		expect(pnl.directCosts).toEqual([{ category: "Labor", amount: 1_000_000 }]);
		expect(pnl.directCosts.reduce((s, l) => s + l.amount, 0)).toBe(pnl.directTotal);
	});

	it("buckets overhead by incurred_at month", () => {
		expect(buildPnlForMonth(source, "2026-10", "2026-11-23").opexTotal).toBe(30_000);
		expect(buildPnlForMonth(source, "2026-11", "2026-11-23").opexTotal).toBe(70_000);
	});

	it("returns an empty statement for a month with no activity", () => {
		const pnl = buildPnlForMonth(source, "2026-08", "2026-11-23");

		expect(pnl.jobCount).toBe(0);
		expect(pnl.revenue).toBe(0);
		expect(pnl.operatingProfit).toBe(0);
		expect(pnl.directCosts).toEqual([]);
	});
});

describe("aggregatePnl", () => {
	const month = (period: string, revenue: number, direct: number, opex: number) =>
		buildPnl({
			period,
			jobCount: 1,
			profitRows: [jobProfit(period, revenue, direct)],
			jobExpenses: [{ category: "Labor", amount: direct }],
			operationalExpenses: [{ category: "Utilities", amount: opex }],
		});

	it("sums the months and recomputes margins from the totals", () => {
		const total = aggregatePnl("2026", [month("2026-01", 1_000_000, 400_000, 100_000)]);

		expect(total.revenue).toBe(1_000_000);
		expect(total.directTotal).toBe(400_000);
		expect(total.opexTotal).toBe(100_000);
		expect(total.grossProfit).toBe(600_000);
		expect(total.operatingProfit).toBe(500_000);
		expect(total.operatingMargin).toBe(50);
		expect(total.jobCount).toBe(1);
	});

	it("does not average per-month margins", () => {
		// Two months at 50% and 0% margin, but weighted: 300k profit on 2.3M revenue.
		const total = aggregatePnl("2026", [
			month("2026-01", 1_000_000, 500_000, 0),
			month("2026-02", 1_300_000, 1_500_000, 0),
		]);

		expect(total.operatingProfit).toBe(300_000);
		expect(total.operatingMargin).toBe(13); // 300k / 2.3M — not (50 + 0) / 2
	});

	it("merges category lines across months", () => {
		const total = aggregatePnl("2026", [
			month("2026-01", 1_000_000, 100_000, 50_000),
			month("2026-02", 1_000_000, 200_000, 70_000),
		]);

		expect(total.directCosts).toEqual([{ category: "Labor", amount: 300_000 }]);
		expect(total.opex).toEqual([{ category: "Utilities", amount: 120_000 }]);
	});

	it("handles an empty year", () => {
		const total = aggregatePnl("2026", []);

		expect(total.revenue).toBe(0);
		expect(total.operatingProfit).toBe(0);
		expect(total.operatingMargin).toBeNull();
		expect(total.directCosts).toEqual([]);
	});
});

describe("monthsOfYear", () => {
	it("returns 12 zero-padded month keys", () => {
		const months = monthsOfYear(2026);

		expect(months).toHaveLength(12);
		expect(months[0]).toBe("2026-01");
		expect(months[11]).toBe("2026-12");
	});
});
