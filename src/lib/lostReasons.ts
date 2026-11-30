/**
 * Loss reasons shared by the proposal panel (a proposal-level loss) and the lead
 * panel (a deal-level loss, e.g. the customer never replied while the lead was
 * still `new`).
 *
 * `value` is stored VERBATIM in `closed_reason` on `proposals` and `leads` — it is
 * data, not copy. Translate only the labels: `modals.markLost.reasons.<labelKey>`.
 * Adding a reason here adds it to both modals, and the reports roll up by the
 * stored string, so history keeps reading the same way.
 */
export const LOST_REASONS = [
	{ value: "Price too high", labelKey: "priceTooHigh" },
	{ value: "Went with competitor", labelKey: "wentWithCompetitor" },
	{ value: "No response", labelKey: "noResponse" },
	{ value: "Other", labelKey: "other" },
] as const;

/** The reason preselected when closing a lead directly — an unreachable customer. */
export const DEFAULT_LOST_REASON = "No response";
