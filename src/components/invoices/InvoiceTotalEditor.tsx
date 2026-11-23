"use client";
import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { NumericInput } from "@/components/shared/NumericInput";
import { Button, FormError, Money } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah } from "@/lib/utils";

const CONTROL_CLASS =
	"w-40 rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-faint transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:border-transparent disabled:opacity-60 disabled:cursor-not-allowed";

/**
 * Inline editor for an invoice's own `total_amount`, shown on the invoice detail
 * total row. Two shapes:
 *  - **standalone** (no children): the total is the real billed amount, edited
 *    here for post-issue discounts / scope changes.
 *  - **split master** (has children): the total is a *container* equal to
 *    `jobs.revenue`. `expectedTotal` is passed in and the free edit is replaced
 *    by a sync action, so a master can no longer drift away from the job revenue
 *    it is meant to total (job adjustments do not touch invoices).
 * Write goes straight to PostgREST; the DB `after_invoice_total_change` trigger
 * (migration 012) re-derives status, so lowering total to match paid → 'paid'.
 */
export function InvoiceTotalEditor({
	invoiceId,
	jobId,
	invoiceNumber,
	total,
	paid,
	editable,
	expectedTotal,
}: {
	invoiceId: string;
	jobId: string;
	invoiceNumber: string;
	total: number;
	paid: number;
	editable: boolean;
	/** Container total this invoice should equal (jobs.revenue) when it is a split master. */
	expectedTotal?: number | null;
}) {
	const router = useRouter();
	const tCommonButtons = useTranslations("common.buttons");
	const tPage = useTranslations("pages.invoiceDetail");
	const [isPending, startTransition] = useTransition();
	const [editing, setEditing] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [amount, setAmount] = useState(String(total));

	// Container master: derived from job revenue, so the pencil is replaced by a
	// sync action and the only legal write is "catch up to revenue".
	const expected = expectedTotal ?? null;
	const isContainer = expected != null;
	const drifted = isContainer && expected !== total;

	if (!editable) return <Money value={total} tone="positive" />;

	async function handleSave(e: React.FormEvent) {
		e.preventDefault();
		const n = Number(amount);
		if (!n || n <= 0) return;
		// Floor mirror of the DB guard (migration 013): never below cash collected.
		if (n < paid) {
			setError(tPage("belowPaid", { paid: formatRupiah(paid) }));
			return;
		}
		setSaving(true);
		setError(null);
		try {
			const supabase = createClient();
			const { error: updErr } = await supabase
				.from("invoices")
				.update({ total_amount: n })
				.eq("id", invoiceId);
			if (updErr) throw updErr;
			// Audit trail: record the total change on the job timeline.
			const {
				data: { user },
			} = await supabase.auth.getUser();
			await supabase.from("job_timeline").insert({
				job_id: jobId,
				event_type: "invoice_total_edited",
				notes: `${invoiceNumber}: ${formatRupiah(total)} → ${formatRupiah(n)}`,
				logged_by: user?.id ?? null,
			});
			setEditing(false);
			startTransition(() => router.refresh());
		} catch (err: unknown) {
			setError(err instanceof Error ? err.message : "Error");
		} finally {
			setSaving(false);
		}
	}

	/**
	 * Split master: the container total must equal `jobs.revenue`. A job adjustment
	 * changes revenue without touching invoices, so this is the one-click catch-up
	 * (mirrors the migration-013 audit trail).
	 */
	async function handleSyncToRevenue(e: React.MouseEvent) {
		e.preventDefault();
		if (expected == null || expected === total) return;
		setSaving(true);
		setError(null);
		try {
			const supabase = createClient();
			const { error: updErr } = await supabase
				.from("invoices")
				.update({ total_amount: expected })
				.eq("id", invoiceId);
			if (updErr) throw updErr;
			const {
				data: { user },
			} = await supabase.auth.getUser();
			await supabase.from("job_timeline").insert({
				job_id: jobId,
				event_type: "invoice_total_edited",
				notes: `${invoiceNumber}: ${formatRupiah(total)} → ${formatRupiah(expected)} (sync to job revenue)`,
				logged_by: user?.id ?? null,
			});
			startTransition(() => router.refresh());
		} catch (err: unknown) {
			setError(err instanceof Error ? err.message : "Error");
		} finally {
			setSaving(false);
		}
	}

	if (isContainer) {
		return (
			<span className="flex flex-col items-end gap-1">
				<span className="flex items-center gap-2">
					<Money value={total} tone="positive" />
					{drifted && (
						<Button
							type="button"
							variant="secondary"
							size="sm"
							loading={saving}
							disabled={saving || isPending}
							onClick={handleSyncToRevenue}
						>
							{tPage("syncToRevenue", { revenue: formatRupiah(expected) })}
						</Button>
					)}
				</span>
				{error && <FormError>{error}</FormError>}
			</span>
		);
	}

	if (editing) {
		return (
			<div className="flex flex-col items-end gap-1">
				<form onSubmit={handleSave} className="flex items-center gap-2" autoComplete="off">
					<NumericInput
						value={Number(amount) || 0}
						onChange={(v) => setAmount(v > 0 ? String(v) : "")}
						className={CONTROL_CLASS}
						required
					/>
					<Button
						type="submit"
						variant="primary"
						size="sm"
						loading={saving}
						disabled={saving || isPending}
					>
						{saving ? tCommonButtons("saving") : tCommonButtons("save")}
					</Button>
					<Button
						type="button"
						variant="secondary"
						size="sm"
						onClick={() => {
							setEditing(false);
							setAmount(String(total));
							setError(null);
						}}
						disabled={saving || isPending}
					>
						{tCommonButtons("cancel")}
					</Button>
				</form>
				{error && <FormError>{error}</FormError>}
			</div>
		);
	}

	return (
		<span className="flex items-center gap-2">
			<Money value={total} tone="positive" />
			<button
				type="button"
				onClick={() => {
					setAmount(String(total));
					setEditing(true);
				}}
				disabled={isPending}
				aria-label={tCommonButtons("edit")}
				className="text-ink-faint hover:text-ink transition-colors disabled:opacity-60"
			>
				<Pencil size={14} aria-hidden="true" />
			</button>
		</span>
	);
}
