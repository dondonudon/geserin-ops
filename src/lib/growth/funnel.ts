/**
 * The `/growth/overview` funnel model. Pure functions — no I/O — so the rules
 * that decide what this page is allowed to claim are unit-tested directly.
 *
 * The problem this module exists to solve: the six funnel stages come from five
 * sources that started reporting on wildly different dates. Search Console goes
 * back to May, the CRM to May, GA4 to a single day in November, Google Ads to
 * nothing at all. Put those in one chart as plain totals and the page draws a
 * catastrophic drop from 300 clicks to 4 sessions that never happened — it is an
 * artefact of one source having one day of history.
 *
 * So a stage is only plotted when its source covers the window, and a ratio is
 * only computed when *both* of its inputs do. Everything else is a labelled gap.
 * "—, because GA4 starts on 25 Nov" is a useful sentence; "4 sessions" is a lie.
 */

import type { DateWindow } from "@/lib/search-console/dates";

export type StageKey =
	| "impressions"
	| "clicks"
	| "sessions"
	| "site_leads"
	| "leads"
	| "jobs"
	| "revenue";

/** Where a stage's number comes from. `combined` is a sum of two sources. */
export type SourceKey = "gsc" | "ads" | "ga4" | "leads" | "jobs" | "combined";

export type SourceCoverage = {
	source: SourceKey;
	/** First date this source has any row at all, or null when it never reported. */
	dataFrom: string | null;
	windowStart: string;
	windowEnd: string;
	/** Days of the window this source can speak for. */
	coveredDays: number;
	windowDays: number;
	/** 0–1. */
	ratio: number;
	/** Whether the source is complete enough to plot and to divide with. */
	sufficient: boolean;
};

/** Coverage keyed by source, for passing a whole period around the UI. */
export type CoverageMap = Partial<Record<SourceKey, SourceCoverage>>;

/** A source is trustworthy for a window when it covers at least this much of it. */
export const DEFAULT_MIN_RATIO = 0.9;

const DAY_MS = 86_400_000;

const utc = (date: string): number => Date.parse(`${date}T00:00:00Z`);

/** Inclusive day count between two `YYYY-MM-DD` dates. 0 when `to` precedes `from`. */
export function countDays(from: string, to: string): number {
	const diff = Math.floor((utc(to) - utc(from)) / DAY_MS) + 1;
	return diff > 0 ? diff : 0;
}

export function daysInWindow(window: DateWindow): number {
	return countDays(window.startDate, window.endDate);
}

/**
 * How much of a window a source can speak for.
 *
 * Measured from the source's **first available date**, not from per-day row
 * presence: the APIs return no row for a day with zero activity, so an absent
 * day in `ga4_daily` is indistinguishable from a day nobody visited. Using the
 * first date sidesteps that: a zero-traffic day inside a covered period is a
 * real zero, while everything before the first date is genuinely unknown.
 */
export function sourceCoverage(
	source: SourceKey,
	dataFrom: string | null,
	window: DateWindow,
	minRatio = DEFAULT_MIN_RATIO,
): SourceCoverage {
	const windowDays = daysInWindow(window);
	const start = dataFrom && dataFrom > window.startDate ? dataFrom : window.startDate;
	const coveredDays = dataFrom ? countDays(start, window.endDate) : 0;
	const ratio = windowDays > 0 ? coveredDays / windowDays : 0;

	return {
		source,
		dataFrom,
		windowStart: window.startDate,
		windowEnd: window.endDate,
		coveredDays,
		windowDays,
		ratio,
		sufficient: windowDays > 0 && ratio >= minRatio,
	};
}

/**
 * Coverage of a sum (organic + paid impressions, say).
 *
 * The weakest part wins: a total is only as complete as the least complete
 * source inside it. Adding a complete organic figure to a paid figure that only
 * exists for one day does not produce a complete total.
 */
export function combineCoverage(coverages: SourceCoverage[]): SourceCoverage {
	if (coverages.length === 0) {
		throw new Error("combineCoverage needs at least one source");
	}

	const windowDays = Math.max(...coverages.map((c) => c.windowDays));
	const coveredDays = Math.min(...coverages.map((c) => c.coveredDays));
	const ratios = coverages.map((c) => c.ratio);
	const ratio = Math.min(...ratios);
	const first = coverages[0] as SourceCoverage;

	return {
		source: "combined",
		// The later start date is the one that limits the total.
		dataFrom: coverages
			.map((c) => c.dataFrom)
			.reduce<string | null>((latest, date) => {
				if (!date) return null;
				if (!latest) return date;
				return date > latest ? date : latest;
			}, null),
		windowStart: first.windowStart,
		windowEnd: first.windowEnd,
		coveredDays,
		windowDays,
		ratio,
		// Every part must be sufficient, not just the average of them.
		sufficient: coverages.every((c) => c.sufficient),
	};
}

