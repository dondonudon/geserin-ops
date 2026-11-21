import { describe, expect, it } from "vitest";
import { pickActiveProperty, type SeoProperty } from "@/lib/search-console/queries";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function property(overrides: Partial<SeoProperty> = {}): SeoProperty {
	return {
		id: "p1",
		site_url: "sc-domain:indo-mover.com",
		display_name: "Indo Mover",
		...overrides,
	};
}

// ---------------------------------------------------------------------------
// pickActiveProperty
// ---------------------------------------------------------------------------
describe("pickActiveProperty", () => {
	it("returns the property pinned by GSC_SITE_URL", () => {
		const rows = [
			property({ id: "a", site_url: "sc-domain:indo-mover.com" }),
			property({ id: "b", site_url: "sc-domain:geserin.com", display_name: "Geserin" }),
		];
		expect(pickActiveProperty(rows, "sc-domain:geserin.com")?.id).toBe("b");
	});

	it("falls back to the oldest property when nothing is pinned", () => {
		const rows = [property({ id: "a" }), property({ id: "b", site_url: "sc-domain:geserin.com" })];
		expect(pickActiveProperty(rows, undefined)?.id).toBe("a");
	});

	it("falls back to the oldest property when the pin matches nothing", () => {
		const rows = [property({ id: "a" })];
		expect(pickActiveProperty(rows, "sc-domain:unknown.com")?.id).toBe("a");
	});

	it("ignores a blank or whitespace-only pin", () => {
		const rows = [property({ id: "a" })];
		expect(pickActiveProperty(rows, "   ")?.id).toBe("a");
	});

	it("returns null when there are no active properties", () => {
		expect(pickActiveProperty([], "sc-domain:geserin.com")).toBeNull();
	});
});
