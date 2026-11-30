import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { type CampaignBreakdown, percentChange } from "@/lib/google-ads/metrics";

/**
 * Spend per campaign, with a previous-period delta on spend.
 *
 * Campaigns are keyed by account + campaign id: two accounts under one manager can
 * legitimately name campaigns the same, and merging them would attribute one
 * advertiser's spend to the other.
 */
export async function AdsCampaignTable({
	campaigns,
	previous,
	labels,
}: {
	campaigns: CampaignBreakdown[];
	previous: CampaignBreakdown[];
	labels: Record<string, string>;
}) {
	const t = await getTranslations("pages.ads.campaigns");
	const locale = await getLocale();

	const int = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
	const dec = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	const money = new Intl.NumberFormat(locale, {
		style: "currency",
		currency: "IDR",
		maximumFractionDigits: 0,
	});
	const pct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
	const signedPct = new Intl.NumberFormat(locale, {
		style: "percent",
		maximumFractionDigits: 1,
		signDisplay: "exceptZero",
	});

	const previousSpend = new Map(
		previous.map((row) => [`${row.customerId}\u0000${row.campaignId}`, row.spendIdr]),
	);

	return (
		<Card>
			<CardHeader title={t("title")} />
			{campaigns.length === 0 ? (
				<div className="p-5">
					<EmptyState title={t("empty")} />
				</div>
			) : (
				<>
					<Table>
						<THead>
							<TH>{t("campaign")}</TH>
							<TH>{t("account")}</TH>
							<TH align="right">{t("spend")}</TH>
							<TH align="right">{t("vsPrevious")}</TH>
							<TH align="right">{t("impressions")}</TH>
							<TH align="right">{t("clicks")}</TH>
							<TH align="right">{t("ctr")}</TH>
							<TH align="right">{t("cpc")}</TH>
							<TH align="right">{t("allConversions")}</TH>
						</THead>
						<TBody>
							{campaigns.map((row) => {
								const change = percentChange(
									row.spendIdr,
									previousSpend.get(`${row.customerId}\u0000${row.campaignId}`) ?? 0,
								);
								return (
									<TR key={`${row.customerId}\u0000${row.campaignId}`}>
										<TD className="text-ink">{row.campaignName}</TD>
										<TD className="text-ink-muted">{labels[row.customerId] ?? row.customerId}</TD>
										<TD align="right">{money.format(row.spendIdr)}</TD>
										<TD align="right" className="text-ink-muted">
											{change === null ? t("new") : signedPct.format(change)}
										</TD>
										<TD align="right">{int.format(row.impressions)}</TD>
										<TD align="right">{int.format(row.clicks)}</TD>
										<TD align="right">{pct.format(row.ctr)}</TD>
										<TD align="right">{money.format(row.cpcIdr)}</TD>
										<TD align="right">{dec.format(row.allConversions)}</TD>
									</TR>
								);
							})}
						</TBody>
					</Table>
					<p className="border-t border-line px-5 py-3 text-xs text-ink-faint">
						{t("allConversionsHint")}
					</p>
				</>
			)}
		</Card>
	);
}
