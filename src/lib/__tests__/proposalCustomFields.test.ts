import { describe, expect, it } from "vitest";
import {
	type ProposalCustomFields,
	parseCustomFields,
	wantsBankDetailsPage,
} from "../proposalCustomFields";

describe("parseCustomFields", () => {
	it("returns an empty object for non-objects", () => {
		expect(parseCustomFields(null)).toEqual({ include_bank_details: false });
		expect(parseCustomFields(undefined)).toEqual({ include_bank_details: false });
		expect(parseCustomFields("nope")).toEqual({ include_bank_details: false });
		expect(parseCustomFields([1, 2])).toEqual({ include_bank_details: false });
	});

	it("keeps the text fields and coerces the flag to a real boolean", () => {
		const parsed = parseCustomFields({
			price_suffix: "/ trip",
			custom_conditions: "Catatan",
			override_services: "Packing",
			include_bank_details: true,
		});
		expect(parsed).toEqual({
			price_suffix: "/ trip",
			custom_conditions: "Catatan",
			override_services: "Packing",
			include_bank_details: true,
		});
	});

	it("treats a stray string flag as false", () => {
		// JSONB could carry "false", which is truthy in JS — it must not add a page.
		expect(parseCustomFields({ include_bank_details: "false" }).include_bank_details).toBe(false);
		expect(parseCustomFields({ include_bank_details: "true" }).include_bank_details).toBe(false);
	});
});

describe("wantsBankDetailsPage", () => {
	it("only opts in on an explicit true", () => {
		expect(wantsBankDetailsPage({})).toBe(false);
		expect(wantsBankDetailsPage({ include_bank_details: false })).toBe(false);
		expect(wantsBankDetailsPage({ include_bank_details: true })).toBe(true);
		// Guards against a hand-edited JSONB row bypassing parseCustomFields.
		const sneaky = { include_bank_details: "yes" } as unknown as ProposalCustomFields;
		expect(wantsBankDetailsPage(sneaky)).toBe(false);
	});
});
