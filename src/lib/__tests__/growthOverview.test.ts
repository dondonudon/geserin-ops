import { describe, expect, it } from "vitest";
import { advisorContext, campaignEra } from "@/lib/growth/overview";
import type { GrowthSnapshot } from "@/lib/growth/queries";

const WINDOW = { startDate: "2026-10-30", endDate: "2026-11-26" };

function adsOn(dataFrom: string | null): GrowthSnapshot["ads"] {
	return {
		spendIdr: 73_932,
		clicks: 15,
		impressions: 1_342,
		conversions: 0,
		allConversions: 6,
		dataFrom,
	};
}

function snapshot(overrides: Partial<GrowthSnapshot> = {}): GrowthSnapshot {
	return {
		window: WINDOW,
		gsc: { clicks: 300, impressions: 4_000, dataFrom: "2026-06-28" },
		ads: adsOn(null),
		ga4: { sessions: 40, conversions: 8, dataFrom: "2026-11-25" },
		leads: { total: 42, website: 0, dataFrom: "2026-05-11" },
		jobs: { delivered: 6, revenueIdr: 28_450_000, dataFrom: "2026-05-20" },
		...overrides,
	};
}

describe("campaignEra", () => {
	it("reports the start date when the campaign began inside the window", () => {
		expect(campaignEra(snapshot({ ads: adsOn("2026-11-26") }))).toEqual({
			startedOn: "2026-11-26",
		});
	});

	it("says nothing when the campaign predates the window", () => {
		expect(campaignEra(snapshot({ ads: adsOn("2026-09-01") }))).toBeNull();
	});

	it("says nothing when ads never served", () => {
		expect(campaignEra(snapshot())).toBeNull();
	});

	it("says nothing when the campaign started after the window", () => {
		expect(campaignEra(snapshot({ ads: adsOn("2026-12-01") }))).toBeNull();
	});

	it("says nothing when there is no business history to confuse with the campaign", () => {
		expect(
			campaignEra(
				snapshot({
					ads: adsOn("2026-11-10"),
					leads: { total: 3, website: 0, dataFrom: "2026-11-15" },
					jobs: { delivered: 0, revenueIdr: 0, dataFrom: null },
				}),
			),
		).toBeNull();
	});
});

describe("advisorContext", () => {
	it("includes the day paid traffic began", () => {
		const context = advisorContext(snapshot({ ads: adsOn("2026-11-26") }));

		expect(context.ads_first_day).toBe("2026-11-26");
	});

	it("omits the key when ads never served", () => {
		expect(advisorContext(snapshot())).not.toHaveProperty("ads_first_day");
	});
});
