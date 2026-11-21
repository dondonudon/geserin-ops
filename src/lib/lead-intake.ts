import { normalizePhoneDigits } from "@/lib/customerDuplicates";
import { formatRupiah } from "@/lib/utils";

/**
 * Website lead intake — pure parsing/formatting helpers.
 *
 * geserin.com is a static landing page, so the only thing it can do is POST a
 * JSON blob to the dashboard. Everything in this module is side-effect free and
 * unit tested: the route handler owns I/O (Supabase, CORS, rate limiting), this
 * module owns "is this payload acceptable" and "what should the operator read".
 *
 * Trust model: the payload comes from a browser we do not control, so every
 * field is bounded, the phone number is normalised before it is used for
 * de-duplication, and nothing here ever produces HTML — the result only ends up
 * in the `leads.notes` text column.
 */

/** Value written to `leads.intake_source` for leads created by this endpoint. */
export const WEBSITE_INTAKE_SOURCE = "website";

const MAX_NAME = 120;
const MAX_TEXT = 300;
const MAX_EMAIL = 200;
const MAX_URL = 500;
const MAX_UTM_VALUE = 200;
const MAX_ESTIMATE = 1_000_000_000_000;

/** UTM keys the landing page persists; anything else in the payload is dropped. */
const UTM_KEYS = [
	"utm_source",
	"utm_medium",
	"utm_campaign",
	"utm_content",
	"utm_term",
	"gclid",
	"fbclid",
] as const;

export type UtmKey = (typeof UTM_KEYS)[number];

export type IntakeUtm = Partial<Record<UtmKey, string>>;

export interface IntakeLead {
	/** Display name exactly as the visitor typed it (trimmed, collapsed). */
	name: string;
	/** Normalised Indonesian phone form, e.g. `085647272844`. */
	phone: string;
	email: string | null;
	service: string | null;
	route: string | null;
	destination: string | null;
	/** `YYYY-MM-DD` or null. */
	moveDate: string | null;
	estimateMin: number | null;
	estimateMax: number | null;
	sourceSection: string | null;
	locale: string | null;
	pageUrl: string | null;
	utm: IntakeUtm;
	sessionId: string | null;
}

export type IntakeParseResult = { ok: true; value: IntakeLead } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Trim, collapse internal whitespace and cap length. Returns null when empty. */
function cleanText(value: unknown, max: number): string | null {
	if (typeof value !== "string") return null;
	const text = value.replace(/\s+/g, " ").trim();
	if (!text) return null;
	return text.slice(0, max);
}

function cleanNumber(value: unknown): number | null {
	if (typeof value === "number" && Number.isFinite(value)) {
		const rounded = Math.round(value);
		if (rounded < 0 || rounded > MAX_ESTIMATE) return null;
		return rounded;
	}
	return null;
}

/** `YYYY-MM-DD`, and a real calendar date (rejects 2026-02-31). */
function cleanDate(value: unknown): string | null {
	const text = cleanText(value, 10);
	if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
	const parsed = new Date(`${text}T00:00:00Z`);
	if (Number.isNaN(parsed.getTime())) return null;
	return parsed.toISOString().slice(0, 10) === text ? text : null;
}

function cleanUrl(value: unknown): string | null {
	const text = cleanText(value, MAX_URL);
	if (!text) return null;
	try {
		const url = new URL(text);
		return url.protocol === "https:" || url.protocol === "http:" ? text : null;
	} catch {
		return null;
	}
}

/**
 * Indonesian mobile numbers only: after normalisation a `08` prefix followed by
 * 7–12 digits. Landlines are intentionally rejected — a website lead without a
 * WhatsApp-reachable number is not actionable for this business.
 */
export function isValidLeadPhone(normalized: string): boolean {
	return /^08\d{7,12}$/.test(normalized);
}

/** Normalise a raw phone string to `08…` form, or null when unusable. */
export function normalizeLeadPhone(raw: unknown): string | null {
	if (typeof raw !== "string") return null;
	const normalized = normalizePhoneDigits(raw);
	return isValidLeadPhone(normalized) ? normalized : null;
}

function cleanUtm(value: unknown): IntakeUtm {
	if (!isRecord(value)) return {};
	const utm: IntakeUtm = {};
	for (const key of UTM_KEYS) {
		const entry = cleanText(value[key], MAX_UTM_VALUE);
		if (entry) utm[key] = entry;
	}
	return utm;
}

/**
 * Validate an untrusted intake payload.
 *
 * The honeypot (`website`) is checked here rather than in the route so a bot
 * fill is rejected with the same 200-looking failure path everywhere; callers
 * must treat `ok: false` as "silently drop".
 */
