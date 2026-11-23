import {
	AlertTriangle,
	ArrowRight,
	CalendarDays,
	CalendarX,
	CheckCircle2,
	ClipboardCheck,
	Clock,
	FileText,
	Receipt,
	Send,
	Truck,
} from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PendingLink } from "@/components/shared/PendingLink";
import {
	Badge,
	buttonStyles,
	Card,
	CardHeader,
	EmptyState,
	Money,
	PageHeader,
	RouteLine,
	Stat,
	toneFor,
} from "@/components/ui";
import { type LeadAddressRow, routePoints } from "@/lib/leadAddresses";
import { summarizeProfit } from "@/lib/profit";
import { createClient } from "@/lib/supabase/server";
import { deriveJobStatus, formatDate, formatRupiah } from "@/lib/utils";

const TZ = "Asia/Jakarta";

function jakartaParts(): [number, number] {
	const [y, m] = new Date().toLocaleDateString("en-CA", { timeZone: TZ }).split("-").map(Number);
	return [y, m];
}
function todayISO() {
	return new Date().toLocaleDateString("en-CA", { timeZone: TZ });
}
function startOfMonth() {
	const [y, m] = jakartaParts();
	return `${y}-${String(m).padStart(2, "0")}-01`;
}
function startOfNextMonth() {
	const [y, m] = jakartaParts();
	return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}
function endOfMonth() {
	const [y, m] = jakartaParts();
	return new Date(Date.UTC(y, m, 0)).toLocaleDateString("en-CA", { timeZone: TZ });
}

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type TodayJob = {
	id: string;
	job_number: string;
	status: string;
	move_date: string;
	proposals: {
		leads: {
			lead_addresses: LeadAddressRow[] | null;
			customers: { name: string } | null;
		} | null;
	} | null;
};

/**
 * TODAY — the redesigned operator home (replaces the old KPI dashboard).
 * A triage surface: what needs you → today's moves → at a glance → money.
 * Fully token-driven (no dark: variants), responsive desktop + field.
 *
 * Streaming strategy: above-the-fold content (moves + needs-you queue) is
 * fetched eagerly (5 parallel queries). Secondary sections (money card, KPI
 * stats, upcoming jobs) are deferred behind Suspense so they stream in without
 * blocking the page shell.
 */
