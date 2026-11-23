import { Banknote, Briefcase, Percent, TrendingUp } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { PrintButton } from "@/components/reports/PrintButton";
import { ReportPrintHeader } from "@/components/reports/ReportPrintHeader";
import { YearlyPnlTable } from "@/components/reports/YearlyPnlTable";
import { YearlyProfitChart } from "@/components/reports/YearlyProfitChart";
import { YearPicker } from "@/components/reports/YearPicker";
import {
	Card,
	CardHeader,
	PageHeader,
	Stat,
	Table,
	TBody,
	TD,
	TH,
	THead,
	TR,
} from "@/components/ui";
import { formatReportStamp, parseYear } from "@/lib/month";
import { aggregatePnl, buildPnlForMonth, monthsOfYear } from "@/lib/pnl";
import { fetchPnlSource } from "@/lib/reporting-data";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, todayInJakarta } from "@/lib/utils";

/** Year-over-year change, or null when there is no prior figure to compare against. */
function growth(current: number, prior: number): number | null {
	if (prior <= 0) return null;
	return Math.round(((current - prior) / prior) * 100);
}

/**
 * Yearly report — the twelve months of a calendar year on the same accrual basis
 * as the monthly P&L, plus a year-over-year comparison against the year before.
 *
 * Future months inside the selected year recognise nothing (a job only counts
 * once it has moved), which is why they render de-emphasised rather than as losses.
 */