/**
 * Change against the previous period, with the same no-baseline guard the SEO,
 * GA4 and Ads tabs use: previous = 0 returns null so the UI can say "New"
 * instead of inventing a percentage.
 */
export function periodChange(current: number, previous: number): number | null {
	if (previous === 0) return null;
	return (current - previous) / previous;
}

export type RatioBlockedReason =
	/** One or both inputs do not cover the window. */
	| "insufficient_coverage"
	/** A real zero: nobody clicked, no leads, no jobs. */
	| "no_denominator";

export type GatedRatio = {
	value: number | null;
	reason: RatioBlockedReason | null;
	/** Coverage that gated it, for the explanation shown next to the dash. */
	coverage: SourceCoverage;
};

/**
 * A ratio that refuses to exist when its inputs are incomplete.
 *
 * `gatedRatio(spend, leads)` with one day of Ads history returns `null`, not a
 * number: cost-per-lead computed from a partial spend figure is worse than no
 * number at all, because it looks like a result.
 */
export function gatedRatio(
	numerator: number,
	denominator: number,
	coverage: SourceCoverage,
	minRatio = DEFAULT_MIN_RATIO,
): GatedRatio {
	const trusted = coverage.sufficient && coverage.ratio >= minRatio;
	if (!trusted) return { value: null, reason: "insufficient_coverage", coverage };
	if (denominator <= 0) return { value: null, reason: "no_denominator", coverage };
	return { value: numerator / denominator, reason: null, coverage };
}

export type StageKind = "count" | "money";

/**
 * Which population a stage counts.
 *
 * Conversions are only meaningful *inside* a chain. Search clicks are not a
 * superset of site sessions (sessions include direct and referral traffic), and
 * CRM leads are not derived from GA4 events (they are typed in from WhatsApp).
 * A funnel that draws arrows across those boundaries is asserting causality it
 * has not measured — so the chain is part of the model, not a label in the view.
 */
export type StageChain = "search" | "site" | "business";

export type FunnelStageInput = {
	key: StageKey;
	chain: StageChain;
	kind: StageKind;
	value: number;
	coverage: SourceCoverage;
};

export type FunnelStep = FunnelStageInput & {
	/** False ⇒ render as a gap, never as a number or a bar. */
	measurable: boolean;
	/** True when the previous stage belongs to a different population. */
	chainBreakBefore: boolean;
	/** count → count conversion against the immediately preceding stage. */
	step: GatedRatio | null;
	/** money → per previous count unit (revenue per job). */
	perUnit: GatedRatio | null;
};

/**
 * Assemble the funnel, deriving each step from the one directly above it.
 *
 * A step is never computed across a gap, and never across a chain boundary. If
 * sessions are unmeasurable, the clicks→leads ratio is *not* substituted: they
 * are not adjacent stages, and pretending they are would quietly turn "we have
 * no data in the middle" into a conversion rate.
 */
export function buildFunnel(
	stages: FunnelStageInput[],
	minRatio = DEFAULT_MIN_RATIO,
): FunnelStep[] {
	return stages.map((stage, index) => {
		const measurable = stage.coverage.sufficient;
		const previous = index > 0 ? stages[index - 1] : undefined;
		const previousMeasurable = previous ? previous.coverage.sufficient : false;
		const chainBreakBefore = Boolean(previous) && previous?.chain !== stage.chain;
		const comparable = Boolean(previous) && !chainBreakBefore;

		const pairCoverage =
			comparable && previousMeasurable && measurable && previous
				? combineCoverage([previous.coverage, stage.coverage])
				: stage.coverage;

		let step: GatedRatio | null = null;
		let perUnit: GatedRatio | null = null;

		if (comparable && previous && previousMeasurable && measurable) {
			if (stage.kind === "count" && previous.kind === "count") {
				step = gatedRatio(stage.value, previous.value, pairCoverage, minRatio);
			}
			if (stage.kind === "money") {
				perUnit = gatedRatio(stage.value, previous.value, pairCoverage, minRatio);
			}
		}

		return { ...stage, measurable, chainBreakBefore, step, perUnit };
	});
}