export default async function TodayPage() {
	const t = await getTranslations("today");
	const tStatus = await getTranslations("status.job");
	const locale = await getLocale();
	const supabase = await createClient();
	const today = todayISO();

	// ── Eager fetch: above-the-fold data only ───────────────────────────────
	const [
		{ data: arTotals },
		{ data: overdueInvoices },
		{ data: unpaidJobs },
		{ data: todaysMoves },
		{ data: pendingSurveys },
		{ data: draftProposals },
		{ data: syncFailures },
		{ data: integrityIssues },
	] = await Promise.all([
		// Server-side aggregate: no row count cap — totals are always accurate
		supabase.rpc("get_ar_totals").single(),
		// Fetch only overdue invoices (id + amount) needed for the action queue
		supabase
			.from("invoice_outstanding")
			.select("id, outstanding")
			.eq("effective_status", "overdue")
			.order("due_date")
			.limit(20),
		// Jobs that still owe us money, computed server-side (payments vs revenue).
		// Payments live at the job level — a job can be paid before it's ever
		// invoiced — so we track jobs, not invoices, to catch un-invoiced ones too.
		// The view returns only positive-balance jobs, so there's no fetch cap;
		// oldest move first surfaces the longest-owed jobs.
		supabase
			.from("job_outstanding")
			.select("id, job_number, customer_name, outstanding, partial, invoice_overdue")
			.eq("invoice_overdue", false)
			.order("move_date"),
		supabase
			.from("jobs")
			.select(
				"id, job_number, status, move_date, proposals(leads(lead_addresses(role, seq, address), customers(name)))",
			)
			.eq("move_date", today)
			.order("status"),
		supabase
			.from("leads")
			.select("id, lead_addresses(role, seq, address), customers(name)")
			.eq("status", "survey_scheduled")
			.order("created_at")
			.limit(5),
		supabase
			.from("proposals")
			.select("id, proposal_number")
			.eq("status", "draft")
			.order("created_at")
			.limit(5),
		supabase
			.from("jobs")
			.select("id, job_number")
			.is("gcal_event_id", null)
			.eq("status", "scheduled")
			.gte("move_date", today)
			.limit(5),
		// Data-quality drift (migration 017). Deliberately silent about jobs with no
		// invoice, unsplit invoices and under-allocated splits — only contradictions.
		// Returns null data until the view exists, so deploying ahead of the
		// migration degrades to "nothing to report" instead of breaking the page.
		supabase
			.from("invoice_integrity_issues")
			.select("issue, job_id, invoice_id, invoice_number")
			.limit(20),
	]);

	const overdue = (overdueInvoices ?? []) as { id: string; outstanding: number }[];
	const unpaid = (unpaidJobs ?? []) as {
		id: string;
		job_number: string;
		customer_name: string | null;
		outstanding: number;
		partial: boolean;
	}[];
	const totalOutstanding = Number(arTotals?.total_outstanding ?? 0);
	const overdueAmount = Number(arTotals?.overdue_amount ?? 0);
	const moves = (todaysMoves ?? []) as TodayJob[];
	const integrity = (integrityIssues ?? []) as {
		issue: string;
		job_id: string;
		invoice_id: string;
		invoice_number: string;
	}[];
	// Surfaced as plain "needs review" rows: the fix is always either re-targeting
	// the payment or editing a termin, so the invoice page is the right destination.
	const integrityTitle = (issue: string) => {
		if (issue === "overpaid_leaf") return t("queue.integrityOverpaid");
		if (issue === "termin_over_allocation") return t("queue.integrityOverAllocation");
		if (issue === "stale_status") return t("queue.integrityStaleStatus");
		if (issue === "payment_invoice_job_mismatch") return t("queue.integrityMismatch");
		return t("queue.integrityGeneric");
	};

	// ── Build the "Needs you" action queue ──────────────────────────────────
	type Item = {
		id: string;
		icon: React.ReactNode;
		tone: "info" | "pending" | "danger" | "positive";
		title: string;
		sub: string;
		action: string;
		href: string;
	};
	const queue: Item[] = [
		...(pendingSurveys ?? []).map((l) => ({
			id: `survey-${l.id}`,
			icon: <ClipboardCheck size={16} />,
			tone: "pending" as const,
			title: t("queue.surveyDue"),
			sub:
				(l.customers as { name: string } | null)?.name ??
				routePoints(l.lead_addresses as LeadAddressRow[] | null)[0] ??
				"—",
			action: t("queue.review"),
			href: `/leads/${l.id}`,
		})),
		...(draftProposals ?? []).map((p) => ({
			id: `proposal-${p.id}`,
			icon: <Send size={16} />,
			tone: "info" as const,
			title: t("queue.proposalReady"),
			sub: p.proposal_number,
			action: t("queue.send"),
			href: `/proposals/${p.id}`,
		})),
		...overdue.slice(0, 5).map((inv) => ({
			id: `overdue-${inv.id}`,
			icon: <AlertTriangle size={16} />,
			tone: "danger" as const,
			title: t("queue.invoiceOverdue"),
			sub: formatRupiah(inv.outstanding ?? 0),
			action: t("queue.collect"),
			href: `/invoices/${inv.id}`,
		})),
		...unpaid.slice(0, 5).map((j) => ({
			id: `unpaid-${j.id}`,
			icon: <Receipt size={16} />,
			tone: "pending" as const,
			title: j.partial ? t("queue.partialPayment") : t("queue.awaitingPayment"),
			sub: `${j.customer_name ?? `#${j.job_number}`} · ${formatRupiah(j.outstanding)}`,
			action: t("queue.collect"),
			href: `/jobs/${j.id}`,
		})),
		...(syncFailures ?? []).map((j) => ({
			id: `sync-${j.id}`,
			icon: <CalendarX size={16} />,
			tone: "pending" as const,
			title: t("queue.syncFailed"),
			sub: `#${j.job_number}`,
			action: t("queue.fix"),
			href: `/jobs/${j.id}`,
		})),
		...integrity.slice(0, 3).map((i) => ({
			id: `integrity-${i.issue}-${i.invoice_id}`,
			icon: <AlertTriangle size={16} />,
			tone: "danger" as const,
			title: integrityTitle(i.issue),
			sub: i.invoice_number,
			action: t("queue.review"),
			href: `/invoices/${i.invoice_id}`,
		})),
	];

	const now = new Date();
	const headerDate = now.toLocaleDateString(locale, {
		weekday: "long",
		month: "long",
		day: "numeric",
		timeZone: TZ,
	});

	return (
		<div className="space-y-6 animate-fade-in-up">
			<PageHeader
				title={t("title")}
				subtitle={
					queue.length > 0
						? t("subtitleNeeds", { count: queue.length, date: headerDate })
						: t("subtitleClear", { date: headerDate })
				}
				actions={
					<Link href="/pipeline" className={buttonStyles({ variant: "secondary", size: "md" })}>
						{t("openPipeline")}
						<ArrowRight size={15} />
					</Link>
				}
			/>

			{/* ── Today's moves strip ─────────────────────────────────────────── */}
			<section>
				<div className="flex items-center gap-2 mb-3">
					<Truck size={16} className="text-primary" />
					<h2 className="text-sm font-semibold text-ink">{t("todaysMoves")}</h2>
					<span className="text-xs text-ink-faint">({moves.length})</span>
				</div>
				{moves.length === 0 ? (
					<Card className="px-5 py-8">
						<EmptyState
							icon={<CalendarDays size={26} />}
							title={t("noMovesToday")}
							className="py-0"
						/>
					</Card>
				) : (
					<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
						{moves.map((job) => {
							const lead = job.proposals?.leads ?? null;
							return (
								<PendingLink
									key={job.id}
									href={`/jobs/${job.id}`}
									className="group bg-surface border border-line rounded-xl shadow-token p-4 overflow-hidden transition-all hover:border-line-strong hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
								>
									<div className="flex items-center justify-between mb-3">
										<span className="font-mono text-sm font-bold text-ink group-hover:text-primary transition-colors">
											#{job.job_number}
										</span>
										{(() => {
											const ds = deriveJobStatus(job.move_date, job.status);
											return (
												<Badge tone={toneFor("job", ds)} dot>
													{tStatus(ds as never)}
												</Badge>
											);
										})()}
									</div>
									<p className="text-sm font-semibold text-ink truncate mb-2">
										{lead?.customers?.name ?? "—"}
									</p>
									<RouteLine points={routePoints(lead?.lead_addresses)} />
								</PendingLink>
							);
						})}
					</div>
				)}
			</section>

			{/* ── Main grid: Needs you (lead) + Money (rail) ──────────────────── */}
			<div className="grid gap-5 xl:grid-cols-3">
				{/* Needs you — eagerly rendered */}
				<Card className="xl:col-span-2 overflow-hidden">
					<CardHeader
						title={
							<span className="flex items-center gap-2">
								{t("needsYou")}
								{queue.length > 0 && (
									<span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-fg">
										{queue.length}
									</span>
								)}
							</span>
						}
					/>
					{queue.length === 0 ? (
						<EmptyState
							icon={<CheckCircle2 size={30} className="text-success" />}
							title={t("allClear")}
							hint={t("allClearHint")}
						/>
					) : (
						<ul className="divide-y divide-line">
							{queue.map((item) => (
								<li key={item.id} className="flex items-center gap-3 px-5 py-3.5">
									<span
										className={`${
											{
												info: "text-primary bg-primary-subtle",
												pending: "text-warning bg-warning-bg",
												danger: "text-danger bg-danger-bg",
												positive: "text-success bg-success-bg",
											}[item.tone]
										} flex h-9 w-9 items-center justify-center rounded-lg shrink-0`}
									>
										{item.icon}
									</span>
									<div className="flex-1 min-w-0">
										<p className="text-[13px] font-semibold text-ink truncate">{item.title}</p>
										<p className="text-xs text-ink-muted truncate">{item.sub}</p>
									</div>
									<PendingLink
										href={item.href}
										className={buttonStyles({
											variant: item.tone === "danger" ? "danger" : "subtle",
											size: "sm",
										})}
									>
										{item.action}
									</PendingLink>
								</li>
							))}
						</ul>
					)}
				</Card>

				{/* Money this month — deferred */}
				<Suspense fallback={<MoneyCardSkeleton />}>
					<MoneyCardSection />
				</Suspense>
			</div>

			{/* ── At a glance — deferred ──────────────────────────────────────── */}
			<section>
				<h2 className="text-sm font-semibold text-ink mb-3">{t("atAGlance")}</h2>
				<Suspense fallback={<AtAGlanceSkeleton />}>
					<AtAGlanceSection
						movesCount={moves.length}
						outstandingCount={Number(arTotals?.outstanding_count ?? 0)}
						totalOutstanding={totalOutstanding}
						overdueCount={Number(arTotals?.overdue_count ?? 0)}
						overdueAmount={overdueAmount}
					/>
				</Suspense>
			</section>

			{/* ── Upcoming — deferred ─────────────────────────────────────────── */}
			<Suspense fallback={<UpcomingSkeleton />}>
				<UpcomingSection />
			</Suspense>
		</div>
	);
}

