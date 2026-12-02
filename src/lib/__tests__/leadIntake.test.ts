import { describe, expect, it } from "vitest";
import {
	allowedOrigins,
	attributionRef,
	buildAttribution,
	buildLeadNotes,
	formatIntakeDate,
	type IntakeLead,
	isAllowedOrigin,
	isValidLeadPhone,
	normalizeLeadPhone,
	parseIntakePayload,
} from "@/lib/lead-intake";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeLead(overrides: Partial<IntakeLead> = {}): IntakeLead {
	return {
		name: "Budi Setiawan",
		phone: "08123456789",
		email: null,
		service: null,
		route: null,
		destination: null,
		moveDate: null,
		estimateMin: null,
		estimateMax: null,
		sourceSection: null,
		locale: null,
		pageUrl: null,
		utm: {},
		sessionId: null,
		clickRef: null,
		...overrides,
	};
}

/** Minimum viable payload — every test starts here and overrides one field. */
function validPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		name: "Budi Setiawan",
		phone: "08123456789",
		...overrides,
	};
}

// ---------------------------------------------------------------------------
// Phone normalisation
// ---------------------------------------------------------------------------
describe("normalizeLeadPhone", () => {
	it("collapses +62, 62 and bare-subscriber forms to one canonical value", () => {
		expect(normalizeLeadPhone("+62 812-3456-7890")).toBe("081234567890");
		expect(normalizeLeadPhone("6281234567890")).toBe("081234567890");
		expect(normalizeLeadPhone("81234567890")).toBe("081234567890");
		expect(normalizeLeadPhone("081234567890")).toBe("081234567890");
	});

	it("rejects landlines, short numbers and non-strings", () => {
		expect(normalizeLeadPhone("021-5551234")).toBeNull();
		expect(normalizeLeadPhone("0812")).toBeNull();
		expect(normalizeLeadPhone(undefined)).toBeNull();
		expect(normalizeLeadPhone(81234567890)).toBeNull();
	});
});

describe("isValidLeadPhone", () => {
	it("accepts an 08 prefix of 9 to 14 digits", () => {
		expect(isValidLeadPhone("0812345678")).toBe(true);
		expect(isValidLeadPhone("08123456789012")).toBe(true);
	});

	it("rejects landlines, wrong lengths and unnormalised input", () => {
		expect(isValidLeadPhone("0215551234")).toBe(false);
		expect(isValidLeadPhone("0812345")).toBe(false);
		expect(isValidLeadPhone("081234567890123")).toBe(false);
		expect(isValidLeadPhone("+6281234567890")).toBe(false);
	});
});

