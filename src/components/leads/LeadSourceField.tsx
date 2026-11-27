"use client";

import { useTranslations } from "next-intl";
import { Field, Select } from "@/components/ui";
import { LEAD_SOURCES } from "@/lib/leadSource";

/**
 * Records where a hand-entered lead came from.
 *
 * Inline select rather than a modal or a text box: the operator is already
 * looking at the WhatsApp chat when they type the lead in, so the `[Ref: GADS]`
 * tag is directly above the form. The empty option means "not recorded" and is
 * the default, because inventing a source is worse than leaving it blank.
 */
export function LeadSourceField({
	id,
	value,
	onChange,
	className,
}: {
	id: string;
	value: string;
	onChange: (value: string) => void;
	className?: string;
}) {
	const t = useTranslations("forms.lead");
	const tSource = useTranslations("entity.leadSource");

	return (
		<Field label={t("source")} htmlFor={id} hint={t("sourceHint")} className={className}>
			<Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
				<option value="">{t("sourceUnset")}</option>
				{LEAD_SOURCES.map((source) => (
					<option key={source} value={source}>
						{tSource(source)}
					</option>
				))}
			</Select>
		</Field>
	);
}
