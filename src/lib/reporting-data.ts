// Server-side fetching for the P&L pages (/reports/pl, /reports/yearly).
//
// One window fetch feeds every period a page shows, so the current month, the
// comparison months and the yearly columns are always drawn from the same rows.
// All statement logic lives in src/lib/pnl.ts — this file only reads.
//
// PostgREST caps a response at 1000 rows and returns a TRUNCATED page without an
// error, which on a financial statement would understate cost. Every read here is
// paginated, and `.in()` lookups are chunked to keep the URL under the gateway
// limit. The category rollup additionally reconciles against the authoritative
// totals, so truncation would surface as an UNALLOCATED line rather than a wrong
// profit figure.

import type {
	PnlJobExpenseRow,
	PnlJobRow,
	PnlOperationalExpenseRow,
	PnlSourceData,
} from "@/lib/pnl";
import type { JobProfitRow } from "@/lib/profit";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** PostgREST's default response cap. */
const PAGE = 1000;
/** IDs per `.in()` call — keeps the request URL comfortably short. */
const ID_CHUNK = 100;

interface QueryResult {
	data: unknown;
	error: { message: string } | null;
}

export interface PnlSourceResult {
	source: PnlSourceData;
	/** First error encountered, if any. The page renders it instead of a statement. */
	error: string | null;
}

/** Reads every page of a query, so a >1000-row result is never silently cut. */
async function fetchAll<T>(
	run: (from: number, to: number) => PromiseLike<QueryResult>,
): Promise<{ rows: T[]; error: string | null }> {
	const rows: T[] = [];
	for (let from = 0; ; from += PAGE) {
		const { data, error } = await run(from, from + PAGE - 1);
		if (error) return { rows, error: error.message };
		const page = (data ?? []) as T[];
		rows.push(...page);
		if (page.length < PAGE) return { rows, error: null };
	}
}

function chunk<T>(items: T[], size: number): T[][] {
	const out: T[][] = [];
	for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
	return out;
}

/**
 * Fetches everything the statement needs for a contiguous date window:
 * non-cancelled jobs by `move_date`, their profit rows, their job expenses, and
 * operational expenses by `incurred_at`.
 */
export async function fetchPnlSource(
	supabase: Supabase,
	range: { start: string; end: string },
): Promise<PnlSourceResult> {
	const empty: PnlSourceData = {
		jobs: [],
		profitRows: [],
		jobExpenses: [],
		operationalExpenses: [],
	};

	const jobsQuery = await fetchAll<PnlJobRow>((from, to) =>
		supabase
			.from("jobs")
			.select("id, move_date")
			// Cancelled jobs keep their revenue value; exclude them from any statement.
			.neq("status", "cancelled")
			.gte("move_date", range.start)
			.lt("move_date", range.end)
			// move_date alone isn't unique; the id tiebreaker keeps pagination stable.
			.order("move_date", { ascending: true })
			.order("id", { ascending: true })
			.range(from, to),
	);
	if (jobsQuery.error) return { source: empty, error: jobsQuery.error };

	const jobs = jobsQuery.rows;
	const jobIds = jobs.map((j) => j.id);

	const profitRows: JobProfitRow[] = [];
	const jobExpenses: PnlJobExpenseRow[] = [];
	let firstError: string | null = null;

	for (const ids of chunk(jobIds, ID_CHUNK)) {
		const [profit, expenses] = await Promise.all([
			fetchAll<JobProfitRow>((from, to) =>
				supabase
					.from("job_profit_summary")
					.select("job_id, job_number, revenue, actual_spend, current_profit")
					.in("job_id", ids)
					.range(from, to),
			),
			fetchAll<PnlJobExpenseRow>((from, to) =>
				supabase
					.from("expenses")
					.select("job_id, category, amount")
					.eq("expense_type", "job")
					.in("job_id", ids)
					.range(from, to),
			),
		]);
		profitRows.push(...profit.rows);
		jobExpenses.push(...expenses.rows);
		firstError ??= profit.error ?? expenses.error;
	}

	const operational = await fetchAll<PnlOperationalExpenseRow>((from, to) =>
		supabase
			.from("expenses")
			.select("category, amount, incurred_at")
			.eq("expense_type", "operational")
			.gte("incurred_at", range.start)
			.lt("incurred_at", range.end)
			.order("incurred_at", { ascending: true })
			.order("id", { ascending: true })
			.range(from, to),
	);
	firstError ??= operational.error;

	return {
		source: {
			jobs,
			profitRows,
			jobExpenses,
			operationalExpenses: operational.rows,
		},
		error: firstError,
	};
}

/**
 * Month half-open window covering `months`, padded a year back when a comparison
 * column needs it. Returns the string bounds PostgREST expects.
 */
export function windowForMonths(months: string[]): { start: string; end: string } {
	const sorted = [...months].sort();
	const first = sorted[0];
	const last = sorted[sorted.length - 1];
	const [year, month] = last.split("-").map(Number);
	const next = new Date(year, month, 1);
	const end = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-01`;
	return { start: `${first}-01`, end };
}

/** The same month one year earlier — "2026-11" -> "2025-11". */
export function priorYearMonth(month: string): string {
	const [year, mm] = month.split("-");
	return `${Number(year) - 1}-${mm}`;
}

/** The month before — "2026-01" -> "2025-12". */
export function previousMonth(month: string): string {
	const [year, mm] = month.split("-").map(Number);
	const d = new Date(year, mm - 2, 1);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
