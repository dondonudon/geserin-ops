import type { Json } from "@/lib/supabase/types";

/**
 * Where a lead came from, recorded by the operator.
 *
 * The website can only persist a lead when the visitor types a name and phone
 * number, so most WhatsApp conversions reach the CRM the way they always have:
 * typed in by hand after the chat. The site does append a source tag to every
 * WhatsApp message (`[Ref: GADS]`, `[Ref: ORGANIC]`, …) — this module lets the
 * operator transcribe that tag into a field, which is the cheapest way to make a
 * hand-entered lead attributable.
 *
 * Stored on `leads.attribution` (JSONB) under `source`, next to the UTM keys the
 * website writes, so there is no migration and both paths can coexist.
 */
export const LEAD_SOURCES = [
	"google_ads",
	"organic",
	"meta",
	"tiktok",
	"referral",
	"repeat",
	"walkin",
	"unknown",
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

const SOURCES = new Set<string>(LEAD_SOURCES);

export function isLeadSource(value: unknown): value is LeadSource {
	return typeof value === "string" && SOURCES.has(value);
}

/**
 * Merge a recorded source into an attribution blob, preserving whatever the
 * website already wrote (utm, gclid, page_url). An empty or unknown value leaves
 * the blob untouched — a half-filled form must not erase attribution.
 *
 * `recordedBy` keeps the provenances distinguishable in the stored blob: a value
 * the site measured, a click ref the visitor printed, or a label an operator
 * picked from the tag.
 */
export function withLeadSource(
	attribution: Json | null,
	source: string,
	recordedBy: "manual" | "click_ref" = "manual",
): Json | null {
	if (!isLeadSource(source)) return attribution ?? null;

	const base =
		attribution && typeof attribution === "object" && !Array.isArray(attribution)
			? (attribution as Record<string, Json>)
			: {};

	// `source_recorded_by` keeps the two provenances distinguishable: a value the
	// site measured, versus one an operator picked from the ref tag.
	return { ...base, source, source_recorded_by: recordedBy };
}

/** The recorded source, or null when the lead predates this field. */
export function leadSourceOf(attribution: Json | null): LeadSource | null {
	if (!attribution || typeof attribution !== "object" || Array.isArray(attribution)) return null;
	const value = (attribution as Record<string, unknown>).source;
	return isLeadSource(value) ? value : null;
}
