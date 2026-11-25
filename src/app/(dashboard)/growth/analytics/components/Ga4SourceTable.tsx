import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { type SourceBreakdown, share } from "@/lib/ga4/metrics";

/**
 * Sessions by source/medium.
 *
 * This is the table GA4's free UI makes painful — the reason dataset B exists in
 * migration 018 at all. Same weighting rule as everywhere else: the engagement
 * rate is sessions-weighted, never a mean of daily rates.
 */
export async function Ga4SourceTable({
	sources,
	totalSessions,
	limit = 15,
}: {
	sources: SourceBreakdown[];
	totalSessions: number;
	limit?: number;
}) {
	const t = await getTranslations("pages.ga4.sources");
	const locale = await getLocale();
	const int = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
	const dec = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	const pct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });

	const visible = sources.slice(0, limit);

	return (
		<Card>
			<CardHeader
				title={t("title")}
				action={
					sources.length > visible.length ? (
						<span className="text-xs text-ink-muted">
							{t("showing", { shown: visible.length, total: sources.length })}
						</span>
					) : undefined
				}
			/>
			{visible.length === 0 ? (
				<div className="p-5">
					<EmptyState title={t("empty")} />
				</div>
			) : (
				<Table>
					<THead>
						<TH>{t("source")}</TH>
						<TH>{t("medium")}</TH>
						<TH align="right">{t("sessions")}</TH>
						<TH align="right">{t("share")}</TH>
						<TH align="right">{t("users")}</TH>
						<TH align="right">{t("conversions")}</TH>
						<TH align="right">{t("engagement")}</TH>
					</THead>
					<TBody>
						{visible.map((row) => (
							<TR key={`${row.source}\u0000${row.medium}`}>
								<TD className="text-ink max-w-[16rem] truncate" title={row.source}>
									{row.source}
								</TD>
								<TD className="text-ink-muted">{row.medium}</TD>
								<TD align="right">{int.format(row.sessions)}</TD>
								<TD align="right" className="text-ink-muted">
									{pct.format(share(row.sessions, totalSessions))}
								</TD>
								<TD align="right">{int.format(row.activeUsers)}</TD>
								<TD align="right">{dec.format(row.conversions)}</TD>
								<TD align="right">{pct.format(row.engagementRate)}</TD>
							</TR>
						))}
					</TBody>
				</Table>
			)}
		</Card>
	);
}
