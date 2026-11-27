import { getTranslations } from "next-intl/server";
import { RefreshButton } from "@/components/shared/RefreshButton";
import { Card, EmptyState, PageHeader, SyncStatusCard } from "@/components/ui";
import {
	aggregateByAccount,
	aggregateByCampaign,
	dailySpend,
	summarizeAds,
} from "@/lib/google-ads/metrics";
import {
	type AccountRunState,
	getActiveAdsCustomers,
	getAdsCampaignRows,
	getAdsDataThrough,
	getLatestAdsRunsByAccount,
	getLatestAdsSync,
} from "@/lib/google-ads/queries";
import { isRangePreset, resolveDashboardRange } from "@/lib/search-console/dates";
import { createClient } from "@/lib/supabase/server";
import { todayInJakarta } from "@/lib/utils";
import { refreshAdsData } from "./actions";
import { AdsAccountTable } from "./components/AdsAccountTable";
import { AdsCampaignTable } from "./components/AdsCampaignTable";
import { AdsDateRange } from "./components/AdsDateRange";
import { AdsSummaryCards } from "./components/AdsSummaryCards";
import { AdsTrendChart } from "./components/AdsTrendChart";

/**
 * The refresh action syncs every watched account in-request. Without this the
 * route keeps the platform default and a slow Ads response would be cut off
 * mid-run, leaving a `running` sync row behind.
 */
export const maxDuration = 60;

export default async function AdsDashboardPage({
	searchParams,
}: {
	searchParams: Promise<{ range?: string }>;
}) {
	const { range } = await searchParams;
	const preset = isRangePreset(range) ? range : "28d";
	const window = resolveDashboardRange(preset, todayInJakarta());

	const supabase = await createClient();
	const t = await getTranslations("pages.ads");
	const accounts = await getActiveAdsCustomers(supabase);

	if (accounts.length === 0) {
		return (
			<div className="space-y-8">
				<PageHeader title={t("title")} />
				<Card>
					<EmptyState title={t("empty.noAccounts")} hint={t("empty.noAccountsHint")} />
				</Card>
			</div>
		);
	}

	const customerIds = accounts.map((account) => account.customerId);
	const labels = Object.fromEntries(accounts.map((a) => [a.customerId, a.label]));

	const [currentRows, previousRows, latestSync, dataThrough, runs] = await Promise.all([
		getAdsCampaignRows(supabase, customerIds, window.current),
		getAdsCampaignRows(supabase, customerIds, window.previous),
		getLatestAdsSync(supabase, customerIds),
		getAdsDataThrough(supabase, customerIds),
		getLatestAdsRunsByAccount(supabase, customerIds),
	]);

	const current = summarizeAds(currentRows);
	const previous = summarizeAds(previousRows);
	const byAccount = aggregateByAccount(currentRows);
	const campaigns = aggregateByCampaign(currentRows);
	const points = dailySpend(currentRows);

	// "No data" is a distinct state from "zero spend", and it is not one state on
	// its own either: an account whose last run succeeded with 0 rows is dormant
	// and healthy, while one whose run failed is broken. Rendering both as calm
	// grey text would hide a failed sync behind a reassuring sentence.
	const hasData = points.length > 0;

	/**
	 * One sentence per account explaining *why* it has no rows. Each run status
	 * gets its own wording so the four states stay visually distinct.
	 */
	const accountState = (state: AccountRunState | undefined): string => {
		if (!state) return t("empty.accountNeverSynced");
		if (state.status === "failed") return t("empty.accountFailed");
		if (state.status === "skipped") return t("empty.accountSkipped");
		return t("empty.accountNoImpressions");
	};

	return (
		<div className="space-y-8">
			<PageHeader
				title={t("title")}
				subtitle={t("subtitle", { count: accounts.length })}
				actions={
					<div className="flex flex-wrap items-center gap-2">
						<AdsDateRange current={preset} />
						<RefreshButton action={refreshAdsData} namespace="pages.ads.refresh" />
					</div>
				}
			/>

			{hasData ? (
				<>
					<AdsSummaryCards current={current} previous={previous} />
					<AdsTrendChart points={points} />
					<AdsAccountTable accounts={byAccount} labels={labels} totalSpend={current.spendIdr} />
					<AdsCampaignTable
						campaigns={campaigns}
						previous={aggregateByCampaign(previousRows)}
						labels={labels}
					/>
				</>
			) : (
				<Card>
					<EmptyState
						title={t("empty.noData")}
						hint={
							dataThrough ? t("empty.noDataThrough", { date: dataThrough }) : t("empty.noDataHint")
						}
					/>
					<ul className="px-6 pb-6 space-y-1.5 text-sm">
						{accounts.map((account) => (
							<li key={account.customerId} className="flex gap-2">
								<span aria-hidden className="text-ink-faint">
									•
								</span>
								<span>
									<span className="text-ink font-medium">{account.label}</span>
									<span className="text-ink-muted">
										{" — "}
										{accountState(runs[account.customerId])}
									</span>
								</span>
							</li>
						))}
					</ul>
				</Card>
			)}

			<SyncStatusCard sync={latestSync} namespace="pages.ads.sync" />
		</div>
	);
}
