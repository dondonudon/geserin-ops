import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardHeader } from "@/components/ui";
import type { Signal } from "@/lib/growth/signals";

/**
 * Cross-source findings. Every rule that produced a signal also produced the
 * numbers behind it, so the sentence here is derived from those numbers rather
 * than generated: nothing in this panel is prose the analyst has to trust.
 *
 * An empty list is a valid, good state — it means no rule fired, not that
 * nothing ran.
 */
export async function GrowthSignals({ signals }: { signals: Signal[] }) {
	const t = await getTranslations("pages.growthOverview.signals");
	const locale = await getLocale();

	const money = new Intl.NumberFormat(locale, {
		style: "currency",
		currency: "IDR",
		maximumFractionDigits: 0,
	});

	const describe = (signal: Signal): string => {
		const metrics = signal.metrics;
		switch (signal.type) {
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
				return t("items.unattributedLeads", {
					total: Number(metrics.totalLeads ?? 0),
				});
			default:
				return t("items.unknown");
		}
	};

	return (
		<Card>
			<CardHeader
				title={t("title")}
				action={<span className="text-xs text-ink-muted">{t("caption")}</span>}
			/>
			{signals.length === 0 ? (
				<p className="px-5 py-6 text-sm text-ink-muted">{t("empty")}</p>
			) : (
				<ul className="px-5 pb-5 space-y-2">
					{signals.map((signal) => (
						<li
							key={`${signal.type}-${JSON.stringify(signal.metrics)}`}
							className="flex items-start gap-3 rounded-lg border border-line px-3 py-2.5"
						>
							<span
								className={
									signal.priority === "high"
										? "mt-1.5 h-2 w-2 shrink-0 rounded-full bg-danger"
										: "mt-1.5 h-2 w-2 shrink-0 rounded-full bg-warning"
								}
								aria-hidden
							/>
							<div className="min-w-0">
								<p className="text-sm text-ink">{describe(signal)}</p>
								<p className="text-xs text-ink-faint">{t(`priority.${signal.priority}`)}</p>
							</div>
						</li>
					))}
				</ul>
			)}
		</Card>
	);
}