// ── Deferred async sections ─────────────────────────────────────────────────

async function MoneyCardSection() {
	const t = await getTranslations("today");
	const supabase = await createClient();
	const monthStart = startOfMonth();
	const monthEnd = startOfNextMonth();
	const todayStr = todayISO();

	const [
		{ data: monthJobs },
		{ data: operationalExp },
		{ data: revenueTargetRow },
		{ data: defaultTargetRow },
	] = await Promise.all([
		supabase
			.from("jobs")
			.select("id, revenue, move_date")
			// Cancelled jobs keep their revenue value; exclude them from the KPI.
			.neq("status", "cancelled")
			.gte("move_date", monthStart)
			.lt("move_date", monthEnd),
		// Only OPERATIONAL overhead buckets by incurred_at — it has no job to accrue
		// to. Job expenses accrue to their job's move_date month (via
		// job_profit_summary), which is why this is no longer "every expense logged
		// this month": an expense logged 1 Feb against a 31 Jan move belongs to Jan.
		// See src/lib/profit.ts — the shared basis for /today, /money and /reports.
		supabase
			.from("expenses")
			.select("amount")
			.eq("expense_type", "operational")
			.gte("incurred_at", monthStart)
			.lt("incurred_at", monthEnd),
		supabase
			.from("revenue_targets")
			.select("target_amount")
			.eq("year", jakartaParts()[0])
			.eq("month", jakartaParts()[1])
			.maybeSingle(),
		supabase
			.from("system_settings")
			.select("value")
			.eq("key", "revenue_target_monthly")
			.maybeSingle(),
	]);

	// Job cost is accrued per job, and only for jobs that have already moved —
	// the same basis /reports uses for its headline profit.
	const completedJobIds = (monthJobs ?? [])
		.filter((j) => (j.move_date ?? "") <= todayStr)
		.map((j) => j.id);
	const { data: profitRows } =
		completedJobIds.length > 0
			? await supabase
					.from("job_profit_summary")
					.select("job_id, job_number, revenue, actual_spend, current_profit")
					.in("job_id", completedJobIds)
			: { data: [] };

	const operationalTotal = (operationalExp ?? []).reduce((s, e) => s + (e.amount ?? 0), 0);
	const summary = summarizeProfit(profitRows ?? [], operationalTotal);

	const monthRevenue = (monthJobs ?? []).reduce((s, j) => s + (j.revenue ?? 0), 0);
	// Expenses = job cost of this month's completed jobs + this month's overhead, and
	// net = operating profit, so the card reconciles with /reports instead of mixing
	// a move_date revenue with an incurred_at cost base.
	const monthExpenses = summary.totalCost;
	const net = summary.operatingProfit;
	const revenueTarget =
		revenueTargetRow?.target_amount ??
		(defaultTargetRow?.value ? Number(defaultTargetRow.value) : 50_000_000);
	const revenueProgress = Math.round((monthRevenue / revenueTarget) * 100);
	const revenueBarWidth = Math.min(100, revenueProgress);
	const isOverTarget = revenueProgress > 100;

	return (
		<Card className="p-5 flex flex-col gap-4">
			<h2 className="text-sm font-semibold text-ink">{t("money")}</h2>

			<div>
				<div className="flex justify-between text-xs text-ink-muted mb-1.5">
					<span>{t("revenueTarget")}</span>
					<span className="font-semibold text-ink tabular-nums">
						{formatRupiah(monthRevenue)} / {formatRupiah(revenueTarget)}
					</span>
				</div>
				<div
					className="h-2 rounded-full bg-subtle overflow-hidden"
					role="progressbar"
					aria-valuenow={revenueProgress}
					aria-valuemin={0}
					aria-valuemax={100}
				>
					<div
						className={`h-full rounded-full transition-all duration-700 ${isOverTarget ? "bg-success" : "bg-primary"}`}
						style={{ width: `${revenueBarWidth}%` }}
					/>
				</div>
				<p
					className={`text-[11px] mt-1 ${isOverTarget ? "text-success-text font-medium" : "text-ink-faint"}`}
				>
					{isOverTarget
						? `+${revenueProgress - 100}% ${t("overTarget")}`
						: t("ofTarget", { pct: revenueProgress })}
				</p>
			</div>

			<div className="grid grid-cols-2 gap-3">
				<div className="bg-subtle rounded-lg p-3">
					<p className="text-xs text-ink-muted mb-1">{t("revenue")}</p>
					<Money value={monthRevenue} tone="positive" className="text-base font-bold" />
				</div>
				<div className="bg-subtle rounded-lg p-3">
					<p className="text-xs text-ink-muted mb-1">{t("expenses")}</p>
					<Money value={monthExpenses} tone="danger" className="text-base font-bold" />
				</div>
			</div>

			<div className="flex items-center justify-between border-t border-line pt-3">
				<span className="text-xs text-ink-muted">{t("net")}</span>
				<Money value={net} tone={net >= 0 ? "positive" : "danger"} className="text-sm font-bold" />
			</div>

			<Link
				href="/reports"
				className="mt-auto text-center text-xs font-semibold text-primary-text hover:underline"
			>
				{t("viewReport")}
			</Link>
		</Card>
	);
}

