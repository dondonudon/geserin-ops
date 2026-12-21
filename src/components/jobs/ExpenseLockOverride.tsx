"use client";
import { ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, Card, Field, FormError, Input } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

const MIN_REASON_LENGTH = 5;

/**
 * Per-job escape hatch for the settled-job expense lock. Turning it ON is
 * deliberately heavy: the operator must type the job number and give a reason
 * (both recorded on the job timeline). Turning it OFF is one click — relocking
 * is always safe.
 */
export function ExpenseLockOverride({
	jobId,
	jobNumber,
	active,
}: {
	jobId: string;
	jobNumber: string;
	/** True when the override is currently ON for this job. */
	active: boolean;
}) {
	const router = useRouter();
	const t = useTranslations("forms.expense.lockOverride");
	const tButtons = useTranslations("common.buttons");
	const [open, setOpen] = useState(false);
	const [typed, setTyped] = useState("");
	const [reason, setReason] = useState("");
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [isPending, startTransition] = useTransition();

	const confirmed = typed.trim() === jobNumber && reason.trim().length >= MIN_REASON_LENGTH;
	const busy = saving || isPending;

	function close() {
		if (busy) return;
		setOpen(false);
		setTyped("");
		setReason("");
		setError(null);
	}

	async function apply(next: boolean, note: string) {
		setSaving(true);
		setError(null);
		try {
			const supabase = createClient();
			const { error: updErr } = await supabase
				.from("jobs")
				.update({ expense_lock_override: next })
				.eq("id", jobId);
			if (updErr) throw updErr;
			const {
				data: { user },
			} = await supabase.auth.getUser();
			await supabase.from("job_timeline").insert({
				job_id: jobId,
				event_type: next ? "expense_lock_overridden" : "expense_lock_restored",
				notes: note,
				logged_by: user?.id ?? null,
			});
			setOpen(false);
			setTyped("");
			setReason("");
			startTransition(() => router.refresh());
		} catch (err: unknown) {
			setError(err instanceof Error ? err.message : "Error");
		} finally {
			setSaving(false);
		}
	}

	if (active) {
		return (
			<Card className="p-4 space-y-3 border-warning">
				<div className="flex gap-3">
					<ShieldAlert size={18} className="shrink-0 text-warning-text mt-0.5" aria-hidden="true" />
					<div className="space-y-1">
						<p className="text-sm font-semibold text-ink">{t("activeTitle")}</p>
						<p className="text-sm text-ink-muted">{t("activeBody")}</p>
					</div>
				</div>
				{error && <FormError>{error}</FormError>}
				<Button
					type="button"
					variant="secondary"
					size="sm"
					loading={busy}
					disabled={busy}
					onClick={() => apply(false, t("restoredNote"))}
				>
					{t("restore")}
				</Button>
			</Card>
		);
	}

	return (
		<>
			<div className="flex items-center justify-between gap-3 px-1">
				<p className="text-xs text-ink-faint">{t("hint")}</p>
				<Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
					{t("open")}
				</Button>
			</div>

			{open && (
				<div
					role="dialog"
					aria-modal="true"
					aria-label={t("dialogTitle")}
					className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50"
					onKeyDown={(e) => {
						if (e.key === "Escape") close();
					}}
				>
					<div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-surface border border-line p-5 shadow-token-md space-y-4">
						<h3 className="text-base font-semibold text-ink">{t("dialogTitle")}</h3>
						<div className="flex gap-3 rounded-xl bg-warning/10 border border-warning/30 p-4">
							<ShieldAlert size={18} className="shrink-0 text-warning mt-0.5" aria-hidden="true" />
							<p className="text-sm text-ink-muted">{t("dialogWarning")}</p>
						</div>

						<Field
							label={t("reasonLabel")}
							htmlFor="lock-override-reason"
							hint={t("reasonHint", { min: MIN_REASON_LENGTH })}
						>
							<Input
								id="lock-override-reason"
								value={reason}
								onChange={(e) => setReason(e.target.value)}
								autoComplete="off"
								disabled={busy}
							/>
						</Field>

						<Field
							label={t("typeLabel", { jobNumber })}
							htmlFor="lock-override-confirm"
							hint={t("typeHint")}
						>
							<Input
								id="lock-override-confirm"
								value={typed}
								onChange={(e) => setTyped(e.target.value)}
								placeholder={jobNumber}
								autoComplete="off"
								autoCapitalize="off"
								spellCheck={false}
								disabled={busy}
							/>
						</Field>

						{error && <FormError>{error}</FormError>}

						<div className="flex flex-col gap-2">
							<Button
								type="button"
								variant="danger"
								size="md"
								className="w-full"
								loading={busy}
								disabled={!confirmed || busy}
								onClick={() => apply(true, reason.trim())}
							>
								{busy ? tButtons("saving") : t("confirm")}
							</Button>
							<Button
								type="button"
								variant="secondary"
								size="md"
								className="w-full"
								disabled={busy}
								onClick={close}
							>
								{t("cancel")}
							</Button>
						</div>
					</div>
				</div>
			)}
		</>
	);
}
