// P&L (income statement) model — the shape behind /reports/pl and /reports/yearly.
//
// BASIS. This is an accrual P&L on the same basis as /money and /reports:
//   • Revenue and direct cost accrue to the job's `move_date` month, once the move
//     has happened (move_date <= asOf). A job is the unit of recognition — its
//     revenue AND its whole job-expense total land in that one month.
//   • Operational overhead accrues to the month it was incurred (`incurred_at`),
//     because it has no job to attach to.
//
// Why job expenses are attributed BY JOB and not by `incurred_at`: the single
// source of truth, `job_profit_summary.actual_spend`, sums ALL of a job's
// `expense_type = 'job'` rows regardless of date. If we bucketed those rows by
// incurred_at instead, a cost booked a week before the move would land in the
// previous month and the statement's category lines would not add up to the
// gross-profit line. Attaching each job's whole cost to its revenue month is both
// the reconciliation-safe choice and the correct treatment (cost follows the
// revenue it produced).
//
// There is NO tax, interest, depreciation or other income anywhere in this system
// — so the statement ends at operating profit. Do not add a "net profit" line that
// implies those were considered. Any balance-sheet-grade figure (cash, assets,
// liabilities, equity) is out of reach until the account register exists; see
// docs/ (planned). This module must never invent one.

import { type JobProfitRow, summarizeProfit } from "@/lib/profit";

/** A raw `expenses` row, narrowed to what the statement needs. */
export interface PnlExpenseRow {
	category: string | null;
	amount: number | null;
}

/** A job-expense row, tagged with the job it belongs to. */
export interface PnlJobExpenseRow extends PnlExpenseRow {
	job_id: string;
}

/** A job as the statement sees it — only the fields used for recognition. */
export interface PnlJobRow {
	id: string;
	move_date: string | null;
}

/** Operational (non-job) expense, bucketed by the month it was incurred. */
export interface PnlOperationalExpenseRow extends PnlExpenseRow {
	incurred_at: string | null;
}

/** One line of a statement section (a category). */
export interface PnlLine {
	category: string;
	amount: number;
}

/**
 * Category key used for the residual line. Present only when the category rows
 * do not sum to the authoritative total — i.e. the source fetch was truncated.
 * Surfacing it keeps the statement internally consistent instead of silently
 * under-reporting cost.
 */
export const UNALLOCATED = "__unallocated__";

export interface PnlStatement {
	/** "YYYY-MM" for a month, "YYYY" for a yearly total. */
	period: string;
	/** Recognised jobs (the unit of revenue recognition). */
	jobCount: number;
	revenue: number;
	/** Direct job costs (COGS), grouped by category. Sums to `directTotal`. */
	directCosts: PnlLine[];
	directTotal: number;
	grossProfit: number;
	grossMargin: number | null;
	/** Operational overhead, grouped by category. Sums to `opexTotal`. */
	opex: PnlLine[];
	opexTotal: number;
	operatingProfit: number;
	operatingMargin: number | null;
	/** directTotal + opexTotal. */
	totalCost: number;
}

/** Everything the statement needs, fetched once for a date window. */
export interface PnlSourceData {
	/** Jobs already filtered to non-cancelled, `move_date` within the window. */
	jobs: PnlJobRow[];
	profitRows: JobProfitRow[];
	jobExpenses: PnlJobExpenseRow[];
	operationalExpenses: PnlOperationalExpenseRow[];
}

/** A job recognises its revenue in the month of its move, once the move has happened. */
export function isRecognized(moveDate: string | null | undefined, asOf: string): boolean {
	if (!moveDate) return false;
	return moveDate <= asOf;
}

/** "YYYY-MM-DD" -> "YYYY-MM". */
export function monthOf(date: string): string {
	return date.slice(0, 7);
}

function sumAmounts(rows: PnlExpenseRow[]): number {
	return rows.reduce((sum, r) => sum + (r.amount ?? 0), 0);
}

/**
 * Groups expense rows by category, largest first, and appends a residual line if
 * the rows do not account for `total`. The residual is a data-integrity signal
 * (a truncated fetch), never a normal resting state.
 */
