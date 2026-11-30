import { describe, expect, it, vi } from "vitest";
import { AdsSyncConflictError, type AdsSyncStore, syncAdsCustomer } from "@/lib/google-ads/sync";
import type { AdsCampaignRow } from "@/lib/google-ads/types";

const NOW = new Date("2026-11-25T02:00:00.000Z");

function row(): AdsCampaignRow {
	return {
		campaign: { id: "111", name: "Search" },
		segments: { date: "2026-11-20" },
		metrics: {
			impressions: "10",
			clicks: "2",
			costMicros: "2500000",
			conversions: "0",
			allConversions: "1",
		},
	};
}

type Recorder = {
	upserted: unknown[];
	finished: {
		status?: string;
		campaignRowsSynced?: number;
		metadata?: Record<string, unknown>;
	} | null;
	failed: string[];
	ensuredCustomers: number;
};

function fakeStore(overrides: Partial<AdsSyncStore> = {}): { store: AdsSyncStore; rec: Recorder } {
	const rec: Recorder = { upserted: [], finished: null, failed: [], ensuredCustomers: 0 };
	const store: AdsSyncStore = {
		async ensureCustomer() {
			rec.ensuredCustomers += 1;
		},
		async getActiveRun() {
			return null;
		},
		async failRun(_id, message) {
			rec.failed.push(message);
		},
		async startRun() {
			return "run-1";
		},
		async upsertCampaignDaily(rows) {
			rec.upserted.push(...rows);
		},
		async finishRun(_id, patch) {
			rec.finished = patch;
		},
		...overrides,
	};
	return { store, rec };
}

const input = {
	customerId: "1234567890",
	startDate: "2026-11-01",
	endDate: "2026-11-20",
	syncType: "scheduled" as const,
};

describe("syncAdsCustomer", () => {
	it("skips without touching the store when ads is not configured", async () => {
		const { store, rec } = fakeStore();

		const result = await syncAdsCustomer(input, {
			store,
			fetchRows: vi.fn(async () => []),
			isConfigured: () => false,
			now: () => NOW,
		});

		expect(result).toMatchObject({ status: "skipped" });
		expect(rec.ensuredCustomers).toBe(0);
		expect(rec.finished).toBeNull();
		expect(rec.failed).toHaveLength(0);
	});

	it("records success with zero rows when no campaign has served yet", async () => {
		const { store, rec } = fakeStore();

		const result = await syncAdsCustomer(input, {
			store,
			fetchRows: vi.fn(async () => []),
			isConfigured: () => true,
			now: () => NOW,
		});

		expect(result).toMatchObject({ status: "success", campaignRowsSynced: 0 });
		expect(rec.upserted).toHaveLength(0);
		expect(rec.finished?.campaignRowsSynced).toBe(0);
		expect(rec.finished?.metadata?.note).toMatch(/no campaign rows/i);
		expect(rec.failed).toHaveLength(0);
	});

	it("upserts normalized rows", async () => {
		const { store, rec } = fakeStore();

		const result = await syncAdsCustomer(input, {
			store,
			fetchRows: vi.fn(async () => [row()]),
			isConfigured: () => true,
			now: () => NOW,
		});

		expect(result).toMatchObject({ status: "success", campaignRowsSynced: 1 });
		expect(rec.upserted[0]).toMatchObject({
			customer_id: "1234567890",
			metric_date: "2026-11-20",
			campaign_id: "111",
			cost_idr: 3, // 2.5 rounds
		});
	});

	it("queries the customer it was told to sync", async () => {
		const { store } = fakeStore();
		const fetchRows = vi.fn(async () => [row()]);

		await syncAdsCustomer(
			{ ...input, customerId: "6780890500" },
			{ store, fetchRows, isConfigured: () => true, now: () => NOW },
		);

		// Without this, a second registered account would re-query the first and
		// store its data under the second account's id.
		expect(fetchRows).toHaveBeenCalledWith(expect.objectContaining({ customerId: "6780890500" }));
	});

	it("refuses to run while a recent run is open", async () => {
		const { store } = fakeStore({
			async getActiveRun() {
				return { id: "run-0", started_at: new Date(NOW.getTime() - 60_000).toISOString() };
			},
		});

		await expect(
			syncAdsCustomer(input, {
				store,
				fetchRows: vi.fn(async () => []),
				isConfigured: () => true,
				now: () => NOW,
			}),
		).rejects.toBeInstanceOf(AdsSyncConflictError);
	});

	it("marks the run failed and rethrows when the API call fails", async () => {
		const { store, rec } = fakeStore();

		await expect(
			syncAdsCustomer(input, {
				store,
				fetchRows: vi.fn(async () => {
					throw new Error("invalid developer token");
				}),
				isConfigured: () => true,
				now: () => NOW,
			}),
		).rejects.toThrow(/developer token/);

		expect(rec.failed[0]).toMatch(/developer token/);
		expect(rec.finished).toBeNull();
	});
});
