import { describe, expect, it } from "vitest";
import {
	type DayRow,
	evaluateRecheck,
	type RecheckResult,
	summarizeWindow,
} from "@/lib/google-ads/recheck";

function day(i: number, overrides: Partial<DayRow> = {}): DayRow {
	return {
		date: `2026-12-${String(i).padStart(2, "0")}`,
		impressions: 70,
		clicks: 12,
		costIdr: 50_000,
		leads: 0,
		...overrides,
	};
}

const rows = (n: number, overrides: Partial<DayRow> = {}) =>
	Array.from({ length: n }, (_, i) => day(i + 1, overrides));

const base = {
	baseline: [...rows(13), day(14, { leads: 3 })],
	dailyBudgetIdr: 50_000,
	broadEnabled: [] as string[],
	recommendationAdds: 0,
};

const codes = (r: RecheckResult) => r.findings.map((f) => f.code);

describe("evaluateRecheck", () => {
	it("holds judgement until three full days exist, but still flags re-enabled broad keywords", () => {
		const result = evaluateRecheck({
			...base,
			after: rows(2),
			broadEnabled: ["mover pindah rumah"],
		});

		expect(codes(result)).toEqual(["broad_enabled", "too_early"]);
	});

	it("flags under-delivery from the last three days, not the whole window", () => {
		const after = [
			...rows(4),
			day(5, { costIdr: 20_000 }),
			day(6, { costIdr: 20_000 }),
			day(7, { costIdr: 20_000 }),
		];

		expect(codes(evaluateRecheck({ ...base, after }))).toContain("under_spend");
	});

	it("does not call healthy delivery under-spend", () => {
		const after = rows(5);

		expect(codes(evaluateRecheck({ ...base, after }))).not.toContain("under_spend");
	});

	it("flags a keyword added through a Google recommendation", () => {
		const result = evaluateRecheck({ ...base, after: rows(5), recommendationAdds: 2 });

		expect(codes(result)).toContain("recommendation_applied");
	});

	it("reports no leads only after a window long enough to mean something", () => {
		expect(codes(evaluateRecheck({ ...base, after: rows(9) }))).not.toContain("no_leads");
		expect(codes(evaluateRecheck({ ...base, after: rows(10) }))).toContain("no_leads");
	});

	it("flags a cost per lead more than 1.5x the baseline as watch, not act", () => {
		const after = [...rows(9), day(10, { leads: 1 })]; // 500k / 1 lead vs 700k / 3 leads
		const result = evaluateRecheck({ ...base, after });

		expect(result.findings.find((f) => f.code === "cost_per_lead_worse")?.level).toBe("watch");
	});

	it("says ok when nothing fires", () => {
		const after = [...rows(9), day(10, { leads: 2 })];

		expect(codes(evaluateRecheck({ ...base, after }))).toEqual(["ok"]);
	});
});

describe("summarizeWindow", () => {
	it("returns a null cost per lead when there are no leads", () => {
		expect(summarizeWindow(rows(3)).costPerLeadIdr).toBeNull();
	});
});
