import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdvisorItem, AdvisorSignalType } from "@/lib/ai/advisor";
import type { Database } from "@/lib/supabase/types";
import type { Signal } from "./signals";

type Db = SupabaseClient<Database>;

export type GrowthInsight = {
	id: string;
	periodStart: string;
	periodEnd: string;
	model: string;
	status: "completed" | "failed";
	headline: string | null;
	items: AdvisorItem[];
	/** The findings (with their numbers) exactly as the model was shown them. */
	signalSnapshot: Signal[];
	errorCode: string | null;
	latencyMs: number | null;
	totalTokens: number | null;
	createdAt: string;
};

/** Defensive readers: these columns are JSONB written by us, but a shape change
 *  must degrade to "nothing to show", never to a crash on a dashboard page. */
function parseItems(value: unknown): AdvisorItem[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap((entry) => {
		if (typeof entry !== "object" || entry === null) return [];
		const item = entry as Record<string, unknown>;
		const signalType = item.signal_type ?? item.signalType;
		if (typeof signalType !== "string") return [];
		const priority = item.priority;
		if (priority !== "high" && priority !== "medium" && priority !== "low") return [];
		if (typeof item.why !== "string" || typeof item.action !== "string") return [];
		return [
			{
				signalType: signalType as AdvisorSignalType,
				priority,
				why: item.why,
				action: item.action,
			},
		];
	});
}

function parseSignals(value: unknown): Signal[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap((entry) => {
		if (typeof entry !== "object" || entry === null) return [];
		const signal = entry as Record<string, unknown>;
		if (typeof signal.type !== "string") return [];
		const priority = signal.priority;
		if (priority !== "high" && priority !== "medium" && priority !== "low") return [];
		const metrics =
			typeof signal.metrics === "object" && signal.metrics !== null
				? (signal.metrics as Signal["metrics"])
				: {};
		return [
			{
				type: signal.type as Signal["type"],
				priority,
				metrics,
				sources: Array.isArray(signal.sources) ? (signal.sources as Signal["sources"]) : [],
			},
		];
	});
}

/**
 * The newest generation for a period — completed or failed.
 *
 * Failed runs are returned on purpose: the panel must be able to say "the last
 * run failed (TIMEOUT)" rather than showing yesterday's advice as if it were
 * today's.
 */
export async function getLatestInsight(
	db: Db,
	period: { startDate: string; endDate: string },
): Promise<GrowthInsight | null> {
	const { data, error } = await db
		.from("growth_insights")
		.select(
			"id, period_start, period_end, model, status, headline, items, signal_snapshot, error_code, latency_ms, total_tokens, created_at",
		)
		.eq("period_start", period.startDate)
		.eq("period_end", period.endDate)
		.order("created_at", { ascending: false })
		.limit(1)
		.maybeSingle();

	// Narrow, deliberate tolerance for one case: migrations in this repo are
	// applied by hand, so a deploy can reach production seconds before the table
	// exists. That window must not 500 the overview page — and every other error
	// (permissions, network, a real schema mismatch) still throws.
	if (error) {
		const missingTable = error.code === "42P01" || error.code === "PGRST205";
		if (missingTable) {
			console.warn("[growth-insights] growth_insights is missing — apply migration 020");
			return null;
		}
		throw error;
	}
	if (!data) return null;

	return {
		id: data.id,
		periodStart: data.period_start,
		periodEnd: data.period_end,
		model: data.model,
		status: data.status === "completed" ? "completed" : "failed",
		headline: data.headline,
		items: parseItems(data.items),
		signalSnapshot: parseSignals(data.signal_snapshot),
		errorCode: data.error_code,
		latencyMs: data.latency_ms,
		totalTokens: data.total_tokens,
		createdAt: data.created_at,
	};
}
