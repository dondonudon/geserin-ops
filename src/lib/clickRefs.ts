import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeLeadPhone } from "@/lib/lead-intake";
import type { Database, Json } from "@/lib/supabase/types";

/**
 * Click refs — the short token that survives the WhatsApp hand-off.
 *
 * The landing page captures the click (gclid, campaign id, landing page, GA4
 * session) and then hands the visitor to WhatsApp, where we lose sight of them.
 * This module is the other half: it stores that click under a 7-character token,
 * the site prints the token in the message, and an operator (or the site's own
 * intake, via `session_id`) links the token back to a lead.
 *
 * The token is a join key, never a claim. A row without a `gclid` proves only
 * "this visitor arrived from a tagged campaign", so `clickRefAttribution()`
 * copies whatever identity the row actually holds and nothing invented.
 *
 * Lives in `lib` rather than the route because three call sites use it: the
 * public touch endpoint, the lead intake route (auto-consume on session match),
 * and the manual lead form.
 */

/**
 * Crockford-style alphabet: no `0`, `1`, `I`, `L`, `O`, `U`, so a token read off
 * a phone screen cannot be mistyped as a different valid token.
 *
 * 30^7 ≈ 22 billion combinations. Six characters would already be enough for the
 * volume, but a collision here would silently overwrite another visitor's click
 * (the write is an upsert), so the extra character is insurance, not decoration.
 */
export const CLICK_REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CLICK_REF_LENGTH = 7;
export const CLICK_REF_PREFIX = "G";

/**
 * `G-` + 4–8 characters, or a dashless `G` + 6–8.
 *
 * The dashless form needs six characters: without that floor, ordinary words match
 * (`geserin` → `G-ESER`) and every chat line would resolve to nonsense.
 */
const CLICK_REF_PATTERN = /G-[\s]?([0-9A-HJKMNP-TV-Z]{4,8})\b|G([0-9A-HJKMNP-TV-Z]{6,8})\b/i;

/** Canonical form, e.g. `G-8FQ2XK`. */
export function formatClickRef(body: string): string {
	return `${CLICK_REF_PREFIX}-${body.toUpperCase()}`;
}

/**
 * Extract a token from arbitrary text.
 *
 * The operator pastes whole chat lines as often as they paste the code, and a
 * customer who edits the message may leave only part of it, so this searches
 * instead of parsing. Length 4–8 keeps a truncated code resolvable while still
 * refusing to match ordinary words; anything that does not exist in the table
 * simply misses.
 */
export function parseClickRef(text: string): string | null {
	const match = CLICK_REF_PATTERN.exec(text);
	if (!match) return null;
	return formatClickRef(match[1] ?? match[2] ?? "");
}

/** True when the value is a well-formed token (no lookup). */
export function isClickRef(value: string): boolean {
	const body = value.replace(/^G[-\s]?/i, "");
	return body.length === CLICK_REF_LENGTH && /^[0-9A-HJKMNP-TV-Z]+$/i.test(body);
}

export type ClickRefRow = Database["public"]["Tables"]["click_refs"]["Row"];

/** How the operator connected this click to the lead. */
export type ClickRefClaimMethod = "token" | "phone" | "recent";

/** Attribution keys that prove a lead already carries a measured click. */
const CLICK_EVIDENCE_KEYS = [
	"gclid",
	"gbraid",
	"wbraid",
	"gad_campaign_id",
	"gad_source",
	"page_url",
	"session_id",
	"match",
	"utm_source",
	"utm_medium",
	"utm_campaign",
	"utm_content",
	"utm_term",
] as const;

/**
 * True when the lead already has click-level evidence. A bare operator source
 * (`source` + `source_recorded_by`) is a judgement, not a measured click, so it
 * does not block attaching the click that produced the lead.
 */
export function hasClickEvidence(attribution: Json | null): boolean {
	if (!attribution || typeof attribution !== "object" || Array.isArray(attribution)) return false;
	const blob = attribution as Record<string, unknown>;
	return CLICK_EVIDENCE_KEYS.some((key) => {
		const value = blob[key];
		return typeof value === "string" && value.length > 0;
	});
}

/**
 * The attribution blob a claimed click contributes to `leads.attribution`.
 *
 * Keys deliberately match what the site writes for a lead it created itself
 * (`gclid`, `page_url`, `session_id`, `utm_*`), so the dashboard's attribution
 * readers do not need to know which path produced the row.
 */
export function clickRefAttribution(row: ClickRefRow): Record<string, string> {
	const blob: Record<string, string> = {};
	const keys = [
		"gclid",
		"gbraid",
		"wbraid",
		"gad_campaign_id",
		"gad_source",
		"utm_source",
		"utm_medium",
		"utm_campaign",
		"utm_content",
		"utm_term",
		"session_id",
		"landing_page",
	] as const;

	for (const key of keys) {
		const value = row[key];
		if (!value) continue;
		blob[key === "landing_page" ? "page_url" : key] = value;
	}

	return blob;
}

/** Resolve a pasted token. `null` means "no such click" (or it was pruned). */
export async function resolveClickRef(
	supabase: SupabaseClient<Database>,
	token: string,
): Promise<ClickRefRow | null> {
	const { data, error } = await supabase
		.from("click_refs")
		.select("*")
		.eq("token", token)
		.maybeSingle();

	if (error) throw error;
	return data ?? null;
}

/**
 * Clicks from the last `days` days that carry this phone number.
 *
 * This is the recovery path for a customer who deleted the tag: the
 * estimator captured the number on the same click, so the row can still be
 * found without anything surviving in the message. Unclaimed clicks first —
 * a claimed one is already attached to another lead.
 */
