import { describe, expect, it, vi } from "vitest";
import { Ga4SyncConflictError, type Ga4SyncStore, syncGa4Property } from "@/lib/ga4/sync";
import type { Ga4ReportRow } from "@/lib/ga4/types";

const NOW = new Date("2026-11-25T02:00:00.000Z");

function row(dimensions: string[], metrics: string[]): Ga4ReportRow {
	return {
		dimensionValues: dimensions.map((value) => ({ value })),
		metricValues: metrics.map((value) => ({ value })),
	};
}

/** Recorded calls, so assertions read the orchestration not the mocks. */
type Recorder = {
	channel: unknown[];
	source: unknown[];
	finished: { status?: string; channelRowsSynced?: number; sourceRowsSynced?: number } | null;
	failed: string[];
	started: number;
};

function fakeStore(overrides: Partial<Ga4SyncStore> = {}): { store: Ga4SyncStore; rec: Recorder } {
	const rec: Recorder = { channel: [], source: [], finished: null, failed: [], started: 0 };
	const store: Ga4SyncStore = {
		async ensureProperty() {},
		async getActiveRun() {
			return null;
		},
		async failRun(_id, message) {
			rec.failed.push(message);
		},
		async startRun() {
			rec.started += 1;
			return "run-1";
		},
		async upsertChannelDaily(rows) {
			rec.channel.push(...rows);
		},
		async upsertSourceDaily(rows) {
			rec.source.push(...rows);
		},
		async finishRun(_id, patch) {
			rec.finished = patch;
		},
		...overrides,
	};
	return { store, rec };
}

const input = {
	propertyId: "565818964",
	startDate: "2026-11-01",
	endDate: "2026-11-20",
	syncType: "backfill" as const,
};

const channelRows = [row(["20261105", "Organic Search"], ["4", "3", "1", "0.5"])];
const sourceRows = [row(["20261105", "google", "organic"], ["4", "3", "1", "0.5"])];

describe("syncGa4Property", () => {
	it("writes both datasets and marks the run successful", async () => {
		const { store, rec } = fakeStore();

		const result = await syncGa4Property(input, {
			store,
			fetchChannelRows: vi.fn(async () => channelRows),
			fetchSourceRows: vi.fn(async () => sourceRows),
			now: () => NOW,
		});

		expect(result.status).toBe("success");
		expect(result.channelRowsSynced).toBe(1);
		expect(result.sourceRowsSynced).toBe(1);
		expect(rec.channel).toHaveLength(1);
		expect(rec.source).toHaveLength(1);
		expect(rec.finished?.status).toBe("success");
		expect(rec.failed).toHaveLength(0);
	});

	it("keeps the channel rows when the source report fails", async () => {
		const { store, rec } = fakeStore();

		const result = await syncGa4Property(input, {
			store,
			fetchChannelRows: vi.fn(async () => channelRows),
			fetchSourceRows: vi.fn(async () => {
				throw new Error("source exploded");
			}),
			now: () => NOW,
		});

		expect(result.status).toBe("partial");
		expect(result.channelRowsSynced).toBe(1);
		expect(result.sourceRowsSynced).toBe(0);
		expect(rec.channel).toHaveLength(1);
		expect(rec.finished?.status).toBe("partial");
	});

	it("fails the run only when both datasets fail", async () => {
		const { store, rec } = fakeStore();

		await expect(
			syncGa4Property(input, {
				store,
				fetchChannelRows: vi.fn(async () => {
					throw new Error("channel exploded");
				}),
				fetchSourceRows: vi.fn(async () => {
					throw new Error("source exploded");
				}),
				now: () => NOW,
			}),
		).rejects.toThrow(/channel exploded/);

		expect(rec.failed).toHaveLength(1);
		expect(rec.finished).toBeNull();
	});

	it("refuses to run while a recent run is still open", async () => {
		const { store } = fakeStore({
			async getActiveRun() {
				// 5 minutes ago — inside STALE_RUN_MS (30 min).
				return { id: "run-0", started_at: new Date(NOW.getTime() - 5 * 60_000).toISOString() };
			},
		});

		await expect(
			syncGa4Property(input, {
				store,
				fetchChannelRows: vi.fn(async () => []),
				fetchSourceRows: vi.fn(async () => []),
				now: () => NOW,
			}),
		).rejects.toBeInstanceOf(Ga4SyncConflictError);
	});

	it("recovers a stale run instead of blocking on it", async () => {
		const { store, rec } = fakeStore({
			async getActiveRun() {
				// 2 hours ago — past the stale threshold.
				return { id: "run-0", started_at: new Date(NOW.getTime() - 2 * 3600_000).toISOString() };
			},
		});

		const result = await syncGa4Property(input, {
			store,
			fetchChannelRows: vi.fn(async () => channelRows),
			fetchSourceRows: vi.fn(async () => sourceRows),
			now: () => NOW,
		});

		expect(result.status).toBe("success");
		expect(rec.failed[0]).toMatch(/stale/i);
		expect(rec.started).toBe(1);
	});

	it("counts malformed rows as skipped rather than inserting them", async () => {
		const { store, rec } = fakeStore();

		const result = await syncGa4Property(input, {
			store,
			fetchChannelRows: vi.fn(async () => [row(["bad-date", "Organic"], ["1", "1", "0", "0"])]),
			fetchSourceRows: vi.fn(async () => []),
			now: () => NOW,
		});

		expect(result.skippedRows).toBe(1);
		expect(rec.channel).toHaveLength(0);
		expect(result.status).toBe("success");
	});
});
