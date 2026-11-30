/**
 * Loss rollup for /reports.
 *
 * A deal is lost ONCE. One lead can carry several lost proposals (a re-quote that
 * also died) and a lead closed at `new` carries no proposal row at all, so both the
 * funnel's `closed_lost` row and the "why" breakdown are keyed by lead, never by
 * proposal row. Keying by proposal double-counted re-quotes and, worse, could not
 * see the most common loss of all: the customer who never replied.
 *
 * Inputs are the two month-scoped reads:
 *   - leads closed this month      (`leads.closed_at` in range) — authoritative reason,
 *     set by the operator when closing the deal
 *   - proposals lost this month    (`proposals.closed_at` in range) — fallback reason
 *     for a legacy proposal-level loss whose lead row was never stamped
 */

export type LostLeadInput = { id: string; closed_reason: string | null };
export type LostProposalInput = { lead_id: string | null; closed_reason: string | null };

export type LostDealSummary = {
	/** Distinct leads lost this month — the funnel row. */
	count: number;
	/** Reason → number of deals, for the breakdown card. */
	reasons: Record<string, number>;
};

export function summarizeLostDeals(
	closedLeads: LostLeadInput[],
	lostProposals: LostProposalInput[],
	noReasonLabel: string,
): LostDealSummary {
	const leadIds = new Set<string>();
	const leadReason = new Map<string, string | null>();
	const proposalReason = new Map<string, string | null>();

	for (const lead of closedLeads) {
		leadIds.add(lead.id);
		leadReason.set(lead.id, lead.closed_reason);
	}
	for (const proposal of lostProposals) {
		// A legacy proposal with no lead link cannot be attributed to a deal.
		if (!proposal.lead_id) continue;
		leadIds.add(proposal.lead_id);
		// First proposal wins; the page reads newest-first, so this is the latest loss.
		if (!proposalReason.has(proposal.lead_id)) {
			proposalReason.set(proposal.lead_id, proposal.closed_reason);
		}
	}

	const reasons: Record<string, number> = {};
	for (const leadId of Array.from(leadIds)) {
		const raw = leadReason.get(leadId) ?? proposalReason.get(leadId) ?? null;
		const key = raw?.trim() || noReasonLabel;
		reasons[key] = (reasons[key] ?? 0) + 1;
	}

	return { count: leadIds.size, reasons };
}