async function AtAGlanceSection({
	movesCount,
	outstandingCount,
	totalOutstanding,
	overdueCount,
	overdueAmount,
}: {
	movesCount: number;
	outstandingCount: number;
	totalOutstanding: number;
	overdueCount: number;
	overdueAmount: number;
}) {
	const t = await getTranslations("today");
	const supabase = await createClient();

	const monthStart = startOfMonth();
	const monthEnd = startOfNextMonth();

	const [{ count: activeJobsCount }, { count: openProposalsCount }] = await Promise.all([
		supabase
			.from("jobs")
			.select("*", { count: "exact", head: true })
			.eq("status", "scheduled")
			.gte("move_date", monthStart)
			.lt("move_date", monthEnd),
		supabase
			.from("proposals")
			.select("*", { count: "exact", head: true })
			.in("status", ["draft", "sent", "negotiating"]),
	]);

	return (
		<div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
			<Stat
				icon={<Truck size={16} />}
				tone="info"
				label={t("kpi.activeJobs")}
				value={String(activeJobsCount ?? 0)}
				sub={t("kpi.activeJobsSub", { count: movesCount })}
				href={`/jobs?status=scheduled&from=${monthStart}&to=${endOfMonth()}`}
			/>
			<Stat
				icon={<FileText size={16} />}
				tone="pending"
				label={t("kpi.openProposals")}
				value={String(openProposalsCount ?? 0)}
				sub={t("kpi.openProposalsSub")}
				href="/proposals?status=open"
			/>
			<Stat
				icon={<Receipt size={16} />}
				tone={overdueCount > 0 ? "danger" : "neutral"}
				label={t("kpi.unpaid")}
				value={String(outstandingCount)}
				sub={
					overdueCount > 0
						? t("kpi.overdueSub", { amount: formatRupiah(overdueAmount) })
						: t("kpi.outstandingSub", { amount: formatRupiah(totalOutstanding) })
				}
				href="/invoices?status=unpaid"
			/>
			<Stat
				icon={<CalendarDays size={16} />}
				tone="info"
				label={t("kpi.movesToday")}
				value={String(movesCount)}
				sub={t("kpi.movesTodaySub")}
				href="/calendar"
			/>
		</div>
	);
}