export default async function YearlyReportPage({
	searchParams,
}: {
	searchParams: Promise<{ year?: string }>;
}) {
	const { year: rawYear } = await searchParams;
	const year = parseYear(rawYear);
	const priorYear = year - 1;

	const months = monthsOfYear(year);
	const priorMonths = monthsOfYear(priorYear);
	const asOf = todayInJakarta();

	const supabase = await createClient();
	const t = await getTranslations("pages.reports.yearly");
	const tRoot = await getTranslations("pages.reports");
	const locale = await getLocale();

	// One fetch covers both years, so this year and last year are drawn from the
	// same rows and a job can't appear twice or go missing between them.
	const { source, error } = await fetchPnlSource(supabase, {
		start: `${priorYear}-01-01`,
		end: `${year + 1}-01-01`,
	});

	const monthly = months.map((month) => buildPnlForMonth(source, month, asOf));
	const total = aggregatePnl(String(year), monthly);
	const priorTotal = aggregatePnl(
		String(priorYear),
		priorMonths.map((month) => buildPnlForMonth(source, month, asOf)),
	);

	const monthFormatter = new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
		month: "long",
	});
	const monthLabels = months.map((month) =>
		monthFormatter.format(new Date(`${month}-01T00:00:00`)),
	);

	const currentMonth = asOf.slice(0, 7);
	const chartData = monthly.map((month) => ({
		month: month.period,
		revenue: month.revenue,
		expenses: month.totalCost,
		profit: month.operatingProfit,
		isFuture: month.period > currentMonth,
		isSelected: month.period === currentMonth,
	}));

	const deltaSub = (current: number, prior: number) => {
		const change = growth(current, prior);
		if (change === null) return t("noPrior", { year: priorYear });
		return t("vsPrior", {
			delta: `${change >= 0 ? "+" : ""}${change}%`,
			year: priorYear,
		});
	};

	const comparison: Array<{ key: string; label: string; current: number; prior: number }> = [
		{
			key: "revenue",
			label: t("revenue"),
			current: total.revenue,
			prior: priorTotal.revenue,
		},
		{
			key: "gross",
			label: t("grossProfit"),
			current: total.grossProfit,
			prior: priorTotal.grossProfit,
		},
		{
			key: "opex",
			label: t("opex"),
			current: total.opexTotal,
			prior: priorTotal.opexTotal,
		},
		{
			key: "operating",
			label: t("operatingProfit"),
			current: total.operatingProfit,
			prior: priorTotal.operatingProfit,
		},
	];

	const marginChange =
		total.operatingMargin === null || priorTotal.operatingMargin === null
			? null
			: total.operatingMargin - priorTotal.operatingMargin;

	return (
		<div className="space-y-6">
			<PageHeader
				title={t("title")}
				subtitle={t("subtitle", { year })}
				actions={
					<div className="flex items-center gap-2">
						<YearPicker value={year} />
						<PrintButton filename={`yearly-${year}`} />
					</div>
				}
			/>

			{/* Paper has no year picker, so the period travels with the document. */}
			<ReportPrintHeader
				title={t("title")}
				meta={[
					`${tRoot("periodLabel")}: ${year}`,
					tRoot("generated", { date: formatReportStamp(locale) }),
				]}
			/>

			{error ? (
				<Card className="p-5">
					<p className="text-sm text-danger-text">{t("error", { message: error })}</p>
				</Card>
			) : (
				<>
					<section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
						<Stat
							icon={<Banknote size={16} />}
							label={t("revenue")}
							value={formatRupiah(total.revenue)}
							sub={deltaSub(total.revenue, priorTotal.revenue)}
							tone="info"
						/>
						<Stat
							icon={<TrendingUp size={16} />}
							label={t("operatingProfit")}
							value={formatRupiah(total.operatingProfit)}
							sub={deltaSub(total.operatingProfit, priorTotal.operatingProfit)}
							tone={total.operatingProfit >= 0 ? "positive" : "danger"}
						/>
						<Stat
							icon={<Percent size={16} />}
							label={t("margin")}
							value={total.operatingMargin === null ? "—" : `${total.operatingMargin}%`}
							sub={
								marginChange === null
									? t("noPrior", { year: priorYear })
									: t("marginDelta", { delta: marginChange })
							}
							tone="pending"
						/>
						<Stat
							icon={<Briefcase size={16} />}
							label={t("jobs")}
							value={String(total.jobCount)}
							sub={deltaSub(total.jobCount, priorTotal.jobCount)}
							tone="neutral"
						/>
					</section>

					<Card>
						<CardHeader title={t("tableTitle", { year })} />
						<div className="p-5">
							<YearlyPnlTable
								months={monthly}
								total={total}
								labels={monthLabels}
								currentMonth={currentMonth}
							/>
						</div>
					</Card>

					<div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
						<YearlyProfitChart data={chartData} year={year} />

						<Card>
							<CardHeader title={t("yoyTitle", { year: priorYear })} />
							<div className="p-5">
								<Table>
									<THead>
										<TH>{t("line")}</TH>
										<TH align="right">{year}</TH>
										<TH align="right">{priorYear}</TH>
										<TH align="right">{t("change")}</TH>
									</THead>
									<TBody>
										{comparison.map((row) => {
											const change = growth(row.current, row.prior);
											return (
												<TR key={row.key}>
													<TD className="py-2">{row.label}</TD>
													<TD align="right" className="py-2">
														{formatRupiah(row.current)}
													</TD>
													<TD align="right" className="py-2 text-ink-muted">
														{formatRupiah(row.prior)}
													</TD>
													<TD
														align="right"
														className={`py-2 ${change === null ? "text-ink-faint" : change >= 0 ? "text-success" : "text-danger"}`}
													>
														{change === null ? "—" : `${change >= 0 ? "+" : ""}${change}%`}
													</TD>
												</TR>
											);
										})}
										<TR>
											<TD className="py-2">{t("margin")}</TD>
											<TD align="right" className="py-2">
												{total.operatingMargin === null ? "—" : `${total.operatingMargin}%`}
											</TD>
											<TD align="right" className="py-2 text-ink-muted">
												{priorTotal.operatingMargin === null
													? "—"
													: `${priorTotal.operatingMargin}%`}
											</TD>
											<TD align="right" className="py-2">
												{marginChange === null
													? "—"
													: `${marginChange >= 0 ? "+" : ""}${marginChange}pp`}
											</TD>
										</TR>
									</TBody>
								</Table>
							</div>
						</Card>
					</div>

					<Card className="p-5">
						<ul className="space-y-2 text-xs text-ink-muted">
							<li className="flex gap-2">
								<span className="text-ink-faint" aria-hidden="true">
									•
								</span>
								<span>{t("notes.basis")}</span>
							</li>
							<li className="flex gap-2">
								<span className="text-ink-faint" aria-hidden="true">
									•
								</span>
								<span>{t("notes.scope")}</span>
							</li>
						</ul>
					</Card>
				</>
			)}
		</div>
	);
}
