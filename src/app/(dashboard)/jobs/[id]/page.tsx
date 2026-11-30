import { Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { type InvoiceRow, JobInvoicesPanel } from "@/components/invoices/JobInvoicesPanel";
import { PaymentsPanel } from "@/components/invoices/PaymentsPanel";
import { JobAdjustmentsPanel } from "@/components/jobs/JobAdjustmentsPanel";
import { JobCancelButton } from "@/components/jobs/JobCancelButton";
import { JobMediaPanel } from "@/components/jobs/JobMediaPanel";
import { LeadSurveyReferencePanel } from "@/components/jobs/LeadSurveyReferencePanel";
import { TimelineLogEventButton } from "@/components/jobs/TimelineLogEventButton";
import { AddressLink } from "@/components/shared/AddressLink";
import { BackLink } from "@/components/shared/BackLink";
import { GCalRetryButton } from "@/components/shared/GCalRetryButton";
import { Badge, buttonStyles, Card, CardHeader, PageHeader, toneFor } from "@/components/ui";
import { billableLeaves, payableLeaves } from "@/lib/invoices";
import { groupLeadAddresses, type LeadAddressRow } from "@/lib/leadAddresses";
import { buildCompanySettings, buildInvoiceTemplateSettings } from "@/lib/pdfSettings";
import { createClient } from "@/lib/supabase/server";
import { deriveJobStatus, formatDate, formatJobSchedule, formatRupiah } from "@/lib/utils";

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const supabase = await createClient();
	const t = await getTranslations("pages.jobDetail");
	const tStatus = await getTranslations("status.job");
	const tCommon = await getTranslations("common.buttons");
	const tLabels = await getTranslations("common.labels");
	const tAssign = await getTranslations("panels.assignments");
	const tCategory = await getTranslations("entity.expenseCategory");

	// Phase 1: job + settings fetched in parallel.
	const [{ data: job }, { data: settingsRows }] = await Promise.all([
		supabase
			.from("jobs")
			.select(`
        *,
        proposals(
          id, proposal_number, final_price,
          leads(
            id, lead_addresses(role, seq, address, lat, lng),
            customers(id, name, phone)
          )
        )
      `)
			.eq("id", id)
			.single(),
		supabase
			.from("system_settings")
			.select("key, value")
			.in("key", [
				"company_name",
				"company_tagline",
				"company_logo_url",
				"company_address",
				"company_phone",
				"company_website",
				"company_city",
				"invoice_signature_name",
				"invoice_signature_role",
				"invoice_due_days",
			]),
	]);

	if (!job) notFound();

	const settingsMap = Object.fromEntries((settingsRows ?? []).map((s) => [s.key, s.value]));
	const logoUrl = settingsMap.company_logo_url ?? "";
	const earlyProposal = job.proposals as {
		id: string;
		leads: { id: string } | null;
	} | null;
	const proposalId = earlyProposal?.id ?? null;
	const leadId = earlyProposal?.leads?.id ?? null;

	// Phase 2: remaining queries + logo resolution all in parallel.
	const [
		{ data: estimation },
		{ data: assignments },
		{ data: expenses },
		{ data: timeline },
		{ data: invoices },
		{ data: payments },
		{ data: jobMedia },
		{ data: leadPhotos },
		{ data: surveys },
		{ data: adjustments },
	] = await Promise.all([
		proposalId
			? supabase
					.from("estimations")
					.select("id, outputs, inputs")
					.eq("proposal_id", proposalId)
					.maybeSingle()
			: Promise.resolve({ data: null, error: null }),
		supabase
			.from("job_assignments")
			.select(
				"id, assignment_type, fleet_id, crew_id, role, daily_rate, days, fleet(name), crew(name)",
			)
			.eq("job_id", id),
		supabase
			.from("expenses")
			.select("id, category, description, amount, incurred_at")
			.eq("job_id", id)
			.order("incurred_at", { ascending: false })
			.order("created_at", { ascending: false }),
		supabase
			.from("job_timeline")
			.select("id, event_type, notes, occurred_at")
			.eq("job_id", id)
			.order("occurred_at"),
		supabase
			.from("invoices")
			.select(
				"id, invoice_number, label, status, total_amount, paid_amount, parent_invoice_id, due_date",
			)
			.eq("job_id", id)
			.order("created_at", { ascending: true }),
		supabase
			.from("payments")
			.select("id, payment_type, method, amount, paid_at, notes, verification_token, invoice_id")
			.eq("job_id", id)
			.order("paid_at"),
		supabase
			.from("job_media")
			.select("id, media_type, storage_path, file_name, caption, uploaded_at")
			.eq("job_id", id)
			.order("uploaded_at"),
		leadId
			? supabase
					.from("lead_photos")
					.select("id, media_type, storage_path, caption")
					.eq("lead_id", leadId)
					.order("uploaded_at")
			: Promise.resolve({ data: null, error: null }),
		leadId
			? supabase
					.from("surveys")
					.select(
						"id, special_items, access_notes, notes, conducted_at, survey_media(id, storage_path, caption, media_type)",
					)
					.eq("lead_id", leadId)
					.order("scheduled_at", { ascending: false })
			: Promise.resolve({ data: null, error: null }),
		supabase
			.from("job_adjustments")
			.select("id, amount, reason, adjusted_at")
			.eq("job_id", id)
			.order("adjusted_at"),
	]);

	const pdfCompany = buildCompanySettings(settingsMap);
	const pdfTemplate = buildInvoiceTemplateSettings(settingsMap);

	const proposal = job.proposals as {
		id: string;
		proposal_number: string;
		final_price: number | null;
		leads: {
			id: string;
			lead_addresses: LeadAddressRow[] | null;
			customers: { id: string; name: string; phone: string | null } | null;
		} | null;
	} | null;

	const estimationOutputs = (estimation?.outputs ?? {}) as Record<string, number>;

	const customer = proposal?.leads?.customers ?? null;
	const moveGroups = groupLeadAddresses(proposal?.leads?.lead_addresses ?? []);
	const moveStops = [
		...moveGroups.pickups.map((s, i) => ({
			label: moveGroups.pickups.length > 1 ? `${t("pickup")} ${i + 1}` : t("pickup"),
			address: s.address,
			lat: s.lat,
			lng: s.lng,
		})),
		...moveGroups.destinations.map((s, i) => ({
			label: moveGroups.destinations.length > 1 ? `${t("destination")} ${i + 1}` : t("destination"),
			address: s.address,
			lat: s.lat,
			lng: s.lng,
		})),
	];
	const totalExpenses = (expenses ?? []).reduce((s, e) => s + (e.amount ?? 0), 0);
	const profit = (job.revenue ?? 0) - totalExpenses;
	const derivedStatus = deriveJobStatus(job.move_date, job.status);

	const invoiceList = (invoices ?? []) as InvoiceRow[];
	// Leaves the job-level payment recorder may target: standalone/child invoices,
	// never a master that already has children (payments must land on a leaf).
	// Issued leaves still owed on — drives the adjustment guard (editing a termin
	// is the right way to bill a post-issue change, not a job-level adjustment).
	const liveLeaves = billableLeaves(invoiceList).filter((i) => i.status !== "cancelled");
	const openInvoiceCount = liveLeaves.filter((i) => i.status !== "paid").length;
	// Invariant A (see payableLeaves): while a termin still owes, a settled termin
	// must not be offered as the payment target.
	const leafInvoices = payableLeaves(liveLeaves)
		// Earliest due first: the termin that has been owed longest is the sensible
		// default target. The query already ordered by created_at, so ties keep
		// creation order.
		.sort((a, b) => (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31"))
		.map((i) => ({
			id: i.id,
			invoice_number: i.invoice_number,
			label: i.label,
			total_amount: i.total_amount,
			paid_amount: i.paid_amount,
			due_date: i.due_date,
		}));

	return (
		<div className="space-y-6">
			<BackLink href="/jobs" label={t("backToList")} />
			{/* Header */}
			<PageHeader
				title={
					<span className="flex items-center gap-3">
						<span className="font-mono">{job.job_number}</span>
						<Badge tone={toneFor("job", derivedStatus)} dot>
							{tStatus(derivedStatus as never)}
						</Badge>
					</span>
				}
				subtitle={
					<>
						{customer?.name ?? "—"} ·{" "}
						{job.move_date
							? formatJobSchedule(
									job.move_date,
									(job as { move_time?: string | null }).move_time,
									(job as { move_end_date?: string | null }).move_end_date,
								)
							: tLabels("dateTbd")}
						{proposal && (
							<>
								{" "}
								·{" "}
								<Link
									href={`/proposals/${proposal.id}`}
									className="text-primary-text hover:underline"
								>
									{proposal.proposal_number}
								</Link>
							</>
						)}
					</>
				}
				actions={
					<div className="flex items-center gap-2 flex-wrap">
						<Link
							href={`/jobs/${id}/edit`}
							className={buttonStyles({ variant: "secondary", size: "sm" })}
						>
							<Pencil size={14} aria-hidden="true" />
							{tCommon("edit")}
						</Link>
						<GCalRetryButton kind="job" id={id} hasEvent={Boolean(job.gcal_event_id)} />
						{derivedStatus !== "cancelled" && derivedStatus !== "done" && (
							<JobCancelButton jobId={id} payments={payments ?? []} />
						)}
						<JobStatusActions jobId={id} derivedStatus={derivedStatus} />
					</div>
				}
			/>

			{/* Move summary — full-width, addresses only */}
			{proposal?.leads && (
				<Card className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
					{moveStops.length > 0 ? (
						moveStops.map((stop) => (
							<div key={stop.label} className="min-w-0">
								<p className="text-ink-muted">{stop.label}</p>
								<AddressLink
									address={stop.address}
									lat={stop.lat}
									lng={stop.lng}
									className="font-medium mt-0.5"
								/>
							</div>
						))
					) : (
						<>
							<div className="min-w-0">
								<p className="text-ink-muted">{t("pickup")}</p>
								<p className="font-medium mt-0.5">—</p>
							</div>
							<div className="min-w-0">
								<p className="text-ink-muted">{t("destination")}</p>
								<p className="font-medium mt-0.5">—</p>
							</div>
						</>
					)}
				</Card>
			)}

			<div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
				{/* Right: financial panel — first in DOM so it appears first on mobile */}
				<div className="xl:col-start-3 xl:row-start-1 space-y-4">
					{/* Profit & Expenses */}
					<Card className="p-5 space-y-3">
						<h2 className="text-xs font-semibold text-ink-muted uppercase tracking-wide">
							{t("profit")}
						</h2>
						<div className="flex items-baseline gap-2">
							<span
								className={`text-2xl font-bold ${profit >= 0 ? "text-success" : "text-danger"}`}
							>
								{formatRupiah(profit)}
							</span>
							{job.revenue && job.revenue > 0 && (
								<span
									className={`text-sm font-medium tabular-nums ${profit >= 0 ? "text-success" : "text-danger"}`}
								>
									{Math.round((profit / job.revenue) * 100)}%
								</span>
							)}
						</div>
						<div className="text-xs text-ink-muted space-y-1">
							<div className="flex justify-between">
								<span>{t("revenue")}</span>
								<span className="tabular-nums">{formatRupiah(job.revenue ?? 0)}</span>
							</div>
							<div className="flex justify-between">
								<span>{t("expenses")}</span>
								<span className="tabular-nums text-danger">−{formatRupiah(totalExpenses)}</span>
							</div>
						</div>
						<div className="border-t border-line pt-3 space-y-0.5">
							{(expenses ?? []).length === 0 ? (
								<p className="text-sm text-ink-faint">{t("noExpenses")}</p>
							) : (
								<>
									{(expenses ?? []).slice(0, 5).map((e) => (
										<div key={e.id} className="flex items-center justify-between py-1 text-xs">
											<span className="text-ink-muted truncate mr-2">
												{tCategory(e.category.toLowerCase().replace(/\s+/g, "_"))}
												{e.description ? ` — ${e.description}` : ""}
											</span>
											<span className="tabular-nums shrink-0">{formatRupiah(e.amount)}</span>
										</div>
									))}
									{(expenses ?? []).length > 5 && (
										<Link
											href={`/jobs/${id}/expenses`}
											className="block pt-1 text-xs text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded"
										>
											{t("moreExpenses", { count: (expenses ?? []).length - 5 })}
										</Link>
									)}
								</>
							)}
						</div>
						<Link
							href={`/jobs/${id}/expenses`}
							className={buttonStyles({ variant: "primary", size: "md", className: "w-full" })}
						>
							{t("logExpense")}
						</Link>
					</Card>

					{/* Charges & adjustments — job.revenue = base_revenue + Σ these */}
					<JobAdjustmentsPanel
						jobId={id}
						baseRevenue={job.base_revenue ?? 0}
						adjustments={adjustments ?? []}
						openInvoiceCount={openInvoiceCount}
					/>

					{/* Estimation vs Actual */}
					<Card className="p-5 space-y-3">
						<h2 className="text-xs font-semibold text-ink-muted uppercase tracking-wide">
							{t("estimationComparison")}
						</h2>
						{estimation && proposal ? (
							<>
								<div className="text-xs text-ink-muted space-y-1">
									<div className="flex justify-between">
										<span>{t("estimatedCost")}</span>
										<span className="tabular-nums">
											{formatRupiah(estimationOutputs.job_cost ?? 0)}
										</span>
									</div>
									<div className="flex justify-between">
										<span>{t("actualExpenses")}</span>
										<span className="tabular-nums">{formatRupiah(totalExpenses)}</span>
									</div>
									<div className="flex justify-between font-medium border-t border-line pt-1 mt-1">
										<span>{t("variance")}</span>
										{(() => {
											const variance = totalExpenses - (estimationOutputs.job_cost ?? 0);
											return (
												<span
													className={`tabular-nums ${variance > 0 ? "text-danger" : "text-success"}`}
												>
													{variance > 0 ? "+" : ""}
													{formatRupiah(variance)}
												</span>
											);
										})()}
									</div>
								</div>
								<Link
									href={`/estimations/new?proposal_id=${proposal.id}`}
									className={buttonStyles({
										variant: "secondary",
										size: "md",
										className: "w-full",
									})}
								>
									{t("viewEstimation")}
								</Link>
							</>
						) : proposal ? (
							<>
								<p className="text-sm text-ink-faint">{t("noEstimation")}</p>
								<Link
									href={`/estimations/new?proposal_id=${proposal.id}`}
									className={buttonStyles({
										variant: "secondary",
										size: "md",
										className: "w-full",
									})}
								>
									{t("createEstimation")}
								</Link>
							</>
						) : null}
					</Card>
				</div>

				{/* Left: operational + financial actions — second in DOM, pinned to cols 1-2 on desktop */}
				<div className="xl:col-span-2 xl:col-start-1 xl:row-start-1 space-y-6">
					{/* Assignments */}
					<Card>
						<CardHeader
							title={
								<span className="text-xs font-semibold text-ink-muted uppercase tracking-wide">
									{t("assignments")}
								</span>
							}
							action={
								<Link
									href={`/jobs/${id}/assignments`}
									className="text-xs text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded"
								>
									{tAssign("manage")}
								</Link>
							}
						/>
						{(assignments ?? []).length > 0 && (
							<div className="p-5">
								<ul className="space-y-2 text-sm">
									{(assignments ?? []).map((a) => {
										const name =
											a.assignment_type === "fleet"
												? (a.fleet as { name: string } | null)?.name
												: (a.crew as { name: string } | null)?.name;
										return (
											<li key={a.id} className="flex items-center justify-between">
												<span>
													{name ?? "—"}{" "}
													<span className="text-ink-faint text-xs">
														({a.role ?? a.assignment_type})
													</span>
												</span>
												{a.daily_rate && a.days && (
													<span className="tabular-nums text-xs text-ink-muted">
														{formatRupiah(a.daily_rate * a.days)}
													</span>
												)}
											</li>
										);
									})}
								</ul>
							</div>
						)}
					</Card>

					{/* Timeline */}
					<Card>
						<CardHeader
							title={
								<span className="text-xs font-semibold text-ink-muted uppercase tracking-wide">
									{t("timeline")}
								</span>
							}
							action={
								<div className="flex items-center gap-2">
									<TimelineLogEventButton jobId={id} />
									<Link
										href={`/jobs/${id}/timeline`}
										className="text-xs text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded"
									>
										{tCommon("viewAll")} →
									</Link>
								</div>
							}
						/>
						{(timeline ?? []).length > 0 && (
							<div className="p-5">
								<ol className="space-y-3">
									{(timeline ?? []).map((t, idx) => (
										<li key={t.id} className="flex gap-3 text-sm">
											<div className="flex flex-col items-center">
												<div
													className={`w-2.5 h-2.5 rounded-full mt-0.5 ${idx === 0 ? "bg-primary" : "bg-line-strong"}`}
													aria-hidden="true"
												/>
												{idx < (timeline ?? []).length - 1 && (
													<div className="flex-1 w-px bg-line mt-1" aria-hidden="true" />
												)}
											</div>
											<div className="pb-3">
												<p className="font-medium capitalize">{t.event_type.replace(/_/g, " ")}</p>
												{t.notes && <p className="text-ink-muted text-xs mt-0.5">{t.notes}</p>}
												<p className="text-ink-faint text-xs">{formatDate(t.occurred_at)}</p>
											</div>
										</li>
									))}
								</ol>
							</div>
						)}
					</Card>

					{/* Invoices — one grand-total (master) + N termin children */}
					<JobInvoicesPanel
						jobId={id}
						jobRevenue={job.revenue ?? 0}
						invoices={invoiceList}
						dueDays={Number(settingsMap.invoice_due_days) || 7}
					/>

					{/* Payments — recordable even before an invoice exists (e.g. DP). Targets a
					    specific termin (leaf) or stays job-level when none is selected. */}
					<Card className="p-5 space-y-3">
						<h2 className="text-xs font-semibold text-ink-muted uppercase tracking-wide">
							{t("payments")}
						</h2>
						<PaymentsPanel
							jobId={id}
							totalAmount={job.revenue ?? 0}
							payments={payments ?? []}
							invoiceStatus={null}
							leafInvoices={leafInvoices}
							jobNumber={job.job_number}
							customerName={customer?.name ?? ""}
							company={pdfCompany}
							logoUrl={logoUrl}
							receiptTemplate={{
								signatureName: pdfTemplate.signatureName,
								signatureRole: pdfTemplate.signatureRole,
							}}
						/>
					</Card>

					{/* Documentation */}
					<JobMediaPanel
						jobId={id}
						initialMedia={
							(jobMedia ?? []) as {
								id: string;
								media_type: "photo" | "video" | "pdf";
								storage_path: string;
								file_name: string | null;
								caption: string | null;
								uploaded_at: string;
							}[]
						}
					/>
					{leadId && (
						<LeadSurveyReferencePanel
							leadId={leadId}
							leadPhotos={
								(leadPhotos ?? []) as Array<{
									id: string;
									media_type: "photo" | "video";
									storage_path: string;
									caption: string | null;
								}>
							}
							surveys={
								(surveys ?? []) as Array<{
									id: string;
									special_items: Array<{ type: string; qty: number; note: string }>;
									access_notes: string | null;
									notes: string | null;
									conducted_at: string | null;
									survey_media: Array<{
										id: string;
										storage_path: string;
										caption: string | null;
										media_type: string;
									}>;
								}>
							}
						/>
					)}
				</div>
			</div>
		</div>
	);
}

// Inline status actions — async so we can read translations
async function JobStatusActions({
	jobId,
	derivedStatus,
}: {
	jobId: string;
	derivedStatus: string;
}) {
	const t = await getTranslations("pages.jobDetail");
	return (
		<div className="flex gap-2 flex-wrap">
			{derivedStatus === "upcoming" && (
				<Link
					href={`/jobs/${jobId}/assignments`}
					className={buttonStyles({ variant: "secondary", size: "sm" })}
				>
					{t("assignResources")}
				</Link>
			)}
			{derivedStatus !== "cancelled" && (
				<Link
					href={`/jobs/${jobId}/expenses`}
					className={buttonStyles({ variant: "primary", size: "sm" })}
				>
					{t("expense")}
				</Link>
			)}
		</div>
	);
}
