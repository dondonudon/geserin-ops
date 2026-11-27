"use server";

import { revalidatePath } from "next/cache";
import {
	type AdvisorSignal,
	generateAdvisorInsights,
	resolveAdvisorConfig,
} from "@/lib/ai/advisor";
import { advisorContext, buildOverview } from "@/lib/growth/overview";
import { getGrowthSnapshot } from "@/lib/growth/queries";
import { advisorySignals, dataQualitySummary } from "@/lib/growth/signals";
import { isRangePreset, resolveDashboardRange } from "@/lib/search-console/dates";
import { createClient } from "@/lib/supabase/server";
import { todayInJakarta } from "@/lib/utils";

/**
 * Generate one advisory pass for a period, on demand.
 *
 * A server action rather than a cron: it costs a model call, it is the owner's
 * decision when to spend it, and the page re-renders with the result. Runs of both
 * outcomes are stored — a timeout is as much a record as an answer.
 *
 * Guards, in order: authenticated operator, configured key, something to advise
 * on. The last one matters: with no signal fired there is nothing to prioritise,
 * and paying for a call to be told "all good" is how a panel becomes noise.
 */
export async function generateGrowthInsights(range: string): Promise<void> {
	if (!isRangePreset(range)) return;

	const supabase = await createClient();
	const {
		data: { user },
	} = await supabase.auth.getUser();
	if (!user) return;

	const config = resolveAdvisorConfig(process.env);
	if (!config) return;

	const window = resolveDashboardRange(range, todayInJakarta());
	const snapshot = await getGrowthSnapshot(supabase, window.current);
	const { signals } = buildOverview(snapshot);
	// Data-quality findings are context, not advice — see `advisorySignals`.
	const actionable = advisorySignals(signals);
	if (actionable.length === 0) return;

	const advisorSignals: AdvisorSignal[] = actionable.map((signal) => ({
		type: signal.type,
		priority: signal.priority,
		metrics: signal.metrics,
	}));

	const result = await generateAdvisorInsights(
		{
			period: {
				startDate: window.current.startDate,
				endDate: window.current.endDate,
				days: window.days,
			},
			context: {
				...advisorContext(snapshot),
				...(dataQualitySummary(signals).length > 0
					? { data_quality_gaps: dataQualitySummary(signals).join("; ") }
					: {}),
			},
			signals: advisorSignals,
		},
		{ config },
	);

	const base = {
		period_start: window.current.startDate,
		period_end: window.current.endDate,
		created_by: user.id,
		// The findings the model was shown, numbers included, so the panel can
		// render them later without re-querying a window that may have moved on.
		signal_snapshot: actionable,
	};

	if (result.status === "completed") {
		await supabase.from("growth_insights").insert({
			...base,
			model: result.model,
			status: "completed",
			headline: result.headline,
			items: result.items.map((item) => ({
				signal_type: item.signalType,
				priority: item.priority,
				why: item.why,
				action: item.action,
			})),
			latency_ms: result.latencyMs,
			total_tokens: result.totalTokens,
		});
	} else if (result.status === "failed") {
		await supabase.from("growth_insights").insert({
			...base,
			model: result.model,
			status: "failed",
			error_code: result.errorCode,
			latency_ms: result.latencyMs,
		});
	}

	revalidatePath("/growth/overview");
}
