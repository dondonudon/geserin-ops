import {
	buildFunnel,
	combineCoverage,
	type FunnelStep,
	type SourceCoverage,
	sourceCoverage,
} from "./funnel";
import type { GrowthSnapshot } from "./queries";
import {
	missingDataSignals,
	orderSignals,
	type Signal,
	spendWithoutReturnSignal,
	unattributedLeadsSignal,
} from "./signals";

/**
 * Assembly of the overview's three outputs — coverage, funnel, signals — from one
 * snapshot.
 *
 * Shared by the page and the advisor action so the advice and the screen can never
 * disagree about what the numbers are, or about which findings exist. Duplicating
 * this in the action would be exactly the drift that makes an "AI insight" say
 * something the dashboard above it contradicts.
 */

/** Every source the overview reads is present here; only the data may be missing. */
export type PeriodCoverage = Record<"gsc" | "ads" | "ga4" | "leads" | "jobs", SourceCoverage>;

export function coverageOf(snapshot: GrowthSnapshot): PeriodCoverage {
	return {
		gsc: sourceCoverage("gsc", snapshot.gsc.dataFrom, snapshot.window),
		ads: sourceCoverage("ads", snapshot.ads.dataFrom, snapshot.window),
		ga4: sourceCoverage("ga4", snapshot.ga4.dataFrom, snapshot.window),
		leads: sourceCoverage("leads", snapshot.leads.dataFrom, snapshot.window),
		jobs: sourceCoverage("jobs", snapshot.jobs.dataFrom, snapshot.window),
	};
}

/**
 * The six visible stages across three chains.
 *
 * Organic and paid impressions share a unit but not a source, so their total is
 * only as complete as the weaker of the two — hence `combineCoverage`, not a sum
 * of ratios.
 */
export function buildFunnelSteps(snapshot: GrowthSnapshot, coverage: PeriodCoverage): FunnelStep[] {
	const searchCoverage = combineCoverage([coverage.gsc, coverage.ads]);

	return buildFunnel([
		{
			key: "impressions",
			chain: "search",
			kind: "count",
			value: snapshot.gsc.impressions + snapshot.ads.impressions,
			coverage: searchCoverage,
		},
		{
			key: "clicks",
			chain: "search",
			kind: "count",
			value: snapshot.gsc.clicks + snapshot.ads.clicks,
			coverage: searchCoverage,
		},
		{
			key: "sessions",
			chain: "site",
			kind: "count",
			value: snapshot.ga4.sessions,
			coverage: coverage.ga4,
		},
		{
			key: "site_leads",
			chain: "site",
			kind: "count",
			value: snapshot.ga4.conversions,
			coverage: coverage.ga4,
		},
		{
			key: "leads",
			chain: "business",
			kind: "count",
			value: snapshot.leads.total,
			coverage: coverage.leads,
		},
		{
			key: "jobs",
			chain: "business",
			kind: "count",
			value: snapshot.jobs.delivered,
			coverage: coverage.jobs,
		},
		{
			key: "revenue",
			chain: "business",
			kind: "money",
			value: snapshot.jobs.revenueIdr,
			coverage: coverage.jobs,
		},
	]);
}

export function buildSignals(snapshot: GrowthSnapshot, coverage: PeriodCoverage): Signal[] {
	return orderSignals(
		[
			...missingDataSignals(Object.values(coverage)),
			spendWithoutReturnSignal({
				spendIdr: snapshot.ads.spendIdr,
				conversions: snapshot.ads.conversions,
				coverage: coverage.ads,
			}),
			unattributedLeadsSignal({
				totalLeads: snapshot.leads.total,
				websiteLeads: snapshot.leads.website,
			}),
		].filter((signal): signal is Signal => signal !== null),
	);
}

export function buildOverview(snapshot: GrowthSnapshot) {
	const coverage = coverageOf(snapshot);
	return {
		coverage,
		steps: buildFunnelSteps(snapshot, coverage),
		signals: buildSignals(snapshot, coverage),
	};
}

/** Context numbers handed to the advisor so it can size a finding without inventing one. */
export function advisorContext(snapshot: GrowthSnapshot): Record<string, string | number> {
	return {
		ads_spend_idr: snapshot.ads.spendIdr,
		ads_clicks: snapshot.ads.clicks,
		ads_impressions: snapshot.ads.impressions,
		ads_conversions: snapshot.ads.conversions,
		ga4_sessions: snapshot.ga4.sessions,
		leads_total: snapshot.leads.total,
		leads_from_website: snapshot.leads.website,
		jobs_delivered: snapshot.jobs.delivered,
		revenue_idr: snapshot.jobs.revenueIdr,
	};
}
