import { describe, expect, it } from "vitest";
import { costMicrosToIdr, normalizeCampaignRows } from "@/lib/google-ads/normalize";
import type { AdsCampaignRow } from "@/lib/google-ads/types";

function row(overrides: Partial<AdsCampaignRow> = {}): AdsCampaignRow {
	return {
		campaign: { id: "111", name: "Jasa Pindah — Search" },
		segments: { date: "2026-11-05" },
		metrics: {
			impressions: "120",
			clicks: "7",
			costMicros: "1500000",
			conversions: "0",
			allConversions: "1.5",
		},
		...overrides,
	};
}

describe("costMicrosToIdr", () => {
	it("converts millionths to whole rupiah", () => {
		expect(costMicrosToIdr("1000000")).toBe(1);
		expect(costMicrosToIdr("25500000")).toBe(26); // 25.5 rounds, not truncates
		expect(costMicrosToIdr("0")).toBe(0);
	});

	it("never returns NaN or a negative for junk input", () => {
		expect(costMicrosToIdr(undefined)).toBe(0);
		expect(costMicrosToIdr("n/a")).toBe(0);
		expect(costMicrosToIdr("-1000000")).toBe(0);
	});
});

describe("normalizeCampaignRows", () => {
	it("maps a well-formed row", () => {
		const { rows, skipped } = normalizeCampaignRows([row()]);

		expect(skipped).toBe(0);
		expect(rows[0]).toEqual({
			metric_date: "2026-11-05",
			campaign_id: "111",
			campaign_name: "Jasa Pindah — Search",
			impressions: 120,
			clicks: 7,
			cost_idr: 2,
			conversions: 0,
			all_conversions: 1.5,
		});
	});

	it("keeps fractional conversions", () => {
		const { rows } = normalizeCampaignRows([
			row({
				metrics: { impressions: "1", clicks: "1", costMicros: "0", allConversions: "0.25" },
			}),
		]);
		expect(rows[0]?.all_conversions).toBe(0.25);
		expect(rows[0]?.conversions).toBe(0);
	});

	it("tolerates a missing campaign name", () => {
		const { rows } = normalizeCampaignRows([row({ campaign: { id: "111" } })]);
		expect(rows[0]?.campaign_name).toBe("");
	});

	it("skips rows without a campaign id or with a bad date", () => {
		const { rows, skipped } = normalizeCampaignRows([
			row({ campaign: {} }),
			row({ segments: { date: "05/11/2026" } }),
			row(),
		]);

		expect(rows).toHaveLength(1);
		expect(skipped).toBe(2);
	});
});
