import { getTranslations } from "next-intl/server";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import {
	buildFunnel,
	combineCoverage,
	type SourceCoverage,
	sourceCoverage,
} from "@/lib/growth/funnel";
import { type GrowthSnapshot, getGrowthSnapshot } from "@/lib/growth/queries";
import {
	missingDataSignals,
	orderSignals,
	type Signal,
	spendWithoutReturnSignal,
	unattributedLeadsSignal,
} from "@/lib/growth/signals";
import { isRangePreset, resolveDashboardRange } from "@/lib/search-console/dates";
import { createClient } from "@/lib/supabase/server";
import { todayInJakarta } from "@/lib/utils";
import { FunnelDateRange } from "./components/FunnelDateRange";
import { FunnelFlow } from "./components/FunnelFlow";
import { FunnelKpis } from "./components/FunnelKpis";
import { GrowthSignals } from "./components/GrowthSignals";

/** Every source the page reads is present here; only the data may be missing. */
type PeriodCoverage = Record<"gsc" | "ads" | "ga4" | "leads" | "jobs", SourceCoverage>;

/**
 * Growth overview — the page that joins Google marketing data with the business.
 *
 * Its honesty rules live in `lib/growth/funnel.ts` and are the reason this is not
 * a six-bar chart:
 *
 *  - Stages come from five sources with different histories, so a stage is only
 *    plotted when its source covers the window. Otherwise it renders as a gap.
 *  - Conversions are computed only inside a chain (search, site, business).
 *    Across a chain the page states the break in words.
 *  - Derived ratios do not exist until their inputs are complete — cost per lead
 *    from one day of spend is worse than a dash, because it looks like a result.
 *
 * Period totals, never per-user attribution. The note under the header says so,
 * because this is the one page a reader is most likely to over-read.
 */
export default async function GrowthOverviewPage({
	searchParams,
}: {
	searchParams: Promise<{ range?: string }>;
}) {
	const { range } = await searchParams;
	const preset = isRangePreset(range) ? range : "28d";
	const window = resolveDashboardRange(preset, todayInJakarta());

	const supabase = await createClient();
	const t = await getTranslations("pages.growthOverview");

	const [current, previous] = await Promise.all([
		getGrowthSnapshot(supabase, window.current),
		getGrowthSnapshot(supabase, window.previous),
	]);

	const coverageOf = (snapshot: GrowthSnapshot): PeriodCoverage => ({
		gsc: sourceCoverage("gsc", snapshot.gsc.dataFrom, snapshot.window),
		ads: sourceCoverage("ads", snapshot.ads.dataFrom, snapshot.window),
		ga4: sourceCoverage("ga4", snapshot.ga4.dataFrom, snapshot.window),
		leads: sourceCoverage("leads", snapshot.leads.dataFrom, snapshot.window),
		jobs: sourceCoverage("jobs", snapshot.jobs.dataFrom, snapshot.window),
	});

	const coverage = coverageOf(current);
	const previousCoverage = coverageOf(previous);

	// Nothing has ever reported: the page has no funnel to draw, only a setup hint.
	if (!Object.values(coverage).some((source) => source.dataFrom !== null)) {
		return (
			<div className="space-y-8">
				<PageHeader title={t("title")} />
				<Card>
					<EmptyState title={t("empty.noSources")} hint={t("empty.noSourcesHint")} />
				</Card>
			</div>
		);
	}

	// Organic and paid impressions are the same unit but not the same source; the
	// total is only as complete as the weaker of the two.
	const searchCoverage = combineCoverage([coverage.gsc, coverage.ads]);

	const steps = buildFunnel([
		{
			key: "impressions",
			chain: "search",
			kind: "count",
			value: current.gsc.impressions + current.ads.impressions,
			coverage: searchCoverage,
		},
		{
			key: "clicks",
			chain: "search",
			kind: "count",
			value: current.gsc.clicks + current.ads.clicks,
			coverage: searchCoverage,
		},
		{
			key: "sessions",
			chain: "site",
			kind: "count",
			value: current.ga4.sessions,
			coverage: coverage.ga4,
		},
		{
			key: "site_leads",
			chain: "site",
			kind: "count",
			value: current.ga4.conversions,
			coverage: coverage.ga4,
		},
		{
			key: "leads",
			chain: "business",
			kind: "count",
			value: current.leads.total,
			coverage: coverage.leads,
		},
		{
			key: "jobs",
			chain: "business",
			kind: "count",
			value: current.jobs.delivered,
			coverage: coverage.jobs,
		},
		{
			key: "revenue",
			chain: "business",
			kind: "money",
			value: current.jobs.revenueIdr,
			coverage: coverage.jobs,
		},
	]);

	const signals = orderSignals(
		[
			...missingDataSignals(Object.values(coverage)),
			spendWithoutReturnSignal({
				spendIdr: current.ads.spendIdr,
				conversions: current.ads.conversions,
				coverage: coverage.ads,
			}),
			unattributedLeadsSignal({
				totalLeads: current.leads.total,
				websiteLeads: current.leads.website,
			}),
		].filter((signal): signal is Signal => signal !== null),
	);

	return (
		<div className="space-y-6">
			<PageHeader
				title={t("title")}
				subtitle={t("subtitle")}
				actions={<FunnelDateRange current={preset} />}
			/>

			<p className="-mt-3 text-xs text-ink-faint">{t("disclaimer")}</p>

			<FunnelKpis
				current={current}
				previous={previous}
				coverage={coverage}
				previousCoverage={previousCoverage}
			/>

			<FunnelFlow
				steps={steps}
				websiteLeads={{ total: current.leads.total, website: current.leads.website }}
			/>

			<GrowthSignals signals={signals} />
		</div>
	);
}
