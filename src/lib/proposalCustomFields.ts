export interface ProposalCustomFields {
	/** Appended after the formatted price, e.g. "/ trip" → "Rp 5.000.000 / trip" */
	price_suffix?: string;
	/** Free-form extra paragraph */
	custom_conditions?: string;
	/** Newline-separated services list; when set, replaces the global proposal_included_services */
	override_services?: string;
	/**
	 * Append a bank-details attachment page to the PDF. Opt-in per proposal:
	 * most recipients don't need it, and it costs a whole extra page.
	 */
	include_bank_details?: boolean;
}

export function parseCustomFields(raw: unknown): ProposalCustomFields {
	// Coerce rather than trust the JSONB: a stray string would otherwise read as
	// truthy and silently add a page to every PDF. The flag is always present so
	// every caller sees the same normalised shape.
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { include_bank_details: false };
	const fields = raw as ProposalCustomFields;
	return { ...fields, include_bank_details: fields.include_bank_details === true };
}

/**
 * Whether this proposal prints the bank-details attachment page. The PDF and the
 * download button's page budget must agree, so the flag is read on both sides
 * through here (the PDF additionally requires the bank settings to be non-empty).
 */
export function wantsBankDetailsPage(fields: ProposalCustomFields): boolean {
	return fields.include_bank_details === true;
}