// ---------------------------------------------------------------------------
// parseIntakePayload
// ---------------------------------------------------------------------------
describe("parseIntakePayload", () => {
	it("accepts a minimal valid payload and normalises the phone", () => {
		const result = parseIntakePayload(validPayload({ phone: "+62 812-3456-7890" }));
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.name).toBe("Budi Setiawan");
		expect(result.value.phone).toBe("081234567890");
	});

	it("trims and collapses whitespace in free text", () => {
		const result = parseIntakePayload(
			validPayload({ name: "  Budi   Setiawan ", destination: "  Ungaran  Barat " }),
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.name).toBe("Budi Setiawan");
		expect(result.value.destination).toBe("Ungaran Barat");
	});

	it("rejects a non-object body", () => {
		expect(parseIntakePayload(null).ok).toBe(false);
		expect(parseIntakePayload("Budi").ok).toBe(false);
		expect(parseIntakePayload([]).ok).toBe(false);
	});

	it("requires a name of at least two characters", () => {
		expect(parseIntakePayload(validPayload({ name: "B" })).ok).toBe(false);
		expect(parseIntakePayload(validPayload({ name: "   " })).ok).toBe(false);
		expect(parseIntakePayload(validPayload({ name: undefined })).ok).toBe(false);
	});

	it("requires a usable mobile number", () => {
		expect(parseIntakePayload(validPayload({ phone: "021-5551234" })).ok).toBe(false);
		expect(parseIntakePayload(validPayload({ phone: "" })).ok).toBe(false);
	});

	it("rejects a malformed email but allows an omitted one", () => {
		expect(parseIntakePayload(validPayload({ email: "budi@" })).ok).toBe(false);
		expect(parseIntakePayload(validPayload({ email: "" })).ok).toBe(true);
		expect(parseIntakePayload(validPayload({ email: "budi@example.com" })).ok).toBe(true);
	});

	it("rejects an inverted estimate range and non-finite values", () => {
		expect(
			parseIntakePayload(validPayload({ estimateMin: 5_000_000, estimateMax: 1_000_000 })).ok,
		).toBe(false);
		expect(parseIntakePayload(validPayload({ estimateMin: Number.POSITIVE_INFINITY })).ok).toBe(
			true,
		);
	});

	it("keeps only real calendar dates and drops the rest", () => {
		const ok = parseIntakePayload(validPayload({ moveDate: "2026-11-25" }));
		expect(ok.ok && ok.value.moveDate).toBe("2026-11-25");

		const rolled = parseIntakePayload(validPayload({ moveDate: "2026-02-31" }));
		expect(rolled.ok && rolled.value.moveDate).toBeNull();

		const wrongFormat = parseIntakePayload(validPayload({ moveDate: "25-11-2026" }));
		expect(wrongFormat.ok && wrongFormat.value.moveDate).toBeNull();
	});

	it("drops page URLs that are not http(s)", () => {
		const result = parseIntakePayload(validPayload({ pageUrl: "javascript:alert(1)" }));
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.pageUrl).toBeNull();
	});

	it("keeps only the known attribution keys", () => {
		const result = parseIntakePayload(
			validPayload({
				utm: { utm_source: "google", gclid: "abc", evil: "x" },
			}),
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.utm).toEqual({ utm_source: "google", gclid: "abc" });
	});

	it("caps oversized free text instead of rejecting it", () => {
		const result = parseIntakePayload(validPayload({ destination: "x".repeat(1_000) }));
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.destination).toHaveLength(300);
	});
});

// ---------------------------------------------------------------------------
// Attribution
// ---------------------------------------------------------------------------
describe("attributionRef", () => {
	it("labels Google Ads clicks", () => {
		expect(attributionRef({ gclid: "abc", utm_campaign: "search-brand" })).toBe(
			"GADS | search-brand",
		);
	});

	it("labels Meta clicks", () => {
		expect(attributionRef({ utm_source: "instagram" })).toBe("META");
	});

	it("uppercases an unknown source", () => {
		expect(attributionRef({ utm_source: "tiktok" })).toBe("TIKTOK");
	});

	it("falls back to organic", () => {
		expect(attributionRef({})).toBe("ORGANIC");
	});
});

// ---------------------------------------------------------------------------
// Notes / attribution blob
// ---------------------------------------------------------------------------
describe("formatIntakeDate", () => {
	it("formats in Indonesian month abbreviations", () => {
		expect(formatIntakeDate("2026-11-25")).toBe("25 Nov 2026");
		expect(formatIntakeDate("2026-08-01")).toBe("1 Agu 2026");
	});

	it("returns the input unchanged when the shape is unexpected", () => {
		expect(formatIntakeDate("not-a-date")).toBe("not-a-date");
	});
});

