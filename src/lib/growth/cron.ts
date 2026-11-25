import "server-only";

/**
 * Chaining for the daily growth cron.
 *
 * Three syncs now share one Vercel function with a 60 s cap, so the failure
 * modes that matter are not just "a sync errored":
 *
 * 1. **One source crashing must not cancel the others.** SEO and GA4 are
 *    independent; a Search Console outage is no reason to lose yesterday's
 *    analytics. Each step is isolated.
 * 2. **Running out of time must be visible.** If the function is killed by the
 *    platform mid-run, the response is lost and the reason is invisible. Checking
 *    a budget before each step turns that into an explicit `skipped_budget`
 *    result, which also tells us it is time to split the route (the plan's
 *    "rename later" trigger).
 */

export type GrowthSource = "seo" | "ga4" | "ads";

export type GrowthStepResult = {
	source: GrowthSource;
	status: "ran" | "failed" | "skipped_budget";
	/** Present when status is "ran": whether that sync considered itself healthy. */
	ok?: boolean;
	/** The sync's own summary (window, per-property outcomes), passed through for debugging. */
	detail?: unknown;
};

export type GrowthCronSummary = {
	/** False when any step failed or never ran. */
	ok: boolean;
	elapsedMs: number;
	results: GrowthStepResult[];
};

export type GrowthCronStep = {
	source: GrowthSource;
	run: () => Promise<{ ok: boolean; detail?: unknown }>;
};

/** Leaves headroom under the route's 60 s `maxDuration` for the response itself. */
export const DEFAULT_BUDGET_MS = 40_000;

export async function runGrowthCron(
	steps: GrowthCronStep[],
	options: { budgetMs?: number; now?: () => number } = {},
): Promise<GrowthCronSummary> {
	const budgetMs = options.budgetMs ?? DEFAULT_BUDGET_MS;
	const now = options.now ?? Date.now;
	const startedAt = now();

	const results: GrowthStepResult[] = [];

	for (const step of steps) {
		const elapsed = now() - startedAt;
		// The first step always runs: a zero-budget call still has to do something
		// or the cron would report nothing at all.
		if (results.length > 0 && elapsed >= budgetMs) {
			results.push({ source: step.source, status: "skipped_budget" });
			continue;
		}

		try {
			const summary = await step.run();
			results.push({ source: step.source, status: "ran", ok: summary.ok, detail: summary.detail });
		} catch (err) {
			// Same policy the single-source route already enforced: the detail goes to
			// the server log, never into the response. A cron response is routinely
			// captured by the platform, and sync errors can contain connection strings
			// or credential fragments.
			console.error(
				`[growth-cron] ${step.source} threw:`,
				err instanceof Error ? err.message : err,
			);
			results.push({ source: step.source, status: "failed" });
		}
	}

	const ok = results.every((r) => r.status === "ran" && r.ok !== false);
	return { ok, elapsedMs: now() - startedAt, results };
}
