import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { type ChannelBreakdown, share } from "@/lib/ga4/metrics";

/** Sessions by default channel group — the "where did people come from" view. */
export async function Ga4ChannelTable({
	channels,
	totalSessions,
}: {
	channels: ChannelBreakdown[];
	totalSessions: number;
}) {
	const t = await getTranslations("pages.ga4.channels");
	const locale = await getLocale();
	const int = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
	const dec = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	const pct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });

	return (
		<Card>
			<CardHeader title={t("title")} />
			{channels.length === 0 ? (
				<div className="p-5">
					<EmptyState title={t("empty")} />
				</div>
			) : (
				<Table>
					<THead>
						<TH>{t("channel")}</TH>
						<TH align="right">{t("sessions")}</TH>
						<TH align="right">{t("share")}</TH>
						<TH align="right">{t("users")}</TH>
						<TH align="right">{t("conversions")}</TH>
						<TH align="right">{t("engagement")}</TH>
					</THead>
					<TBody>
						{channels.map((row) => (
							<TR key={row.channel}>
								<TD className="text-ink">{row.channel}</TD>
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
