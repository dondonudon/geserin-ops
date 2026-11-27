import { AlertTriangle } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardHeader } from "@/components/ui";
import type { FunnelStep, SourceCoverage } from "@/lib/growth/funnel";

/**
 * The funnel, rendered as a vertical chain with explicit breaks.
 *
 * Two rules decide what this component is allowed to draw:
 *
 *  - A stage whose source does not cover the window renders as a **gap**, never
 *    as a number and never as a bar. A partial figure would be read as a drop.
 *  - A step ratio is only drawn between stages in the same chain. Search clicks
 *    and site sessions are different populations; CRM leads and GA4 events are
 *    different systems. Where a chain breaks, the break says so in words instead
 *    of implying a conversion that was never measured.
 */
export async function FunnelFlow({
	steps,
	websiteLeads,
}: {
	steps: FunnelStep[];
	websiteLeads: { total: number; website: number };
}) {
	const t = await getTranslations("pages.growthOverview.funnel");
	const locale = await getLocale();

	const int = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
	const money = new Intl.NumberFormat(locale, {
		style: "currency",
		currency: "IDR",
		maximumFractionDigits: 0,
	});
	const pct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });

	const format = (step: FunnelStep, value: number) =>
		step.kind === "money" ? money.format(value) : int.format(value);

	const gapHint = (coverage: SourceCoverage) => {
		if (!coverage.dataFrom) return t("gapNever");
		return t("gapSince", {
			date: coverage.dataFrom,
			covered: coverage.coveredDays,
			total: coverage.windowDays,
		});
	};

	const breakText = (previousChain: string | undefined, chain: string) => {
		if (previousChain === "search" && chain === "site") {
			return t("breaks.searchToSite");
		}
		if (previousChain === "site" && chain === "business") {
			return t("breaks.siteToBusiness", {
				website: websiteLeads.website,
				total: websiteLeads.total,
			});
		}
		return t("breaks.generic");
	};

	return (
		<Card>
			<CardHeader
				title={t("title")}
				action={<span className="text-xs text-ink-muted">{t("caption")}</span>}
			/>
			<ol className="px-5 pb-5 space-y-1">
				{steps.map((step, index) => {
					const previous = index > 0 ? steps[index - 1] : undefined;

					return (
						<li key={step.key}>
							{step.chainBreakBefore && previous && (
								<div className="my-3 flex items-start gap-2 rounded-lg border border-dashed border-line px-3 py-2">
									<AlertTriangle size={14} className="text-ink-faint mt-0.5 shrink-0" aria-hidden />
									<p className="text-xs text-ink-muted">{breakText(previous.chain, step.chain)}</p>
								</div>
							)}

							<div className="flex items-baseline justify-between gap-4 rounded-lg px-3 py-2.5">
								<div className="min-w-0">
									<p
										className={
											step.measurable ? "text-ink font-medium" : "text-ink-muted font-medium"
										}
									>
										{t(`stages.${step.key}`)}
									</p>
									<p className="text-xs text-ink-faint">
										{t(`sources.${step.coverage.source}`)} · {t(`chains.${step.chain}`)}
									</p>
								</div>

								<div className="text-right shrink-0">
									{step.measurable ? (
										<p className="text-ink font-semibold tabular-nums">
											{format(step, step.value)}
										</p>
									) : (
										<>
											{/* Muted, never bold, and never paired with a step ratio: a
											    partial figure is information only as long as it cannot be
											    read as a complete one. */}
											<p className="text-ink-faint font-semibold tabular-nums">
												{step.coverage.dataFrom ? format(step, step.value) : "—"}
											</p>
											<p className="text-xs text-ink-faint max-w-[16rem]">
												{gapHint(step.coverage)}
											</p>
										</>
									)}
								</div>
							</div>

							{/* Inside a chain only: a rate across a chain break would be fiction. */}
							{step.measurable && step.step && step.step.value !== null && (
								<p className="pl-3 pb-1 text-xs text-ink-muted tabular-nums">
									{t("step", { value: pct.format(step.step.value) })}
								</p>
							)}
							{step.measurable && step.perUnit && step.perUnit.value !== null && (
								<p className="pl-3 pb-1 text-xs text-ink-muted tabular-nums">
									{t("perUnit", { value: money.format(step.perUnit.value) })}
								</p>
							)}
						</li>
					);
				})}
			</ol>
		</Card>
	);
}