export async function searchClickRefsByPhone(
	supabase: SupabaseClient<Database>,
	phone: string,
	options: { days?: number; limit?: number } = {},
): Promise<ClickRefRow[]> {
	const normalized = normalizeLeadPhone(phone);
	if (!normalized) return [];

	const days = options.days ?? 14;
	const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

	const { data, error } = await supabase
		.from("click_refs")
		.select("*")
		.eq("phone", normalized)
		.gte("created_at", since)
		.order("created_at", { ascending: false })
		.limit(options.limit ?? 5);

	if (error) throw error;
	return data ?? [];
}

/**
 * Recent unclaimed paid clicks.
 *
 * The fallback when the customer removed the `[Ref: G-…]` tag and the click
 * predates a phone number: the operator can match the chat time and landing
 * page instead of guessing whether the lead came from an ad.
 */
export async function recentUnconsumedClickRefs(
	supabase: SupabaseClient<Database>,
	options: { days?: number; limit?: number } = {},
): Promise<ClickRefRow[]> {
	const days = options.days ?? 7;
	const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

	const { data, error } = await supabase
		.from("click_refs")
		.select("*")
		.is("consumed_by", null)
		.gte("created_at", since)
		.order("created_at", { ascending: false })
		.limit(options.limit ?? 10);

	if (error) throw error;
	return data ?? [];
}

/**
 * Claim a click for a lead and return the row that was actually claimed.
 *
 * Conditional on `consumed_by is null` so two simultaneous saves cannot both
 * claim the same click; the loser gets `null`. Returning the row lets the
 * caller fire the conversion with the click's own GA client/session identity.
 */
export async function claimClickRef(
	supabase: SupabaseClient<Database>,
	token: string,
	leadId: string,
): Promise<ClickRefRow | null> {
	const { data, error } = await supabase
		.from("click_refs")
		.update({ consumed_by: leadId, consumed_at: new Date().toISOString() })
		.eq("token", token)
		.is("consumed_by", null)
		.select("*")
		.maybeSingle();

	if (error) throw error;
	return data ?? null;
}

/** Attribution for a lead saved without any click ref. */
export function mergeClickRefAttribution(
	attribution: Json | null,
	row: ClickRefRow,
	method: ClickRefClaimMethod = "token",
): Json {
	const base =
		attribution && typeof attribution === "object" && !Array.isArray(attribution)
			? (attribution as Record<string, Json>)
			: {};

	// The row is evidence; it never overwrites a value the operator already set
	// (a human who says "this was a referral" outranks a tag on the page).
	const evidence: Record<string, string> = clickRefAttribution(row);
	// A recent-list pick is a time guess, not a pasted token or a phone match.
	// Keep it distinguishable in the blob; the claim action also skips the
	// conversion for this method.
	if (method === "recent") evidence.match = "time";

	return { ...evidence, ...base };
}

/* ------------------------------------------------------------------------- */
/* Touch payload                                                              */
/* ------------------------------------------------------------------------- */

export interface ClickTouch {
	token: string;
	gclid: string | null;
	gbraid: string | null;
	wbraid: string | null;
	gadCampaignId: string | null;
	gadSource: string | null;
	utmSource: string | null;
	utmMedium: string | null;
	utmCampaign: string | null;
	utmContent: string | null;
	utmTerm: string | null;
	landingPage: string | null;
	sessionId: string | null;
	clientId: string | null;
	phone: string | null;
	sourceSection: string | null;
}

export type ClickTouchParse = { ok: true; value: ClickTouch } | { ok: false; error: string };

function record(value: unknown): Record<string, unknown> | null {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
}

function text(value: unknown, max: number): string | null {
	if (typeof value !== "string") return null;
	const trimmed = value.replace(/\s+/g, " ").trim();
	return trimmed ? trimmed.slice(0, max) : null;
}

function httpUrl(value: unknown): string | null {
	const raw = text(value, 512);
	if (!raw) return null;
	try {
		const url = new URL(raw);
		return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
	} catch {
		return null;
	}
}

/**
 * Validate the public touch body.
 *
 * Bounded like `parseIntakePayload`, and stricter in one way: a touch must carry
 * at least one paid signal. Without that rule the table fills with every visit,
 * and "clicks that produced no lead" stops meaning anything.
 */
export function parseClickTouch(body: unknown): ClickTouchParse {
	const input = record(body);
	if (!input) return { ok: false, error: "Body must be a JSON object." };

	const token = typeof input.token === "string" ? parseClickRef(input.token) : null;
	if (!token) return { ok: false, error: "A click ref token is required." };

	const value: ClickTouch = {
		token,
		gclid: text(input.gclid, 512),
		gbraid: text(input.gbraid, 512),
		wbraid: text(input.wbraid, 512),
		gadCampaignId: text(input.gadCampaignId, 32),
		gadSource: text(input.gadSource, 32),
		utmSource: text(input.utmSource, 128),
		utmMedium: text(input.utmMedium, 128),
		utmCampaign: text(input.utmCampaign, 128),
		utmContent: text(input.utmContent, 128),
		utmTerm: text(input.utmTerm, 128),
		landingPage: httpUrl(input.landingPage),
		sessionId: text(input.sessionId, 64),
		clientId: text(input.clientId, 64),
		phone: input.phone ? normalizeLeadPhone(String(input.phone)) : null,
		sourceSection: text(input.sourceSection, 64),
	};

	const hasPaidSignal = Boolean(
		value.gclid || value.gbraid || value.wbraid || value.gadCampaignId || value.utmSource,
	);
	if (!hasPaidSignal) return { ok: false, error: "No paid-click signal in the payload." };

	return { ok: true, value };
}
