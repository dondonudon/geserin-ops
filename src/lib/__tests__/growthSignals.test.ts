import { describe, expect, it } from "vitest";
import { type SourceCoverage, sourceCoverage } from "@/lib/growth/funnel";
import {
	advisorySignals,
	dataQualitySummary,
	MIN_SPEND_WITHOUT_RETURN_IDR,
	missingDataSignals,
	orderSignals,
	type Signal,
	spendWithoutReturnSignal,
	unattributedLeadsSignal,
} from "@/lib/growth/signals";
import type { DateWindow } from "@/lib/search-console/dates";

const WINDOW: DateWindow = { startDate: "2026-11-01", endDate: "2026-11-28" };

const full = (source: SourceCoverage["source"]) => sourceCoverage(source, "2026-05-05", WINDOW);
const partial = (source: SourceCoverage["source"]) => sourceCoverage(source, "2026-11-26", WINDOW);

describe("missingDataSignals", () => {
	it("reports only the sources that cannot speak for the window", () => {
		const signals = missingDataSignals([full("gsc"), partial("ads"), partial("ga4")]);

		expect(signals).toHaveLength(2);
		expect(signals.map((s) => s.metrics.source)).toEqual(["ads", "ga4"]);
		expect(signals.every((s) => s.priority === "high")).toBe(true);
	});

	it("is silent when every source covers the window", () => {
		expect(missingDataSignals([full("gsc"), full("ads")])).toEqual([]);
	});
});

describe("spendWithoutReturnSignal", () => {
	it("fires above the threshold with no conversions", () => {
		const signal = spendWithoutReturnSignal({
			spendIdr: 73_932,
			conversions: 0,
			coverage: full("ads"),
		});

		expect(signal?.type).toBe("spend_without_return");
		expect(signal?.metrics.spendIdr).toBe(73_932);
	});

	it("stays silent below the threshold", () => {
		expect(
			spendWithoutReturnSignal({
				spendIdr: MIN_SPEND_WITHOUT_RETURN_IDR - 1,
				conversions: 0,
				coverage: full("ads"),
			}),
		).toBeNull();
	});

	it("stays silent when a conversion was recorded", () => {
		expect(
			spendWithoutReturnSignal({ spendIdr: 90_000, conversions: 1, coverage: full("ads") }),
		).toBeNull();
	});

	it("stays silent when the spend figure itself is incomplete", () => {
		// A partial spend total against zero conversions is the false positive that
		// would make this panel untrustworthy.
		expect(
			spendWithoutReturnSignal({
				spendIdr: 73_932,
				conversions: 0,
				coverage: partial("ads"),
			}),
		).toBeNull();
	});
});

describe("unattributedLeadsSignal", () => {
	it("fires when no lead came from the website intake", () => {
		const signal = unattributedLeadsSignal({ totalLeads: 42, websiteLeads: 0 });

		expect(signal?.type).toBe("unattributed_leads");
		expect(signal?.priority).toBe("medium");
		expect(signal?.metrics.totalLeads).toBe(42);
	});

	it("stays silent once a website lead exists", () => {
		expect(unattributedLeadsSignal({ totalLeads: 42, websiteLeads: 1 })).toBeNull();
	});

	it("stays silent with no leads at all", () => {
		expect(unattributedLeadsSignal({ totalLeads: 0, websiteLeads: 0 })).toBeNull();
	});
});

describe("orderSignals", () => {
	it("orders by priority and stays stable within one", () => {
		const signals: Signal[] = [
			{ type: "unattributed_leads", priority: "medium", metrics: {}, sources: ["leads"] },
			{ type: "spend_without_return", priority: "high", metrics: {}, sources: ["ads"] },
			{ type: "missing_data", priority: "high", metrics: {}, sources: ["ga4"] },
		];

		expect(orderSignals(signals).map((s) => s.type)).toEqual([
			"missing_data",
			"spend_without_return",
			"unattributed_leads",
		]);
	});
});

describe("advisory vs data-quality", () => {
	const signals: Signal[] = [
		{
			type: "missing_data",
			priority: "high",
			metrics: { source: "ga4", coveredDays: 2, windowDays: 28, dataFrom: "2026-11-25" },
			sources: ["ga4"],
		},
		{
			type: "spend_without_return",
			priority: "high",
			metrics: { spendIdr: 73_932 },
			sources: ["ads"],
		},
		{
			type: "unattributed_leads",
			priority: "medium",
			metrics: { totalLeads: 42 },
			sources: ["leads"],
		},
	];

	it("never hands data-quality gaps to the advisor as advice", () => {
		// Live, advising on these produced "confirm the GA4 tag is installed" three
		// times over — for a property that is simply younger than the window.
		expect(advisorySignals(signals).map((s) => s.type)).toEqual([
			"spend_without_return",
			"unattributed_leads",
		]);
	});

	it("summarises data-quality gaps as one line each, for context", () => {
		expect(dataQualitySummary(signals)).toEqual(["ga4 covers 2 of 28 days (starts 2026-11-25)"]);
	});
});