async function UpcomingSection() {
	const t = await getTranslations("today");
	const tStatus = await getTranslations("status.job");
	const supabase = await createClient();
	const today = todayISO();

	const { data: upcomingJobs } = await supabase
		.from("jobs")
		.select("id, job_number, move_date, status")
		.gt("move_date", today)
		.eq("status", "scheduled")
		.order("move_date")
		.limit(5);

	return (
		<Card className="overflow-hidden">
			<CardHeader
				title={t("upcoming")}
				action={
					<Link
						href="/calendar"
						className="text-xs font-semibold text-primary-text hover:underline flex items-center gap-1"
					>
						{t("viewCalendar")}
						<CalendarDays size={13} />
					</Link>
				}
			/>
			{(upcomingJobs ?? []).length === 0 ? (
				<EmptyState title={t("noUpcoming")} />
			) : (
				<ul className="divide-y divide-line">
					{(upcomingJobs ?? []).map((job) => {
						const d = new Date(`${job.move_date}T00:00:00`);
						return (
							<li key={job.id}>
								<PendingLink
									href={`/jobs/${job.id}`}
									className="flex items-center gap-4 px-5 py-3.5 hover:bg-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]"
								>
									<div className="shrink-0 w-11 text-center rounded-lg bg-subtle py-1">
										<p className="text-[10px] font-bold uppercase text-primary">
											{MONTH[d.getMonth()]}
										</p>
										<p className="text-lg font-bold leading-none text-ink">{d.getDate()}</p>
									</div>
									<div className="min-w-0 flex-1">
										<p className="text-[13px] font-semibold text-ink truncate">#{job.job_number}</p>
										<p className="text-xs text-ink-faint flex items-center gap-1">
											<Clock size={10} />
											{formatDate(job.move_date)}
										</p>
									</div>
									{(() => {
										const ds = deriveJobStatus(job.move_date, job.status);
										return (
											<Badge tone={toneFor("job", ds)} dot>
												{tStatus(ds as never)}
											</Badge>
										);
									})()}
								</PendingLink>
							</li>
						);
					})}
				</ul>
			)}
		</Card>
	);
}

