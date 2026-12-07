import { describe, expect, it } from "vitest";
import {
	type ClickRefRow,
	clickRefAttribution,
	formatClickRef,
	hasClickEvidence,
	isClickRef,
	mergeClickRefAttribution,
	parseClickRef,
	parseClickTouch,
} from "@/lib/clickRefs";

function row(overrides: Partial<ClickRefRow> = {}): ClickRefRow {
	return {
		token: "G-8FQ2XK",
		gclid: null,
		gbraid: null,
		wbraid: null,
		gad_campaign_id: null,
		gad_source: null,
		utm_source: null,
		utm_medium: null,
		utm_campaign: null,
		utm_content: null,
		utm_term: null,
		landing_page: null,
		session_id: null,
		client_id: null,
		source_section: null,
		phone: null,
		consumed_by: null,
		consumed_at: null,
		created_at: "2026-12-01T02:00:00.000Z",
		updated_at: "2026-12-01T02:00:00.000Z",
		...overrides,
	};
}

describe("parseClickRef", () => {
	it("finds the code inside a whole chat line", () => {
		expect(parseClickRef("Halo Geserin, pindah rumah [Ref: G-8FQ2XK]")).toBe("G-8FQ2XK");
	});

	it("accepts lowercase and a missing dash", () => {
		expect(parseClickRef("ref g-8fq2xk")).toBe("G-8FQ2XK");
		expect(parseClickRef("G8FQ2XK")).toBe("G-8FQ2XK");
	});

	it("still resolves a truncated code, because customers edit the text", () => {
		expect(parseClickRef("[Ref: G-8FQ2]")).toBe("G-8FQ2");
	});

	it("ignores text without a code", () => {
		expect(parseClickRef("Halo, mau pindah rumah")).toBeNull();
		expect(parseClickRef("G-")).toBeNull();
		expect(parseClickRef("")).toBeNull();
	});

	it("does not treat an ordinary word as a token", () => {
		expect(parseClickRef("Gratis")).toBeNull();
		expect(parseClickRef("geserin")).toBeNull();
	});
});

describe("formatClickRef / isClickRef", () => {
	it("canonicalises the body", () => {
		expect(formatClickRef("8fq2xk9")).toBe("G-8FQ2XK9");
	});

	it("accepts well-formed tokens only", () => {
		expect(isClickRef("G-8FQ2XK9")).toBe(true);
		expect(isClickRef("8FQ2XK9")).toBe(true);
		// `I`, `L`, `O` and `U` are not in the alphabet; a code containing one is a typo.
		expect(isClickRef("G-8FQ2XI")).toBe(false);
		expect(isClickRef("G-8FQ2")).toBe(false);
	});
});

describe("clickRefAttribution", () => {
	it("renames landing_page to page_url and drops empty fields", () => {
		const blob = clickRefAttribution(
			row({
				gclid: "Cj0K",
				gad_campaign_id: "24555040720",
				session_id: "abc",
				landing_page: "https://geserin.com/jasa-pindah-rumah-semarang",
				utm_source: null,
			}),
		);

		expect(blob).toEqual({
			gclid: "Cj0K",
			gad_campaign_id: "24555040720",
			session_id: "abc",
			page_url: "https://geserin.com/jasa-pindah-rumah-semarang",
		});
	});

	it("never invents a gclid", () => {
		expect(clickRefAttribution(row({ gad_campaign_id: "24555040720" }))).not.toHaveProperty(
			"gclid",
		);
	});
});

describe("hasClickEvidence", () => {
	it("does not treat a manual source as click evidence", () => {
		expect(hasClickEvidence({ source: "referral", source_recorded_by: "manual" })).toBe(false);
	});

	it("detects a stored click identity", () => {
		expect(hasClickEvidence({ gclid: "Cj0K" })).toBe(true);
		expect(hasClickEvidence({ page_url: "https://geserin.com/jasa-pindah-rumah" })).toBe(true);
		expect(hasClickEvidence({ match: "time" })).toBe(true);
	});
});

describe("mergeClickRefAttribution", () => {
	it("keeps a value the operator already recorded", () => {
		const merged = mergeClickRefAttribution(
			{ source: "referral", source_recorded_by: "manual" },
			row({ gclid: "Cj0K" }),
		);

		expect(merged).toMatchObject({ gclid: "Cj0K", source: "referral" });
	});

	it("marks a recent-list pick as a time match", () => {
		const merged = mergeClickRefAttribution(null, row({ gclid: "Cj0K" }), "recent");

		expect(merged).toMatchObject({ gclid: "Cj0K", match: "time" });
	});
});

describe("parseClickTouch", () => {
	it("rejects a body without a token", () => {
		expect(parseClickTouch({ gclid: "abc" }).ok).toBe(false);
		expect(parseClickTouch(null).ok).toBe(false);
	});

	it("rejects a touch with no paid signal", () => {
		expect(parseClickTouch({ token: "G-8FQ2XK" }).ok).toBe(false);
	});

	it("accepts a gclid and normalises what it stores", () => {
		const parsed = parseClickTouch({
			token: "g-8fq2xk",
			gclid: " Cj0KCQ  ",
			gadCampaignId: "24555040720",
			landingPage: "https://geserin.com/jasa-pindah-rumah-semarang?gclid=1#simulasi",
			phone: "+62 812-3456-7890",
			sourceSection: "cost_estimator_cta",
		});

		expect(parsed).toEqual({
			ok: true,
			value: expect.objectContaining({
				token: "G-8FQ2XK",
				gclid: "Cj0KCQ",
				gadCampaignId: "24555040720",
				phone: "081234567890",
				sourceSection: "cost_estimator_cta",
				landingPage: "https://geserin.com/jasa-pindah-rumah-semarang?gclid=1#simulasi",
			}),
		});
	});

	it("refuses a landing page that is not http(s)", () => {
		const parsed = parseClickTouch({
			token: "G-8FQ2XK",
			gclid: "abc",
			landingPage: "javascript:alert(1)",
		});
		expect(parsed.ok).toBe(true);
		if (parsed.ok) expect(parsed.value.landingPage).toBeNull();
	});
});
