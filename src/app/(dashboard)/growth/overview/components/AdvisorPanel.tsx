import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardHeader } from "@/components/ui";
import type { GrowthInsight } from "@/lib/growth/insights";
import { GenerateInsightsButton } from "./GenerateInsightsButton";
import { SignalSentence } from "./SignalSentence";

/**
 * Generated advice for the current period.
 *
 * The panel's rule: the model contributes ordering, rationale and action; every
 * number it talks about is rendered from the snapshot stored with that run. So a
 * stale insight cannot quote today's figures, and a wrong figure cannot enter the
 * page through the model's prose.
 *
 * Failures are shown, not hidden: a timeout or a rate limit is a fact about the
 * advice, and an owner who sees last week's insight with no warning will act on
 * last week's numbers.
 */
export async function AdvisorPanel({
	insight,
	configured,
	canAdvise,
	action,
}: {
	insight: GrowthInsight | null;
	configured: boolean;
	canAdvise: boolean;
	action: () => Promise<void>;
}) {
	const t = await getTranslations("pages.growthOverview.advisor");
	const locale = await getLocale();

	const generatedAt = insight
		? new Intl.DateTimeFormat(locale, {
				timeZone: "Asia/Jakarta",
				dateStyle: "medium",
				timeStyle: "short",
			}).format(new Date(insight.createdAt))
		: null;

	const button =
		configured && canAdvise ? (
			<GenerateInsightsButton
				action={action}
				label={insight ? t("regenerate") : t("generate")}
				pendingLabel={t("generating")}
			/>
		) : null;

	return (
		<Card>
			<CardHeader title={t("title")} action={button} />

			{!configured && <p className="px-5 pb-5 text-sm text-ink-muted">{t("notConfigured")}</p>}

			{configured && !canAdvise && (
				<p className="px-5 pb-5 text-sm text-ink-muted">{t("nothingActionable")}</p>
			)}

			{configured && canAdvise && !insight && (
				<p className="px-5 pb-5 text-sm text-ink-muted">{t("empty")}</p>
			)}

			{configured && insight && insight.status === "failed" && (
				<div className="px-5 pb-5 space-y-1">
					<p className="text-sm text-danger-text">
						{t("failed", { code: insight.errorCode ?? "UNKNOWN" })}
					</p>
					<p className="text-xs text-ink-faint">
						{t("failedAt", { date: generatedAt ?? "", model: insight.model })}
					</p>
				</div>
			)}

			{configured && insight && insight.status === "completed" && (
				<div className="px-5 pb-5 space-y-4">
					<p className="text-ink font-semibold">{insight.headline}</p>

					<ol className="space-y-3">
						{insight.items.map((item) => {
							const signal = insight.signalSnapshot.find((s) => s.type === item.signalType);
							// The finding (type + numbers) identifies the row; two missing_data
							// items differ by their source, so this stays stable across renders.
							const key = `${item.signalType}-${signal ? JSON.stringify(signal.metrics) : item.why.slice(0, 24)}`;
							return (
								<li key={key} className="rounded-lg border border-line px-3 py-2.5 space-y-1">
									{signal && (
										<p className="text-xs text-ink-muted">
											<SignalSentence type={signal.type} metrics={signal.metrics} />
										</p>
									)}
									<p className="text-sm text-ink">{item.why}</p>
									<p className="text-sm text-primary-text">{item.action}</p>
								</li>
							);
						})}
					</ol>

					<p className="text-xs text-ink-faint">
						{t("provenance", {
							model: insight.model,
							date: generatedAt ?? "",
							tokens: insight.totalTokens ?? 0,
							latency: Math.round((insight.latencyMs ?? 0) / 100) / 10,
						})}
					</p>
				</div>
			)}
		</Card>
	);
}
