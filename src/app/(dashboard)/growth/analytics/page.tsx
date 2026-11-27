import { getTranslations } from "next-intl/server";
import { RefreshButton } from "@/components/shared/RefreshButton";
import { Card, EmptyState, PageHeader, SyncStatusCard } from "@/components/ui";
import { aggregateByChannel, aggregateBySource, dailySessions, summarize } from "@/lib/ga4/metrics";
import {
	getActiveGa4Property,
	getGa4DailyRows,
	getGa4DataThrough,
	getGa4SourceRows,
	getLatestGa4Sync,
} from "@/lib/ga4/queries";
import { isRangePreset, resolveDashboardRange } from "@/lib/search-console/dates";
import { createClient } from "@/lib/supabase/server";
import { todayInJakarta } from "@/lib/utils";
import { refreshGa4Data } from "./actions";
import { Ga4ChannelTable } from "./components/Ga4ChannelTable";
import { Ga4DateRange } from "./components/Ga4DateRange";
import { Ga4SourceTable } from "./components/Ga4SourceTable";
import { Ga4SummaryCards } from "./components/Ga4SummaryCards";
import { Ga4TrendChart } from "./components/Ga4TrendChart";

/**
 * The refresh action runs a two-report sync in-request. Without this the route
 * keeps the platform default and a slow GA4 response would be cut off mid-run,
 * leaving a `running` sync row behind.
 */
export const maxDuration = 60;

export default async function AnalyticsDashboardPage({
	searchParams,
}: {
	searchParams: Promise<{ range?: string }>;
}) {
	const { range } = await searchParams;
	const preset = isRangePreset(range) ? range : "28d";
	const window = resolveDashboardRange(preset, todayInJakarta());

	const supabase = await createClient();
	const t = await getTranslations("pages.ga4");
	const property = await getActiveGa4Property(supabase);

	if (!property) {
		return (
			<div className="space-y-8">
				<PageHeader title={t("title")} />
				<Card>
					<EmptyState title={t("empty.noProperty")} hint={t("empty.noPropertyHint")} />
				</Card>
			</div>
		);
	}

	const [dailyCurrent, dailyPrevious, sourceRows, latestSync, dataThrough] = await Promise.all([
		getGa4DailyRows(supabase, property.propertyId, window.current),
		getGa4DailyRows(supabase, property.propertyId, window.previous),
		getGa4SourceRows(supabase, property.propertyId, window.current),
		getLatestGa4Sync(supabase, property.propertyId),
		getGa4DataThrough(supabase, property.propertyId),
	]);

	const current = summarize(dailyCurrent);
	const previous = summarize(dailyPrevious);
	const channels = aggregateByChannel(dailyCurrent);
	const sources = aggregateBySource(sourceRows);
	const points = dailySessions(dailyCurrent);

	// "No data" is a distinct state from "zero sessions": the sync can be healthy
	// while GA4's batch pipeline has not published the day yet. Showing 0 KPI cards
	// there would be a false report, so the empty state explains the lag instead.
	const hasData = points.length > 0;

	return (
		<div className="space-y-8">
			<PageHeader
				title={t("title")}
				subtitle={t("subtitle", { property: property.label })}
				actions={
					<div className="flex flex-wrap items-center gap-2">
						<Ga4DateRange current={preset} />
						<RefreshButton action={refreshGa4Data} namespace="pages.ga4.refresh" />
					</div>
				}
			/>

			{hasData ? (
				<>
					<Ga4SummaryCards current={current} previous={previous} />
					<Ga4TrendChart points={points} />
					<Ga4ChannelTable channels={channels} totalSessions={current.sessions} />
					<Ga4SourceTable sources={sources} totalSessions={current.sessions} />
				</>
			) : (
				<Card>
					<EmptyState
						title={t("empty.noData")}
						hint={
							dataThrough ? t("empty.noDataThrough", { date: dataThrough }) : t("empty.noDataHint")
						}
					/>
				</Card>
			)}

			<SyncStatusCard sync={latestSync} namespace="pages.ga4.sync" />
		</div>
	);
}