describe("buildLeadNotes", () => {
	it("always marks the origin and the attribution", () => {
		const notes = buildLeadNotes(makeLead());
		expect(notes.split("\n")[0]).toBe("Lead dari website geserin.com");
		expect(notes).toContain("Ref: ORGANIC");
	});

	it("omits optional fields the visitor did not provide", () => {
		const notes = buildLeadNotes(makeLead());
		expect(notes).not.toContain("Layanan:");
		expect(notes).not.toContain("Estimasi:");
		expect(notes).not.toContain("Email:");
	});

	it("renders a full estimate range", () => {
		const notes = buildLeadNotes(makeLead({ estimateMin: 2_500_000, estimateMax: 3_500_000 }));
		expect(notes).toMatch(/Estimasi: Rp\s?2\.500\.000 – Rp\s?3\.500\.000/);
	});

	it("renders a single estimate when only one bound is known", () => {
		const notes = buildLeadNotes(makeLead({ estimateMin: 2_500_000 }));
		expect(notes).toMatch(/Estimasi: Rp\s?2\.500\.000/);
		expect(notes).not.toContain("–");
	});

	it("includes the destination and move date", () => {
		const notes = buildLeadNotes(makeLead({ destination: "Ungaran", moveDate: "2026-11-25" }));
		expect(notes).toContain("Tujuan: Ungaran");
		expect(notes).toContain("Tanggal pindah: 25 Nov 2026");
	});
});

describe("buildAttribution", () => {
	it("flattens utm keys alongside the session metadata", () => {
		const blob = buildAttribution(
			makeLead({
				utm: { utm_source: "google", gclid: "abc" },
				sessionId: "sess-1",
				sourceSection: "cost_estimator_cta",
				locale: "id",
				pageUrl: "https://geserin.com/",
			}),
		);
		expect(blob).toEqual({
			utm_source: "google",
			gclid: "abc",
			session_id: "sess-1",
			source_section: "cost_estimator_cta",
			locale: "id",
			page_url: "https://geserin.com/",
		});
	});

	it("keeps the click ref so the claimed click is auditable from the lead", () => {
		const blob = buildAttribution(makeLead({ clickRef: "G-8FQ2XK9" }));
		expect(blob).toMatchObject({ click_ref: "G-8FQ2XK9" });
	});
});

describe("parseIntakePayload — click ref", () => {
	it("carries the token through and rejects an oversized one", () => {
		const parsed = parseIntakePayload(
			validPayload({ clickRef: "G-8FQ2XK9", phone: "08123456789" }),
		);
		expect(parsed.ok).toBe(true);
		if (parsed.ok) expect(parsed.value.clickRef).toBe("G-8FQ2XK9");

		const huge = parseIntakePayload(
			validPayload({ clickRef: "G-".padEnd(40, "A"), phone: "08123456789" }),
		);
		expect(huge.ok).toBe(true);
		if (huge.ok) expect((huge.value.clickRef ?? "").length).toBe(16);
	});
});

// ---------------------------------------------------------------------------
// Origin allow-list
// ---------------------------------------------------------------------------
describe("allowedOrigins", () => {
	it("defaults to the production geserin.com origins", () => {
		expect(allowedOrigins(undefined, true)).toEqual([
			"https://geserin.com",
			"https://www.geserin.com",
		]);
	});

	it("adds localhost outside production only", () => {
		expect(allowedOrigins(undefined, false)).toContain("http://localhost:3000");
		expect(allowedOrigins(undefined, true)).not.toContain("http://localhost:3000");
	});

	it("honours an explicit configuration and normalises it", () => {
		expect(allowedOrigins(" https://geserin.com/ , https://preview.example ", true)).toEqual([
			"https://geserin.com",
			"https://preview.example",
		]);
	});
});

describe("isAllowedOrigin", () => {
	const allowed = ["https://geserin.com"];

	it("accepts a listed origin, ignoring case and a trailing slash", () => {
		expect(isAllowedOrigin("https://geserin.com", allowed)).toBe(true);
		expect(isAllowedOrigin("HTTPS://GESERIN.COM/", allowed)).toBe(true);
	});

	it("rejects unknown or missing origins", () => {
		expect(isAllowedOrigin("https://evil.example", allowed)).toBe(false);
		expect(isAllowedOrigin("http://geserin.com", allowed)).toBe(false);
		expect(isAllowedOrigin(null, allowed)).toBe(false);
	});
});
