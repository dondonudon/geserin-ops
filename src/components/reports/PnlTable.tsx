"use client";

import { useTranslations } from "next-intl";
import { Money, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import {
	categoryKeyByValue,
	JOB_EXPENSE_CATEGORIES,
	OPERATIONAL_EXPENSE_CATEGORIES,
} from "@/lib/expenseCategories";
import { type PnlLine, type PnlStatement, UNALLOCATED } from "@/lib/pnl";

/**
 * Comparative income statement: one column per period, one line per category.
 *
 * Category rows are the UNION across columns (ordered by combined size), so the
 * rows line up even when a category only appears in one month — a category with
 * nothing in a column renders "—" rather than shifting the layout.
 */
const CATEGORY_KEY: Record<string, string> = {
	...categoryKeyByValue(JOB_EXPENSE_CATEGORIES),
	...categoryKeyByValue(OPERATIONAL_EXPENSE_CATEGORIES),
};

function amountOf(lines: PnlLine[], category: string): number {
	return lines.find((l) => l.category === category)?.amount ?? 0;
}

function unionCategories(lists: PnlLine[][]): string[] {
	const totals = new Map<string, number>();
	for (const lines of lists) {
		for (const line of lines) {
			totals.set(line.category, (totals.get(line.category) ?? 0) + line.amount);
		}
	}
	return Array.from(totals.entries())
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.map(([category]) => category);
}

/** Labour-only styling for a statement line; amounts still do the talking. */
const line = "text-xs text-ink-muted";
const cell = "py-2";

export function PnlTable({
	statements,
	labels,
}: {
	/** One statement per column, in display order. */
	statements: PnlStatement[];
	/** Column headings, aligned with `statements`. */
	labels: string[];
}) {
	const t = useTranslations("pages.reports.pnl");
	const tExpenseCat = useTranslations("entity.expenseCategory");

	// Historical rows may hold a category outside today's vocabulary; fall back to
	// the raw stored value rather than inventing a label.
	const categoryLabel = (category: string) => {
		if (category === UNALLOCATED) return t("unallocated");
		const key = CATEGORY_KEY[category];
		if (key && tExpenseCat.has(key as never)) return tExpenseCat(key as never);
		return category;
	};

	const jobCategories = unionCategories(statements.map((s) => s.directCosts));
	const opCategories = unionCategories(statements.map((s) => s.opex));

	const money = (value: number, tone: "default" | "danger" | "auto" = "default") => {
		if (value === 0) return <span className="text-ink-faint">—</span>;
		const resolved = tone === "auto" ? (value < 0 ? "danger" : "positive") : tone;
		return <Money value={value} tone={resolved} />;
	};

	const pct = (value: number | null) =>
		value === null ? (
			<span className="text-ink-faint">—</span>
		) : (
			<span className={value >= 0 ? "text-success" : "text-danger"}>{value}%</span>
		);

	const columns = (render: (s: PnlStatement, i: number) => React.ReactNode) =>
		statements.map((s, i) => (
			<TD key={labels[i] ?? i} align="right" className={cell}>
				{render(s, i)}
			</TD>
		));

	return (
		<Table>
			<THead>
				<TH>{t("period")}</TH>
				{labels.map((label) => (
					<TH key={label} align="right">
						{label}
					</TH>
				))}
			</THead>
			<TBody>
				{/* Revenue ------------------------------------------------------- */}
				<TR>
					<TD className="py-2 font-semibold">{t("revenue")}</TD>
					{columns((s) => (
						<span className="font-semibold">{money(s.revenue)}</span>
					))}
				</TR>
				<TR>
					<TD className={`${cell} pl-8 ${line}`}>{t("jobs")}</TD>
					{columns((s) => (
						<span className="tabular-nums text-ink-muted">{s.jobCount}</span>
					))}
				</TR>

				{/* Direct job costs (COGS) --------------------------------------- */}
				<TR>
					<TD className={`${cell} font-medium`}>{t("directCosts")}</TD>
					{columns((s) => (
						<span className="font-medium">{money(s.directTotal, "danger")}</span>
					))}
				</TR>
				{jobCategories.map((category) => (
					<TR key={`job-${category}`}>
						<TD className={`${cell} pl-8 ${line}`}>{categoryLabel(category)}</TD>
						{columns((s) => money(amountOf(s.directCosts, category), "danger"))}
					</TR>
				))}

				{/* Gross profit --------------------------------------------------- */}
				<TR className="bg-subtle">
					<TD className={`${cell} font-semibold`}>{t("grossProfit")}</TD>
					{columns((s) => (
						<span className="font-semibold">{money(s.grossProfit, "auto")}</span>
					))}
				</TR>
				<TR>
					<TD className={`${cell} pl-8 ${line}`}>{t("grossMargin")}</TD>
					{columns((s) => (
						<span className="text-xs">{pct(s.grossMargin)}</span>
					))}
				</TR>

				{/* Operating expenses --------------------------------------------- */}
				<TR>
					<TD className={`${cell} font-medium`}>{t("opex")}</TD>
					{columns((s) => (
						<span className="font-medium">{money(s.opexTotal, "danger")}</span>
					))}
				</TR>
				{opCategories.map((category) => (
					<TR key={`op-${category}`}>
						<TD className={`${cell} pl-8 ${line}`}>{categoryLabel(category)}</TD>
						{columns((s) => money(amountOf(s.opex, category), "danger"))}
					</TR>
				))}

				{/* Total costs ---------------------------------------------------- */}
				<TR>
					<TD className={`${cell} text-ink-muted`}>{t("totalCost")}</TD>
					{columns((s) => (
						<span className="text-ink-muted">{money(s.totalCost, "danger")}</span>
					))}
				</TR>

				{/* Operating profit — the bottom line ------------------------------ */}
				<TR className="border-t-2 border-line-strong">
					<TD className={`${cell} font-bold`}>{t("operatingProfit")}</TD>
					{columns((s) => (
						<span className="text-base font-bold">{money(s.operatingProfit, "auto")}</span>
					))}
				</TR>
				<TR>
					<TD className={`${cell} pl-8 ${line}`}>{t("operatingMargin")}</TD>
					{columns((s) => (
						<span className="text-xs">{pct(s.operatingMargin)}</span>
					))}
				</TR>
			</TBody>
		</Table>
	);
}