// ── Skeleton fallbacks ──────────────────────────────────────────────────────

function MoneyCardSkeleton() {
	return (
		<div className="rounded-xl border border-line bg-surface p-5 flex flex-col gap-4 animate-pulse">
			<div className="h-4 w-28 bg-subtle rounded" />
			<div className="space-y-2">
				<div className="h-2 bg-subtle rounded-full" />
				<div className="h-2 w-3/4 bg-subtle rounded-full" />
			</div>
			<div className="grid grid-cols-2 gap-3">
				<div className="h-16 bg-subtle rounded-lg" />
				<div className="h-16 bg-subtle rounded-lg" />
			</div>
			<div className="h-4 w-20 bg-subtle rounded" />
		</div>
	);
}

function AtAGlanceSkeleton() {
	return (
		<div className="grid grid-cols-2 xl:grid-cols-4 gap-4 animate-pulse">
			{[0, 1, 2, 3].map((i) => (
				<div key={i} className="rounded-xl border border-line bg-surface p-4 h-24" />
			))}
		</div>
	);
}

function UpcomingSkeleton() {
	return (
		<div className="rounded-xl border border-line bg-surface overflow-hidden animate-pulse">
			<div className="px-5 py-4 border-b border-line h-12 bg-subtle" />
			{[0, 1, 2].map((i) => (
				<div key={i} className="flex gap-4 px-5 py-4 border-b border-line last:border-0">
					<div className="w-11 h-12 bg-subtle rounded-lg shrink-0" />
					<div className="flex-1 space-y-2 py-1">
						<div className="h-3 w-24 bg-subtle rounded" />
						<div className="h-2 w-16 bg-subtle rounded" />
					</div>
				</div>
			))}
		</div>
	);
}
