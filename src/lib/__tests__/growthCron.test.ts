import { describe, expect, it, vi } from "vitest";
import { type GrowthCronStep, runGrowthCron } from "@/lib/growth/cron";

const ok = async () => ({ ok: true });

describe("runGrowthCron", () => {
	it("runs every source in order and passes each summary through", async () => {
		const order: string[] = [];
		const steps: GrowthCronStep[] = [
			{
				source: "seo",
				run: async () => {
					order.push("seo");
					return { ok: true, detail: { window: "seo-window" } };
				},
			},
			{
				source: "ga4",
				run: async () => {
					order.push("ga4");
					return { ok: true };
				},
			},
			{
				source: "ads",
				run: async () => {
					order.push("ads");
					return { ok: true };
				},
			},
		];

		const summary = await runGrowthCron(steps);

		expect(order).toEqual(["seo", "ga4", "ads"]);
		expect(summary.ok).toBe(true);
		expect(summary.results[0]?.detail).toEqual({ window: "seo-window" });
	});

	it("keeps going when one source throws, and reports it", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const adsRun = vi.fn(ok);
		const summary = await runGrowthCron([
			{ source: "seo", run: ok },
			{
				source: "ga4",
				run: async () => {
					throw new Error("GA4 exploded");
				},
			},
			{ source: "ads", run: adsRun },
		]);

		// A Search Console or GA4 outage must not cost us the other sources.
		expect(adsRun).toHaveBeenCalledOnce();
		expect(summary.ok).toBe(false);
		expect(summary.results[1]).toMatchObject({ source: "ga4", status: "failed" });
		// The reason belongs in the server log, which is where it went.
		expect(log).toHaveBeenCalledWith(expect.stringContaining("ga4"), "GA4 exploded");
		log.mockRestore();
	});

	it("never puts the thrown message into the response body", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const summary = await runGrowthCron([
			{
				source: "seo",
				run: async () => {
					throw new Error("postgres://user:pw@host/db");
				},
			},
		]);

		// A cron response ends up in platform logs; credentials must not ride along.
		expect(JSON.stringify(summary)).not.toContain("postgres://");
		expect(JSON.stringify(summary)).not.toContain("pw@host");
		log.mockRestore();
	});

	it("marks remaining sources as skipped_budget instead of being killed mid-run", async () => {
		let clock = 0;
		const summary = await runGrowthCron(
			[
				{
					source: "seo",
					run: async () => {
						clock += 50_000;
						return { ok: true };
					},
				},
				{ source: "ga4", run: vi.fn(ok) },
				{ source: "ads", run: vi.fn(ok) },
			],
			{ budgetMs: 40_000, now: () => clock },
		);

		expect(summary.results.map((r) => r.status)).toEqual([
			"ran",
			"skipped_budget",
			"skipped_budget",
		]);
		// A source that never ran cannot be claimed as healthy.
		expect(summary.ok).toBe(false);
	});

	it("always runs the first source, even with no budget left", async () => {
		const first = vi.fn(ok);
		const summary = await runGrowthCron(
			[
				{ source: "seo", run: first },
				{ source: "ga4", run: vi.fn(ok) },
			],
			{ budgetMs: 0, now: () => 1_000 },
		);

		expect(first).toHaveBeenCalledOnce();
		expect(summary.results.map((r) => r.status)).toEqual(["ran", "skipped_budget"]);
	});

	it("reports a source that ran but considered itself unhealthy", async () => {
		const summary = await runGrowthCron([{ source: "seo", run: async () => ({ ok: false }) }]);

		expect(summary.ok).toBe(false);
		expect(summary.results[0]).toMatchObject({ status: "ran", ok: false });
	});
});
