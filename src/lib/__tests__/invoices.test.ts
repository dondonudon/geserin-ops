import { describe, expect, it } from "vitest";
import {
	billableLeaves,
	deriveInvoiceStatus,
	deriveJobRevenue,
	payableLeaves,
	rollupMasterPaid,
	splitSumStatus,
} from "@/lib/invoices";

// ---------------------------------------------------------------------------
// deriveJobRevenue
// ---------------------------------------------------------------------------
describe("deriveJobRevenue", () => {
	it("returns base when there are no adjustments", () => {
		expect(deriveJobRevenue(5_000_000, [])).toBe(5_000_000);
	});

	it("adds positive adjustments (overtime)", () => {
		expect(deriveJobRevenue(5_000_000, [{ amount: 1_000_000 }])).toBe(6_000_000);
	});

	it("applies negative adjustments (discount)", () => {
		expect(deriveJobRevenue(5_000_000, [{ amount: 1_000_000 }, { amount: -500_000 }])).toBe(
			5_500_000,
		);
	});
});

// ---------------------------------------------------------------------------
// splitSumStatus
// ---------------------------------------------------------------------------
describe("splitSumStatus", () => {
	it("ok when children sum equals the master", () => {
		expect(splitSumStatus([1_800_000, 4_200_000], 6_000_000)).toBe("ok");
	});

	it("under when children sum is below the master", () => {
		expect(splitSumStatus([1_800_000], 6_000_000)).toBe("under");
	});

	it("over when children sum exceeds the master", () => {
		expect(splitSumStatus([4_000_000, 4_000_000], 6_000_000)).toBe("over");
	});

	it("under (not ok) when there are no children yet", () => {
		expect(splitSumStatus([], 6_000_000)).toBe("under");
	});
});

// ---------------------------------------------------------------------------
// deriveInvoiceStatus
// ---------------------------------------------------------------------------
describe("deriveInvoiceStatus", () => {
	it("sent when nothing is paid", () => {
		expect(deriveInvoiceStatus(0, 1_000_000)).toBe("sent");
	});

	it("partially_paid when some is paid", () => {
		expect(deriveInvoiceStatus(400_000, 1_000_000)).toBe("partially_paid");
	});

	it("paid when paid meets or exceeds total", () => {
		expect(deriveInvoiceStatus(1_000_000, 1_000_000)).toBe("paid");
		expect(deriveInvoiceStatus(1_200_000, 1_000_000)).toBe("paid");
	});

	it("cancelled sticks regardless of amounts", () => {
		expect(deriveInvoiceStatus(1_000_000, 1_000_000, true)).toBe("cancelled");
	});
});

// ---------------------------------------------------------------------------
// rollupMasterPaid
// ---------------------------------------------------------------------------
describe("rollupMasterPaid", () => {
	it("sums children paid amounts", () => {
		expect(rollupMasterPaid([1_800_000, 2_000_000], 0)).toBe(3_800_000);
	});

	it("includes a stray direct payment on the master", () => {
		expect(rollupMasterPaid([1_800_000], 500_000)).toBe(2_300_000);
	});

	it("is zero with no children and no direct payments", () => {
		expect(rollupMasterPaid([], 0)).toBe(0);
	});
});

// ---------------------------------------------------------------------------
// billableLeaves
// ---------------------------------------------------------------------------
describe("billableLeaves", () => {
	const master = { id: "m", parent_invoice_id: null };
	const dp = { id: "dp", parent_invoice_id: "m" };
	const pelunasan = { id: "pl", parent_invoice_id: "m" };
	const standalone = { id: "s", parent_invoice_id: null };

	it("excludes a master that has children, keeps the children", () => {
		const leaves = billableLeaves([master, dp, pelunasan]);
		expect(leaves.map((i) => i.id).sort()).toEqual(["dp", "pl"]);
	});

	it("keeps a standalone invoice (no children)", () => {
		expect(billableLeaves([standalone]).map((i) => i.id)).toEqual(["s"]);
	});

	it("handles a mix of standalone + master-with-children", () => {
		const leaves = billableLeaves([master, dp, pelunasan, standalone]);
		expect(leaves.map((i) => i.id).sort()).toEqual(["dp", "pl", "s"]);
	});
});

// ---------------------------------------------------------------------------
// payableLeaves (Invariant A)
// ---------------------------------------------------------------------------
describe("payableLeaves", () => {
	const leaf = (id: string, total: number, paid: number, status = "sent") => ({
		id,
		status,
		total_amount: total,
		paid_amount: paid,
	});

	it("drops a settled termin while another termin still owes", () => {
		// The production bug: DP settled first, Pelunasan issued later, final
		// payment defaulted onto the DP.
		const leaves = payableLeaves([leaf("dp", 525_000, 525_000, "paid"), leaf("pl", 1_225_000, 0)]);
		expect(leaves.map((l) => l.id)).toEqual(["pl"]);
	});

	it("keeps a partially paid termin alongside a settled one", () => {
		const leaves = payableLeaves([
			leaf("dp", 500_000, 500_000, "paid"),
			leaf("t2", 500_000, 200_000, "partially_paid"),
			leaf("t3", 500_000, 0),
		]);
		expect(leaves.map((l) => l.id)).toEqual(["t2", "t3"]);
	});

	it("keeps the settled leaf when nothing owes (lone settled invoice)", () => {
		// A blanket `status !== paid` filter would return [] here and push the next
		// payment to an unattached job-level one.
		const leaves = payableLeaves([leaf("only", 1_000_000, 1_000_000, "paid")]);
		expect(leaves.map((l) => l.id)).toEqual(["only"]);
	});

	it("returns [] for a job with no leaves (no invoice yet)", () => {
		expect(payableLeaves([])).toEqual([]);
	});

	it("always drops cancelled leaves, even when nothing else owes", () => {
		const leaves = payableLeaves([
			leaf("dead", 900_000, 0, "cancelled"),
			leaf("only", 1_000_000, 1_000_000, "paid"),
		]);
		expect(leaves.map((l) => l.id)).toEqual(["only"]);
	});

	it("makes no assumption about the split ratio or termin count", () => {
		const leaves = payableLeaves([
			leaf("a", 1_400_000, 0),
			leaf("b", 300_000, 0),
			leaf("c", 100_000, 0),
			leaf("d", 200_000, 0),
		]);
		expect(leaves.map((l) => l.id)).toEqual(["a", "b", "c", "d"]);
	});
});
