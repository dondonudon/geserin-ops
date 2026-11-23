"use client";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { updateProposalCustomFields } from "@/app/(dashboard)/proposals/[id]/actions";
import { Button, Card, CardHeader, Field, Input, Textarea } from "@/components/ui";
import type { ProposalCustomFields } from "@/lib/proposalCustomFields";

export function ProposalCustomFieldsEditor({
	proposalId,
	initial,
}: {
	proposalId: string;
	initial: ProposalCustomFields;
}) {
	const t = useTranslations("panels.proposalCustomFields");
	const tButtons = useTranslations("common.buttons");
	const [isPending, startTransition] = useTransition();
	const [saved, setSaved] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const [fields, setFields] = useState<ProposalCustomFields>(initial);

	function set(key: keyof ProposalCustomFields, value: string) {
		setSaved(false);
		setFields((prev) => ({ ...prev, [key]: value }));
	}

	function setBankPage(checked: boolean) {
		setSaved(false);
		setFields((prev) => ({ ...prev, include_bank_details: checked }));
	}

	function handleSave() {
		setError(null);
		setSaved(false);
		const cleaned: ProposalCustomFields = {};
		if (fields.price_suffix?.trim()) cleaned.price_suffix = fields.price_suffix.trim();
		if (fields.custom_conditions?.trim())
			cleaned.custom_conditions = fields.custom_conditions.trim();
		if (fields.override_services?.trim())
			cleaned.override_services = fields.override_services.trim();
		if (fields.include_bank_details) cleaned.include_bank_details = true;

		startTransition(async () => {
			try {
				await updateProposalCustomFields(proposalId, cleaned);
				setSaved(true);
			} catch (e) {
				setError(e instanceof Error ? e.message : t("saveError"));
			}
		});
	}

	return (
		<Card>
			<CardHeader title={<span className="uppercase tracking-wide text-xs">{t("title")}</span>} />
			<div className="p-5 space-y-4">
				<Field label={t("priceSuffixLabel")} hint={t("priceSuffixHint")}>
					<Input
						value={fields.price_suffix ?? ""}
						onChange={(e) => set("price_suffix", e.target.value)}
						placeholder={t("priceSuffixPlaceholder")}
					/>
				</Field>

				<Field label={t("customConditionsLabel")} hint={t("customConditionsHint")}>
					<Textarea
						value={fields.custom_conditions ?? ""}
						onChange={(e) => set("custom_conditions", e.target.value)}
						rows={3}
						placeholder={t("customConditionsPlaceholder")}
					/>
				</Field>

				<Field label={t("overrideServicesLabel")} hint={t("overrideServicesHint")}>
					<Textarea
						value={fields.override_services ?? ""}
						onChange={(e) => set("override_services", e.target.value)}
						rows={4}
						placeholder={t("overrideServicesPlaceholder")}
					/>
				</Field>

				<div>
					<span className="block text-sm font-medium mb-1.5 text-ink">{t("bankPageLabel")}</span>
					<label
						htmlFor="include-bank-details"
						className="flex items-center gap-2 cursor-pointer select-none"
					>
						<input
							id="include-bank-details"
							type="checkbox"
							checked={Boolean(fields.include_bank_details)}
							onChange={(e) => setBankPage(e.target.checked)}
							className="rounded border-line-strong text-primary focus-visible:ring-[var(--ring)]"
						/>
						<span className="text-sm text-ink">{t("includeBankDetails")}</span>
					</label>
					<p className="text-xs text-ink-faint mt-1">{t("includeBankDetailsHint")}</p>
				</div>

				<div className="flex items-center gap-3 pt-1">
					<Button onClick={handleSave} loading={isPending} size="sm">
						{isPending ? tButtons("saving") : t("save")}
					</Button>
					{saved && <span className="text-sm text-success-text">{t("saved")}</span>}
					{error && <span className="text-sm text-danger-text">{error}</span>}
				</div>
			</div>
		</Card>
	);
}
