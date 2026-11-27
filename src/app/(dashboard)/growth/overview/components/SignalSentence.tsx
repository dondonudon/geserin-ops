import { getLocale, getTranslations } from "next-intl/server";

/**
 * The sentence for a signal, built from its own numbers.
 *
 * Shared by the signals panel and the advisor panel on purpose. The model writes
 * the rationale and the action; the *finding* is always rendered from the numbers
 * the dashboard computed, in our words. That is what stops a generated insight
 * from restating the data incorrectly.
 */
export async function SignalSentence({
	type,
	metrics,
}: {
	type: string;
	metrics: Record<string, unknown>;
}) {
	const t = await getTranslations("pages.growthOverview.signals");
	const locale = await getLocale();
	const money = new Intl.NumberFormat(locale, {
		style: "currency",
		currency: "IDR",
		maximumFractionDigits: 0,
	});

	switch (type) {
		case "missing_data":
			return t("items.missingData", {
				source: t(`sources.${String(metrics.source)}`),
				date: String(metrics.dataFrom ?? ""),
				covered: Number(metrics.coveredDays ?? 0),
				total: Number(metrics.windowDays ?? 0),
			});
		case "spend_without_return":
			return t("items.spendWithoutReturn", {
				spend: money.format(Number(metrics.spendIdr ?? 0)),
				threshold: money.format(Number(metrics.thresholdIdr ?? 0)),
			});
		case "unattributed_leads":
			return t("items.unattributedLeads", { total: Number(metrics.totalLeads ?? 0) });
		default:
			return t("items.unknown");
	}
}
