/**
 * Cross-source growth signals. Pure functions — structured output only, no
 * prose, no I/O, and they never act. Same philosophy as the SEO `opportunities`
 * module: conservative thresholds, and a signal is a prompt to look, not a
 * verdict.
 *
 * Deliberately small. The plan seeds five rules, but two of them need data this
 * deployment does not have yet (keyword-level Ads spend to compare against
 * organic positions, and GA4 conversion history). Shipping rules that cannot
 * fire — and that no reviewer could ever see working — is how a signals panel
 * fills with dead code. These three can all fire against today's tables.
 */

import type { SourceCoverage, SourceKey } from "./funnel";

export type SignalType = "missing_data" | "spend_without_return" | "unattributed_leads";

export type SignalPriority = "high" | "medium" | "low";

export type Signal = {
	type: SignalType;
	priority: SignalPriority;
	/** Numbers and identifiers for the UI to render; never a sentence. */
	metrics: Record<string, string | number | null>;
	/** Which sources the finding is about, so the UI can label it. */
	sources: SourceKey[];
};

/** Below this, a campaign can spend a while without a return before it is news. */
export const MIN_SPEND_WITHOUT_RETURN_IDR = 50_000;

/**
 * Every source that cannot speak for the whole window.
 *
 * This is the signal that keeps the rest of the page honest, and the only one
 * that would otherwise be invisible: a gap silently shrinks a funnel stage,
 * whereas a mismatched ratio looks like a finding.
 */
export function missingDataSignals(coverages: SourceCoverage[]): Signal[] {
	return coverages
		.filter((coverage) => !coverage.sufficient)
		.map((coverage) => ({
			type: "missing_data" as const,
			priority: "high" as const,
			sources: [coverage.source],
			metrics: {
				source: coverage.source,
				dataFrom: coverage.dataFrom,
				coveredDays: coverage.coveredDays,
				windowDays: coverage.windowDays,
			},
		}));
}

/**
 * Spend that produced no recorded conversion.
 *
 * Only fires when the spend figure itself is trustworthy for the window — a
 * partial spend total compared against zero conversions is exactly the false
 * positive this panel must not produce.
 */
export function spendWithoutReturnSignal(input: {
	spendIdr: number;
	conversions: number;
	coverage: SourceCoverage;
	minSpendIdr?: number;
}): Signal | null {
	const threshold = input.minSpendIdr ?? MIN_SPEND_WITHOUT_RETURN_IDR;
	if (!input.coverage.sufficient) return null;
	if (input.spendIdr < threshold) return null;
	if (input.conversions > 0) return null;

	return {
		type: "spend_without_return",
		priority: "high",
		sources: ["ads"],
		metrics: {
			spendIdr: input.spendIdr,
			conversions: input.conversions,
			thresholdIdr: threshold,
		},
	};
}

/**
 * Leads exist, but not one of them came through the website intake.
 *
 * That means every lead is hand-entered from a WhatsApp conversation, so no
 * marketing channel can ever be credited for one. Worth saying plainly: it is
 * the difference between "the funnel shows an unattributed middle" and "nothing
 * in this funnel is attributable yet".
 */
export function unattributedLeadsSignal(input: {
	totalLeads: number;
	websiteLeads: number;
}): Signal | null {
	if (input.totalLeads <= 0) return null;
	if (input.websiteLeads > 0) return null;

	return {
		type: "unattributed_leads",
		priority: "medium",
		sources: ["leads"],
		metrics: {
			totalLeads: input.totalLeads,
			websiteLeads: 0,
		},
	};
}

/**
 * Findings an owner can act on.
 *
 * `missing_data` is deliberately excluded. It describes the *dashboard* — a source
 * is younger than the window — not the business. Asked to advise on it, the model
 * produced "confirm the GA4 tag is installed" and "verify site ownership" three
 * times over, all wrong: nothing is broken, there is simply no history yet. Data
 * quality is context for the advisor (so it hedges), never an advice item.
 */
export const ADVISORY_SIGNAL_TYPES = ["spend_without_return", "unattributed_leads"] as const;

const ADVISORY = new Set<string>(ADVISORY_SIGNAL_TYPES);

export function advisorySignals(signals: Signal[]): Signal[] {
	return signals.filter((signal) => ADVISORY.has(signal.type));
}

/** One line per data-quality gap, for the advisor's context block. */
export function dataQualitySummary(signals: Signal[]): string[] {
	return signals
		.filter((signal) => signal.type === "missing_data")
		.map(
			(signal) =>
				`${String(signal.metrics.source)} covers ${Number(signal.metrics.coveredDays ?? 0)} of ${Number(
					signal.metrics.windowDays ?? 0,
				)} days (starts ${String(signal.metrics.dataFrom ?? "unknown")})`,
		);
}

const RANK: Record<SignalPriority, number> = { high: 0, medium: 1, low: 2 };

/** Stable ordering: priority first, then type, so the panel does not reshuffle. */
export function orderSignals(signals: Signal[]): Signal[] {
	return [...signals].sort(
		(a, b) => RANK[a.priority] - RANK[b.priority] || a.type.localeCompare(b.type),
	);
}
