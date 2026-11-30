import { describe, expect, it } from "vitest";
import {
	type AdsMetricRow,
	aggregateByAccount,
	aggregateByCampaign,
	dailySpend,
	newestDay,
	percentChange,
	shareOfSpend,
	summarizeAds,
} from "@/lib/google-ads/metrics";

function adsRow(overrides: Partial<AdsMetricRow> = {}): AdsMetricRow {
	return {
		customer_id: "4954180135",
		metric_date: "2026-11-20",
		campaign_id: "24555040720",
		campaign_name: "Campaign #1",
		impressions: 100,
		clicks: 10,
		cost_idr: 50_000,
		conversions: 0,
		all_conversions: 1,
		...overrides,
	};
}

describe("summarizeAds", () => {
	it("sums counts and derives CPC from the totals", () => {
		const totals = summarizeAds([
			adsRow({ impressions: 100, clicks: 10, cost_idr: 50_000 }),
			adsRow({ impressions: 300, clicks: 30, cost_idr: 30_000 }),
		]);

		expect(totals.impressions).toBe(400);
		expect(totals.clicks).toBe(40);
		expect(totals.spendIdr).toBe(80_000);
		expect(totals.cpcIdr).toBe(2_000);
		expect(totals.ctr).toBeCloseTo(0.1);
	});

	it("weights CPC by clicks instead of averaging per-row CPCs", () => {
		// Naive mean of the two CPCs would be (1000 + 3000) / 2 = 2000. The true
		// cost per click is total spend over total clicks, which is not that.
		const totals = summarizeAds([
			adsRow({ clicks: 90, cost_idr: 90_000 }), // CPC 1000
			adsRow({ clicks: 10, cost_idr: 30_000 }), // CPC 3000
		]);

		expect(totals.cpcIdr).toBe(1_200);
		expect(totals.cpcIdr).not.toBe(2_000);
	});

	it("reports 0 rather than NaN or Infinity when nothing was clicked", () => {
		const totals = summarizeAds([adsRow({ impressions: 500, clicks: 0, cost_idr: 0 })]);

		expect(totals.cpcIdr).toBe(0);
		expect(totals.ctr).toBe(0);
	});

	it("is zero for an empty range", () => {
		const totals = summarizeAds([]);

		expect(totals).toEqual({
			impressions: 0,
			clicks: 0,
			spendIdr: 0,
			conversions: 0,
			allConversions: 0,
			cpcIdr: 0,
			ctr: 0,
		});
	});
});

describe("percentChange", () => {
	it("returns null when there is no baseline", () => {
		// Callers render "New" here; "+100%" or "+∞%" would both be wrong.
		expect(percentChange(500, 0)).toBeNull();
	});

	it("returns 0 for an unchanged value", () => {
		expect(percentChange(500, 500)).toBe(0);
	});

	it("returns a signed ratio otherwise", () => {
		expect(percentChange(150, 100)).toBeCloseTo(0.5);
		expect(percentChange(50, 100)).toBeCloseTo(-0.5);
	});
});

describe("aggregateByAccount", () => {
	it("keeps accounts separate and sorts by spend", () => {
		const rows = [
			adsRow({ customer_id: "1111111111", cost_idr: 10_000 }),
			adsRow({ customer_id: "2222222222", cost_idr: 90_000 }),
		];
		const accounts = aggregateByAccount(rows);

		expect(accounts.map((a) => a.customerId)).toEqual(["2222222222", "1111111111"]);
		expect(accounts[0]?.spendIdr).toBe(90_000);
	});
});

describe("aggregateByCampaign", () => {
	it("does not merge same-named campaigns from different accounts", () => {
		const rows = [
			adsRow({ customer_id: "1111111111", campaign_id: "a", campaign_name: "Search" }),
			adsRow({ customer_id: "2222222222", campaign_id: "b", campaign_name: "Search" }),
		];
		const campaigns = aggregateByCampaign(rows);

		// Merging them would attribute one advertiser's spend to the other.
		expect(campaigns).toHaveLength(2);
		expect(new Set(campaigns.map((c) => c.customerId))).toEqual(
			new Set(["1111111111", "2222222222"]),
		);
	});

	it("falls back to the campaign id when Ads returned no name", () => {
		const [campaign] = aggregateByCampaign([adsRow({ campaign_name: "" })]);

		expect(campaign?.campaignName).toBe("24555040720");
	});
});

describe("dailySpend", () => {
	it("sums campaigns per day", () => {
		const points = dailySpend([
			adsRow({ metric_date: "2026-11-20", cost_idr: 10_000 }),
			adsRow({ metric_date: "2026-11-20", campaign_id: "other", cost_idr: 5_000 }),
			adsRow({ metric_date: "2026-11-22", cost_idr: 7_000 }),
		]);

		expect(points).toEqual([
			{ date: "2026-11-20", spendIdr: 15_000 },
			{ date: "2026-11-22", spendIdr: 7_000 },
		]);
	});

	it("omits days with no rows instead of plotting them as zero", () => {
		// A gap means "not reported yet", not "we spent nothing". The chart relies
		// on the absence of the day; inventing a 0 would draw a cliff.
		const points = dailySpend([
			adsRow({ metric_date: "2026-11-20" }),
			adsRow({ metric_date: "2026-11-23" }),
		]);

		expect(points.map((p) => p.date)).toEqual(["2026-11-20", "2026-11-23"]);
	});
});

describe("newestDay", () => {
	it("returns null when there are no rows", () => {
		expect(newestDay([])).toBeNull();
	});

	it("returns the latest metric date regardless of row order", () => {
		expect(
			newestDay([adsRow({ metric_date: "2026-11-22" }), adsRow({ metric_date: "2026-11-19" })]),
		).toBe("2026-11-22");
	});
});

describe("shareOfSpend", () => {
	it("is 0 when the total is 0", () => {
		expect(shareOfSpend(0, 0)).toBe(0);
	});

	it("is the fraction of total spend", () => {
		expect(shareOfSpend(25_000, 100_000)).toBeCloseTo(0.25);
	});
});
