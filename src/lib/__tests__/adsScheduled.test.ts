import { describe, expect, it, vi } from "vitest";
import { AdsError } from "@/lib/google-ads/client";
import { runScheduledAdsSync } from "@/lib/google-ads/scheduled";
import { AdsSyncConflictError } from "@/lib/google-ads/sync";

const TODAY = "2026-11-25";

function deps(overrides: Partial<Parameters<typeof runScheduledAdsSync>[0]> = {}) {
	return {
		listActiveCustomers: async () => [{ customerId: "4954180135", label: "Geserin Ads" }],
		syncCustomer: vi.fn(async () => ({ status: "success" as const, campaignRowsSynced: 3 })),
		today: () => TODAY,
		...overrides,
	} as Parameters<typeof runScheduledAdsSync>[0];
}

describe("runScheduledAdsSync", () => {
	it("records synced rows", async () => {
		const summary = await runScheduledAdsSync(deps());

		expect(summary.ok).toBe(true);
		expect(summary.results[0]).toEqual({
			customerId: "4954180135",
			status: "success",
			campaignRowsSynced: 3,
		});
	});

	it("stays green when Ads is not configured — dormancy is not a failure", async () => {
		const summary = await runScheduledAdsSync(
			deps({
				syncCustomer: vi.fn(async () => ({
					status: "skipped" as const,
					reason: "Google Ads credentials are not configured.",
				})),
			}),
		);

		// This is the whole point of the dormancy design: an account that cannot
		// run yet must not make the daily cron go red, or a genuinely broken
		// credential would be indistinguishable from "not started".
		expect(summary.ok).toBe(true);
		expect(summary.results[0]?.status).toBe("skipped");
		expect(summary.results[0]?.reason).toMatch(/not configured/i);
	});

	it("treats a concurrent run as a skip", async () => {
		const summary = await runScheduledAdsSync(
			deps({
				syncCustomer: vi.fn(async () => {
					throw new AdsSyncConflictError("already running");
				}),
			}),
		);

		expect(summary.ok).toBe(true);
		expect(summary.results[0]).toEqual({
			customerId: "4954180135",
			status: "skipped",
			reason: "already_running",
		});
	});

	it("flags a real API failure with its normalized code", async () => {
		const summary = await runScheduledAdsSync(
			deps({
				syncCustomer: vi.fn(async () => {
					throw new AdsError("PROJECT_NOT_APPROVED", "project may only touch test accounts");
				}),
			}),
		);

		expect(summary.ok).toBe(false);
		expect(summary.results[0]).toEqual({
			customerId: "4954180135",
			status: "failed",
			errorCode: "PROJECT_NOT_APPROVED",
		});
	});

	it("covers only a short recent window on a scheduled run", async () => {
		const summary = await runScheduledAdsSync(deps());

		// Ads data finalizes after one day; history belongs to `ads:backfill`.
		expect(summary.window.endDate).toBe("2026-11-24");
		expect(summary.window.startDate).toBe("2026-11-18");
	});
});
