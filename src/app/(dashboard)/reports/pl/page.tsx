import { getLocale, getTranslations } from "next-intl/server";
import { PnlTable } from "@/components/reports/PnlTable";
import { PrintButton } from "@/components/reports/PrintButton";
import { ReportPrintHeader } from "@/components/reports/ReportPrintHeader";
import { Card, CardHeader, MonthPicker, PageHeader } from "@/components/ui";
import { formatMonthLabel, formatReportStamp, parseMonth } from "@/lib/month";
import { buildPnlForMonth } from "@/lib/pnl";
import {
	fetchPnlSource,
	previousMonth,
	priorYearMonth,
	windowForMonths,
} from "@/lib/reporting-data";
import { createClient } from "@/lib/supabase/server";
import { todayInJakarta } from "@/lib/utils";

/**
 * Profit & loss — a comparative income statement for one month, with the prior
 * month and the same month last year alongside it.
 *
 * One window fetch feeds all three columns, so they can never disagree about a
 * job. Basis is documented in src/lib/pnl.ts.
 */
export default async function PnlPage({
	searchParams,
}: {
	searchParams: Promise<{ month?: string }>;
}) {
	const { month: rawMonth } = await searchParams;
	const selectedMonth = parseMonth(rawMonth);
	const previous = previousMonth(selectedMonth);
	const lastYear = priorYearMonth(selectedMonth);
	const periods = [selectedMonth, previous, lastYear];

	const supabase = await createClient();
	const t = await getTranslations("pages.reports.pnl");
	const tRoot = await getTranslations("pages.reports");
	const locale = await getLocale();

	const { source, error } = await fetchPnlSource(supabase, windowForMonths(periods));

	// Recognition cutoff: a job only counts once its move has happened.
	const asOf = todayInJakarta();
	const statements = periods.map((period) => buildPnlForMonth(source, period, asOf));
	const labels = periods.map((period) => formatMonthLabel(period, locale));

	// The current month keeps moving — expenses lag the work, so the figures are
	// provisional until the month closes.
	const isProvisional = selectedMonth >= asOf.slice(0, 7);

	return (
		<div className="space-y-6">
			<PageHeader
				title={t("title")}
				subtitle={t("subtitle")}
				actions={
					<div className="flex items-center gap-2">
						<MonthPicker value={selectedMonth} />
						<PrintButton filename={`pnl-${selectedMonth}`} />
					</div>
				}
			/>

			{/* Paper has no month picker, so the period travels with the document. */}
			<ReportPrintHeader
				title={t("title")}
				meta={[
					`${tRoot("periodLabel")}: ${labels[0]}`,
					tRoot("generated", { date: formatReportStamp(locale) }),
				]}
			/>

			{error ? (
				<Card className="p-5">
					<p className="text-sm text-danger-text">{t("error", { message: error })}</p>
				</Card>
			) : (
				<>
					<Card>
						<CardHeader title={t("tableTitle")} />
						<div className="p-5">
							<PnlTable statements={statements} labels={labels} />
						</div>
					</Card>

					<Card className="p-5">
						<ul className="space-y-2 text-xs text-ink-muted">
							{isProvisional && (
								<li className="flex gap-2">
									<span className="text-warning-text" aria-hidden="true">
										•
									</span>
									<span>{t("notes.provisional")}</span>
								</li>
							)}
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
