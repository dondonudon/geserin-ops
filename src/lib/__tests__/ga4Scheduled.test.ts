import { describe, expect, it, vi } from "vitest";
import { Ga4Error } from "@/lib/ga4/client";
import { runScheduledGa4Sync } from "@/lib/ga4/scheduled";
import { Ga4SyncConflictError } from "@/lib/ga4/sync";

const TODAY = "2026-11-25";

function deps(overrides: Partial<Parameters<typeof runScheduledGa4Sync>[0]> = {}) {
	return {
		listActiveProperties: async () => [{ propertyId: "565818964", label: "Geserin" }],
		syncProperty: vi.fn(async () => ({ channelRowsSynced: 7, sourceRowsSynced: 9 })),
		today: () => TODAY,
		...overrides,
	} as Parameters<typeof runScheduledGa4Sync>[0];
}

describe("runScheduledGa4Sync", () => {
	it("syncs every active property and reports the window", async () => {
		const summary = await runScheduledGa4Sync(deps());

		expect(summary.ok).toBe(true);
		expect(summary.results).toEqual([
			{
				propertyId: "565818964",
				status: "success",
				channelRowsSynced: 7,
				sourceRowsSynced: 9,
			},
		]);
	});

	it("re-covers a short band ending before the finalization lag, not the full history", async () => {
		const summary = await runScheduledGa4Sync(deps());

		// Stops at yesterday (matching the GA4 UI) and looks back 7 days, so late
		// corrections are re-covered on the next run.
		expect(summary.window.endDate).toBe("2026-11-24");
		expect(summary.window.startDate).toBe("2026-11-18");
	});

	it("treats an already-running sync as a skip, not a failure", async () => {
		const summary = await runScheduledGa4Sync(
			deps({
				syncProperty: vi.fn(async () => {
					throw new Ga4SyncConflictError("already running");
				}),
			}),
		);

		expect(summary.ok).toBe(true);
		expect(summary.results[0]).toEqual({
			propertyId: "565818964",
			status: "skipped",
			reason: "already_running",
		});
	});

	it("surfaces a normalized error code and keeps syncing other properties", async () => {
		const syncProperty = vi.fn(async ({ propertyId }: { propertyId: string }) => {
			if (propertyId === "bad") throw new Ga4Error("INVALID_CREDENTIALS", "secret-ish detail");
			return { channelRowsSynced: 1, sourceRowsSynced: 1 };
		});

		const summary = await runScheduledGa4Sync(
			deps({
				listActiveProperties: async () => [
					{ propertyId: "bad", label: "Broken" },
					{ propertyId: "good", label: "Healthy" },
				],
				syncProperty,
			}),
		);

		expect(summary.ok).toBe(false);
		expect(summary.results[0]).toEqual({
			propertyId: "bad",
			status: "failed",
			errorCode: "INVALID_CREDENTIALS",
		});
		// One property failing must not abort the rest.
		expect(summary.results[1]?.status).toBe("success");
	});

	it("never leaks the raw error message into the result", async () => {
		const summary = await runScheduledGa4Sync(
			deps({
				syncProperty: vi.fn(async () => {
					throw new Ga4Error("INVALID_CREDENTIALS", "Bearer ya29.secret-token");
				}),
			}),
		);

		expect(JSON.stringify(summary.results)).not.toContain("ya29");
	});

	it("succeeds vacuously when no property is active", async () => {
		const summary = await runScheduledGa4Sync(deps({ listActiveProperties: async () => [] }));

		expect(summary.ok).toBe(true);
		expect(summary.results).toEqual([]);
	});
});
