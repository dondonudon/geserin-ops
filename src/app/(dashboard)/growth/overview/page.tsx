import { getTranslations } from "next-intl/server";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { resolveAdvisorConfig } from "@/lib/ai/advisor";
import { getLatestInsight } from "@/lib/growth/insights";
import { buildOverview, campaignEra, coverageOf } from "@/lib/growth/overview";
import { getGrowthSnapshot } from "@/lib/growth/queries";
import { advisorySignals } from "@/lib/growth/signals";
import { isRangePreset, resolveDashboardRange } from "@/lib/search-console/dates";
import { createClient } from "@/lib/supabase/server";
import { formatDate, todayInJakarta } from "@/lib/utils";
import { generateGrowthInsights } from "./actions";
import { AdvisorPanel } from "./components/AdvisorPanel";
import { FunnelDateRange } from "./components/FunnelDateRange";
import { FunnelFlow } from "./components/FunnelFlow";
import { FunnelKpis } from "./components/FunnelKpis";
import { GrowthSignals } from "./components/GrowthSignals";

/** The advisor call gets the larger budget; its own abort leaves 20 s of headroom. */
export const maxDuration = 60;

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
 *  - Derived ratios do not exist until their inputs are complete.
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

	const [current, previous, insight] = await Promise.all([
		getGrowthSnapshot(supabase, window.current),
		getGrowthSnapshot(supabase, window.previous),
		getLatestInsight(supabase, window.current),
	]);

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

	const { steps, signals } = buildOverview(current);
	const era = campaignEra(current);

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

			{era && (
				<p className="-mt-3 text-xs text-ink-faint">
					{t("campaignEra", { date: formatDate(era.startedOn), days: window.days })}
				</p>
			)}

			<FunnelFlow
				steps={steps}
				websiteLeads={{ total: current.leads.total, website: current.leads.website }}
			/>

			<GrowthSignals signals={signals} />

			<AdvisorPanel
				insight={insight}
				configured={resolveAdvisorConfig(process.env) !== null}
				canAdvise={advisorySignals(signals).length > 0}
				action={generateGrowthInsights.bind(null, preset)}
			/>
		</div>
	);
}
