import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { type AccountBreakdown, shareOfSpend } from "@/lib/google-ads/metrics";

/**
 * Spend per advertiser account.
 *
 * Rendered separately from campaigns because the accounts are not interchangeable:
 * one is a search campaign whose copy we write, the other a Smart campaign that
 * writes its own. A single blended row would hide which is producing what.
 */
export async function AdsAccountTable({
	accounts,
	labels,
	totalSpend,
}: {
	accounts: AccountBreakdown[];
	labels: Record<string, string>;
	totalSpend: number;
}) {
	const t = await getTranslations("pages.ads.accounts");
	const locale = await getLocale();

	const int = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
	const money = new Intl.NumberFormat(locale, {
		style: "currency",
		currency: "IDR",
		maximumFractionDigits: 0,
	});
	const pct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });

	return (
		<Card>
			<CardHeader title={t("title")} />
			{accounts.length === 0 ? (
				<div className="p-5">
					<EmptyState title={t("empty")} />
				</div>
			) : (
				<Table>
					<THead>
						<TH>{t("account")}</TH>
						<TH align="right">{t("spend")}</TH>
						<TH align="right">{t("share")}</TH>
						<TH align="right">{t("impressions")}</TH>
						<TH align="right">{t("clicks")}</TH>
						<TH align="right">{t("ctr")}</TH>
						<TH align="right">{t("cpc")}</TH>
					</THead>
					<TBody>
						{accounts.map((row) => (
							<TR key={row.customerId}>
								<TD className="text-ink">
									{labels[row.customerId] ?? row.customerId}
									<span className="block text-xs text-ink-faint font-mono">{row.customerId}</span>
								</TD>
								<TD align="right">{money.format(row.spendIdr)}</TD>
								<TD align="right" className="text-ink-muted">
									{pct.format(shareOfSpend(row.spendIdr, totalSpend))}
								</TD>
								<TD align="right">{int.format(row.impressions)}</TD>
								<TD align="right">{int.format(row.clicks)}</TD>
								<TD align="right">{pct.format(row.ctr)}</TD>
								<TD align="right">{money.format(row.cpcIdr)}</TD>
							</TR>
						))}
					</TBody>
				</Table>
			)}
		</Card>
	);
}
