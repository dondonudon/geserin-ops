import { describe, expect, it } from "vitest";
import { isLeadSource, LEAD_SOURCES, leadSourceOf, withLeadSource } from "@/lib/leadSource";

describe("isLeadSource", () => {
	it("accepts every declared source", () => {
		for (const source of LEAD_SOURCES) {
			expect(isLeadSource(source)).toBe(true);
		}
	});

	it("rejects free text, empty values and non-strings", () => {
		expect(isLeadSource("GADS")).toBe(false);
		expect(isLeadSource("google ads")).toBe(false);
		expect(isLeadSource("")).toBe(false);
		expect(isLeadSource(null)).toBe(false);
		expect(isLeadSource(42)).toBe(false);
	});
});

describe("withLeadSource", () => {
	it("records the source and its provenance on an empty blob", () => {
		expect(withLeadSource(null, "google_ads")).toEqual({
			source: "google_ads",
			source_recorded_by: "manual",
		});
	});

	it("keeps the website's UTM and click ids intact", () => {
		const website = { utm_source: "google", gclid: "abc123", page_url: "https://geserin.com/" };

		expect(withLeadSource(website, "organic")).toEqual({
			...website,
			source: "organic",
			source_recorded_by: "manual",
		});
	});

	it("leaves the blob alone when the operator did not pick a source", () => {
		const website = { utm_source: "google" };

		expect(withLeadSource(website, "")).toEqual(website);
		expect(withLeadSource(null, "")).toBeNull();
	});

	it("ignores a value outside the enum instead of storing it", () => {
		expect(withLeadSource(null, "newsletter")).toBeNull();
		expect(withLeadSource({ gclid: "abc" }, "newsletter")).toEqual({ gclid: "abc" });
	});

	it("does not treat a JSON array or primitive as an attribution object", () => {
		expect(withLeadSource(["utm_source"], "meta")).toEqual({
			source: "meta",
			source_recorded_by: "manual",
		});
	});
});

describe("leadSourceOf", () => {
	it("reads a recorded source", () => {
		expect(leadSourceOf({ source: "meta", utm_source: "instagram" })).toBe("meta");
	});

	it("returns null for leads that predate the field", () => {
		expect(leadSourceOf(null)).toBeNull();
		expect(leadSourceOf({ utm_source: "google" })).toBeNull();
		expect(leadSourceOf({ source: "GADS" })).toBeNull();
		expect(leadSourceOf(["source"])).toBeNull();
	});
});
