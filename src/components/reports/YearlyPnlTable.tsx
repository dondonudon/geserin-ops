"use client";

import { useTranslations } from "next-intl";
import { Money, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import type { PnlStatement } from "@/lib/pnl";
import { cn } from "@/lib/utils";

/**
 * Twelve monthly P&L summaries for one year, with a totals row. Months after
 * `currentMonth` are de-emphasised — they have no recognised revenue yet, and
 * showing them at full strength reads as "we lost money" instead of "not yet".
 */
export function YearlyPnlTable({
	months,
	total,
	labels,
	currentMonth,
}: {
	months: PnlStatement[];
	/** Aggregated statement for the whole year. */
	total: PnlStatement;
	/** Localized month names, aligned with `months`. */
	labels: string[];
	currentMonth: string;
}) {
	const t = useTranslations("pages.reports.yearly");

	const marginCell = (value: number | null) =>
		value === null ? (
			<span className="text-ink-faint">—</span>
		) : (
			<span className={value >= 0 ? "text-success" : "text-danger"}>{value}%</span>
		);

	return (
		<Table>
			<THead>
				<TH>{t("month")}</TH>
				<TH align="right">{t("revenue")}</TH>
				<TH align="right">{t("directCost")}</TH>
				<TH align="right">{t("grossProfit")}</TH>
				<TH align="right">{t("opex")}</TH>
				<TH align="right">{t("operatingProfit")}</TH>
				<TH align="right">{t("margin")}</TH>
			</THead>
			<TBody>
				{months.map((month, i) => {
					const isFuture = month.period > currentMonth;
					const isCurrent = month.period === currentMonth;
					return (
						<TR key={month.period} className={cn(isFuture && "opacity-45")}>
							<TD className={cn("py-2", isCurrent && "font-semibold text-primary-text")}>
								{labels[i]}
							</TD>
							<TD align="right" className="py-2">
								<Money value={month.revenue} />
							</TD>
							<TD align="right" className="py-2">
								<Money value={month.directTotal} tone="danger" />
							</TD>
							<TD align="right" className="py-2">
								<Money
									value={month.grossProfit}
									tone={month.grossProfit < 0 ? "danger" : "default"}
								/>
							</TD>
							<TD align="right" className="py-2">
								<Money value={month.opexTotal} tone="danger" />
							</TD>
							<TD align="right" className="py-2">
								<Money
									value={month.operatingProfit}
									tone={month.operatingProfit >= 0 ? "positive" : "danger"}
									className="font-medium"
								/>
							</TD>
							<TD align="right" className="py-2 text-xs">
								{marginCell(month.operatingMargin)}
							</TD>
						</TR>
					);
				})}
				<TR className="border-t-2 border-line-strong bg-subtle">
					<TD className="py-2 font-bold">{t("total")}</TD>
					<TD align="right" className="py-2 font-bold">
						<Money value={total.revenue} />
					</TD>
					<TD align="right" className="py-2 font-bold">
						<Money value={total.directTotal} tone="danger" />
					</TD>
					<TD align="right" className="py-2 font-bold">
						<Money value={total.grossProfit} tone={total.grossProfit < 0 ? "danger" : "default"} />
					</TD>
					<TD align="right" className="py-2 font-bold">
						<Money value={total.opexTotal} tone="danger" />
					</TD>
					<TD align="right" className="py-2 font-bold">
						<Money
							value={total.operatingProfit}
							tone={total.operatingProfit >= 0 ? "positive" : "danger"}
						/>
					</TD>
					<TD align="right" className="py-2 text-xs font-bold">
						{marginCell(total.operatingMargin)}
					</TD>
				</TR>
			</TBody>
		</Table>
	);
}