function rollup(rows: PnlExpenseRow[], total: number): PnlLine[] {
	const byCategory = new Map<string, number>();
	for (const row of rows) {
		const amount = row.amount ?? 0;
		if (amount === 0) continue;
		const category = row.category?.trim() || UNALLOCATED;
		byCategory.set(category, (byCategory.get(category) ?? 0) + amount);
	}

	const lines = Array.from(byCategory.entries())
		.map(([category, amount]) => ({ category, amount }))
		.sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));

	const residual = total - lines.reduce((sum, l) => sum + l.amount, 0);
	if (residual !== 0) lines.push({ category: UNALLOCATED, amount: residual });

	return lines;
}

/**
 * Builds a statement for one period. Totals come from `summarizeProfit`, so the
 * P&L can never disagree with /money or /reports — the category lines are
 * presentation only.
 */
export function buildPnl(input: {
	period: string;
	jobCount: number;
	profitRows: JobProfitRow[];
	jobExpenses: PnlExpenseRow[];
	operationalExpenses: PnlExpenseRow[];
}): PnlStatement {
	const summary = summarizeProfit(input.profitRows, sumAmounts(input.operationalExpenses));

	return {
		period: input.period,
		jobCount: input.jobCount,
		revenue: summary.completedRevenue,
		directCosts: rollup(input.jobExpenses, summary.jobCost),
		directTotal: summary.jobCost,
		grossProfit: summary.grossProfit,
		grossMargin: summary.grossMargin,
		opex: rollup(input.operationalExpenses, summary.operationalTotal),
		opexTotal: summary.operationalTotal,
		operatingProfit: summary.operatingProfit,
		operatingMargin: summary.operatingMargin,
		totalCost: summary.totalCost,
	};
}

/** Slices the fetched window down to one month and builds its statement. */
export function buildPnlForMonth(source: PnlSourceData, month: string, asOf: string): PnlStatement {
	const jobs = source.jobs.filter(
		(j) => isRecognized(j.move_date, asOf) && monthOf(j.move_date ?? "") === month,
	);
	const jobIds = new Set(jobs.map((j) => j.id));

	return buildPnl({
		period: month,
		jobCount: jobs.length,
		profitRows: source.profitRows.filter((r) => r.job_id && jobIds.has(r.job_id)),
		jobExpenses: source.jobExpenses.filter((e) => jobIds.has(e.job_id)),
		operationalExpenses: source.operationalExpenses.filter(
			(e) => e.incurred_at !== null && monthOf(e.incurred_at) === month,
		),
	});
}

/** Merges category lines from several statements, largest first. */
function mergeLines(lists: PnlLine[][]): PnlLine[] {
	const byCategory = new Map<string, number>();
	for (const lines of lists) {
		for (const line of lines) {
			byCategory.set(line.category, (byCategory.get(line.category) ?? 0) + line.amount);
		}
	}
	return Array.from(byCategory.entries())
		.map(([category, amount]) => ({ category, amount }))
		.sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
}

/**
 * Totals a set of statements. Margins are recomputed from the summed figures —
 * averaging per-month margins would be wrong.
 */
export function aggregatePnl(period: string, statements: PnlStatement[]): PnlStatement {
	const revenue = statements.reduce((s, x) => s + x.revenue, 0);
	const directTotal = statements.reduce((s, x) => s + x.directTotal, 0);
	const opexTotal = statements.reduce((s, x) => s + x.opexTotal, 0);
	const grossProfit = revenue - directTotal;
	const operatingProfit = grossProfit - opexTotal;

	return {
		period,
		jobCount: statements.reduce((s, x) => s + x.jobCount, 0),
		revenue,
		directCosts: mergeLines(statements.map((x) => x.directCosts)),
		directTotal,
		grossProfit,
		grossMargin: revenue > 0 ? Math.round((grossProfit / revenue) * 100) : null,
		opex: mergeLines(statements.map((x) => x.opex)),
		opexTotal,
		operatingProfit,
		operatingMargin: revenue > 0 ? Math.round((operatingProfit / revenue) * 100) : null,
		totalCost: directTotal + opexTotal,
	};
}

/** The 12 months of a calendar year as "YYYY-MM" strings. */
export function monthsOfYear(year: number): string[] {
	return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
}
