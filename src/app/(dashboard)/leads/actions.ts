"use server";

import {
	type ClickRefClaimMethod,
	claimClickRef,
	hasClickEvidence,
	mergeClickRefAttribution,
} from "@/lib/clickRefs";
import { sendLeadConversionEvent } from "@/lib/leadConversionEvent";
import { withLeadSource } from "@/lib/leadSource";
import { createClient } from "@/lib/supabase/server";

type AttachClickResult =
	| { ok: true }
	| { ok: false; reason: "lead" | "attached" | "claimed" | "save" | "error" };

/**
 * Claim a click and attach it to a lead on the server.
 *
 * Used by the new-lead form after the lead exists, and by the lead detail
 * page when the operator finds the `[Ref: G-…]` after creating the lead. The
 * lead must not already carry click evidence; a bare manual source does not
 * block attaching the click. The claim and the conversion live on the server
 * so the browser cannot mark a click claimed without the GA4 event, and so the
 * conversion uses the click's own client/session identity. A recent-list time
 * match attaches the attribution but is not measured enough to report a
 * conversion. The claim is released if the attribution write fails, so a retry
 * is still possible.
 */
export async function attachClickRefAction(
	token: string,
	leadId: string,
	method: ClickRefClaimMethod = "token",
): Promise<AttachClickResult> {
	try {
		const supabase = await createClient();
		const { data: lead, error: leadError } = await supabase
			.from("leads")
			.select("attribution")
			.eq("id", leadId)
			.maybeSingle();

		if (leadError || !lead) return { ok: false, reason: "lead" };
		if (hasClickEvidence(lead.attribution)) return { ok: false, reason: "attached" };

		const click = await claimClickRef(supabase, token, leadId);
		if (!click) return { ok: false, reason: "claimed" };

		const base =
			lead.attribution && typeof lead.attribution === "object" && !Array.isArray(lead.attribution)
				? (lead.attribution as Record<string, unknown>)
				: {};
		const keepManualSource = base.source_recorded_by === "manual";
		const merged = mergeClickRefAttribution(lead.attribution, click, method);
		const attribution = keepManualSource
			? merged
			: withLeadSource(merged, click.gclid ? "google_ads" : "", "click_ref");

		const { error: updateError } = await supabase
			.from("leads")
			.update({ attribution })
			.eq("id", leadId);

		if (updateError) {
			// Do not strand the click on a lead whose attribution write failed.
			await supabase
				.from("click_refs")
				.update({ consumed_by: null, consumed_at: null })
				.eq("token", token)
				.eq("consumed_by", leadId);
			return { ok: false, reason: "save" };
		}

		if (method !== "recent") {
			await sendLeadConversionEvent(click, { sourceSection: click.source_section, value: 0 });
		}
		return { ok: true };
	} catch (error) {
		console.error(
			"[lead-attach] failed:",
			error instanceof Error ? error.message : "unknown error",
		);
		return { ok: false, reason: "error" };
	}
}
