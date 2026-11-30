import { describe, expect, it } from "vitest";
import { type LostLeadInput, type LostProposalInput, summarizeLostDeals } from "@/lib/lostDeals";

const NO_REASON = "No reason given";

function lead(id: string, reason: string | null): LostLeadInput {
	return { id, closed_reason: reason };
}

function proposal(leadId: string | null, reason: string | null): LostProposalInput {
	return { lead_id: leadId, closed_reason: reason };
}

describe("summarizeLostDeals", () => {
	it("counts a lead closed at `new` — the customer-never-replied case with no proposal", () => {
		const result = summarizeLostDeals([lead("l1", "No response")], [], NO_REASON);

		expect(result.count).toBe(1);
		expect(result.reasons).toEqual({ "No response": 1 });
	});

	it("counts a lead closed alongside its lost proposal only once", () => {
		const result = summarizeLostDeals(
			[lead("l1", "Price too high")],
			[proposal("l1", "Price too high")],
			NO_REASON,
		);

		expect(result.count).toBe(1);
		expect(result.reasons).toEqual({ "Price too high": 1 });
	});

	it("counts a re-quote that also died once", () => {
		const result = summarizeLostDeals(
			[],
			[proposal("l1", "Went with competitor"), proposal("l1", "Price too high")],
			NO_REASON,
		);

		expect(result.count).toBe(1);
		expect(result.reasons).toEqual({ "Went with competitor": 1 });
	});

	it("falls back to the proposal reason for a legacy lead row with no reason", () => {
		const result = summarizeLostDeals(
			[lead("l1", null)],
			[proposal("l1", "Price too high")],
			NO_REASON,
		);

		expect(result.reasons).toEqual({ "Price too high": 1 });
	});

	it("prefers the lead's own reason over the proposal's", () => {
		const result = summarizeLostDeals(
			[lead("l1", "No response")],
			[proposal("l1", "Price too high")],
			NO_REASON,
		);

		expect(result.reasons).toEqual({ "No response": 1 });
	});

	it("labels a deal with no reason at all", () => {
		const result = summarizeLostDeals([lead("l1", "   ")], [], NO_REASON);

		expect(result.reasons).toEqual({ [NO_REASON]: 1 });
	});

	it("ignores a legacy proposal with no lead link", () => {
		const result = summarizeLostDeals([], [proposal(null, "Other")], NO_REASON);

		expect(result.count).toBe(0);
		expect(result.reasons).toEqual({});
	});

	it("separates distinct deals by reason", () => {
		const result = summarizeLostDeals(
			[lead("l1", "No response"), lead("l2", "No response")],
			[proposal("l3", "Price too high")],
			NO_REASON,
		);

		expect(result.count).toBe(3);
		expect(result.reasons).toEqual({ "No response": 2, "Price too high": 1 });
	});
});