export function parseIntakePayload(body: unknown): IntakeParseResult {
	if (!isRecord(body)) return { ok: false, error: "Body must be a JSON object." };

	// Honeypot — a real visitor never fills a hidden "website" field.
	const honeypot = cleanText(body.website, MAX_TEXT);
	if (honeypot) return { ok: false, error: "Rejected." };

	const name = cleanText(body.name, MAX_NAME);
	if (!name || name.length < 2) return { ok: false, error: "Name is required." };

	const phone = normalizeLeadPhone(body.phone);
	if (!phone) return { ok: false, error: "A valid Indonesian mobile number is required." };

	const email = cleanText(body.email, MAX_EMAIL);
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
		return { ok: false, error: "Email is not valid." };
	}

	const estimateMin = cleanNumber(body.estimateMin);
	const estimateMax = cleanNumber(body.estimateMax);
	if (estimateMin !== null && estimateMax !== null && estimateMax < estimateMin) {
		return { ok: false, error: "Estimate range is inverted." };
	}

	return {
		ok: true,
		value: {
			name,
			phone,
			email,
			service: cleanText(body.service, MAX_TEXT),
			route: cleanText(body.route, MAX_TEXT),
			destination: cleanText(body.destination, MAX_TEXT),
			moveDate: cleanDate(body.moveDate),
			estimateMin,
			estimateMax,
			sourceSection: cleanText(body.sourceSection, MAX_TEXT),
			locale: cleanText(body.locale, 8),
			pageUrl: cleanUrl(body.pageUrl),
			utm: cleanUtm(body.utm),
			sessionId: cleanText(body.sessionId, 64),
		},
	};
}

/**
 * Mirror of the landing page's `[Ref: …]` tag, so the operator sees the same
 * attribution string in the lead as in the WhatsApp message.
 */
export function attributionRef(utm: IntakeUtm): string {
	const source = (utm.utm_source ?? "").toLowerCase();
	const campaign = utm.utm_campaign ? ` | ${utm.utm_campaign}` : "";

	if (utm.gclid || source.includes("google")) return `GADS${campaign}`;
	if (utm.fbclid || ["facebook", "instagram", "meta", "ig", "fb"].includes(source)) {
		return `META${campaign}`;
	}
	if (source) return `${source.toUpperCase()}${campaign}`;
	return "ORGANIC";
}

function formatEstimate(min: number | null, max: number | null): string | null {
	if (min === null && max === null) return null;
	if (min !== null && max !== null) {
		if (min === max) return formatRupiah(min);
		return `${formatRupiah(min)} – ${formatRupiah(max)}`;
	}
	return formatRupiah((min ?? max) as number);
}

/** `2026-11-25` → `25 Nov 2026` (deterministic, locale-independent). */
export function formatIntakeDate(date: string): string {
	const months = [
		"Jan",
		"Feb",
		"Mar",
		"Apr",
		"Mei",
		"Jun",
		"Jul",
		"Agu",
		"Sep",
		"Okt",
		"Nov",
		"Des",
	];
	const [year, month, day] = date.split("-");
	const index = Number(month) - 1;
	if (!months[index]) return date;
	return `${Number(day)} ${months[index]} ${year}`;
}

/**
 * Human-readable block written to `leads.notes`. Only fields the visitor
 * actually supplied appear; the operator can tell at a glance that this lead
 * arrived from the website and what they clicked.
 */
export function buildLeadNotes(lead: IntakeLead): string {
	const lines: string[] = ["Lead dari website geserin.com"];

	if (lead.service) lines.push(`Layanan: ${lead.service}`);
	if (lead.route) lines.push(`Rute: ${lead.route}`);
	if (lead.destination) lines.push(`Tujuan: ${lead.destination}`);
	if (lead.moveDate) lines.push(`Tanggal pindah: ${formatIntakeDate(lead.moveDate)}`);

	const estimate = formatEstimate(lead.estimateMin, lead.estimateMax);
	if (estimate) lines.push(`Estimasi: ${estimate}`);

	if (lead.email) lines.push(`Email: ${lead.email}`);
	if (lead.sourceSection) lines.push(`Tombol: ${lead.sourceSection}`);

	lines.push(`Ref: ${attributionRef(lead.utm)}`);
	if (lead.pageUrl) lines.push(`Halaman: ${lead.pageUrl}`);

	return lines.join("\n");
}

/** Raw acquisition blob stored on `leads.attribution` (JSONB, never rendered). */
export function buildAttribution(lead: IntakeLead): Record<string, string> {
	const blob: Record<string, string> = { ...lead.utm };
	if (lead.sessionId) blob.session_id = lead.sessionId;
	if (lead.sourceSection) blob.source_section = lead.sourceSection;
	if (lead.locale) blob.locale = lead.locale;
	if (lead.pageUrl) blob.page_url = lead.pageUrl;
	return blob;
}

/**
 * Origin allow-list for the intake endpoint. Production origins are configured
 * via `LEAD_INTAKE_ORIGINS` (comma-separated); localhost is accepted only
 * outside production so a `next dev` landing page can exercise the endpoint.
 */
export function allowedOrigins(configured: string | undefined, isProduction: boolean): string[] {
	const origins = (configured ?? "")
		.split(",")
		.map((value) => value.trim().replace(/\/+$/, "").toLowerCase())
		.filter(Boolean);

	if (origins.length === 0) {
		origins.push("https://geserin.com", "https://www.geserin.com");
	}

	if (!isProduction) {
		origins.push("http://localhost:3000", "http://127.0.0.1:3000");
	}

	return origins;
}

export function isAllowedOrigin(origin: string | null, allowed: string[]): boolean {
	if (!origin) return false;
	return allowed.includes(origin.trim().replace(/\/+$/, "").toLowerCase());
}
