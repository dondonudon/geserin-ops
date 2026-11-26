import { Coins, Eye, MousePointerClick, Target } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Stat, type Tone } from "@/components/ui";
import { type AdsTotals, percentChange } from "@/lib/google-ads/metrics";

type Props = { current: AdsTotals; previous: AdsTotals };

/**
 * KPI cards: current-period value + comparison against the previous period.
 *
 * Tone is per-metric, not "up is green". More spend is not good news by itself,
 * so spend reports a neutral delta; a rising CPC is the one number here that is
 * straightforwardly bad. Getting this wrong would make the dashboard editorialise
 * about spend it has no conversion data to judge.
 */
export async function AdsSummaryCards({ current, previous }: Props) {
	const t = await getTranslations("pages.ads.kpi");
	const locale = await getLocale();

	const int = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
	const money = new Intl.NumberFormat(locale, {
		style: "currency",
		currency: "IDR",
		maximumFractionDigits: 0,
	});
	const signedPct = new Intl.NumberFormat(locale, {
		style: "percent",
		maximumFractionDigits: 1,
		signDisplay: "exceptZero",
	});

	type Direction = "up-good" | "up-bad" | "neutral";

	const delta = (cur: number, prev: number, direction: Direction): { text: string; tone: Tone } => {
		const change = percentChange(cur, prev);
		if (change === null) return { text: t("new"), tone: "positive" };
		if (change === 0) return { text: t("noChange"), tone: "neutral" };

		const tone: Tone =
			direction === "neutral"
				? "neutral"
				: change > 0 === (direction === "up-good")
					? "positive"
					: "danger";
		return { text: `${signedPct.format(change)} ${t("vsPrevious")}`, tone };
	};

	const spend = delta(current.spendIdr, previous.spendIdr, "neutral");
	const impressions = delta(current.impressions, previous.impressions, "up-good");
	const clicks = delta(current.clicks, previous.clicks, "up-good");
	const cpc = delta(current.cpcIdr, previous.cpcIdr, "up-bad");

	return (
		<section className="grid grid-cols-2 xl:grid-cols-4 gap-4">
			<Stat
				icon={<Coins size={16} />}
				label={t("spend")}
				value={money.format(current.spendIdr)}
				sub={spend.text}
				tone={spend.tone}
			/>
			<Stat
				icon={<Eye size={16} />}
				label={t("impressions")}
				value={int.format(current.impressions)}
				sub={impressions.text}
				tone={impressions.tone}
			/>
			<Stat
				icon={<MousePointerClick size={16} />}
				label={t("clicks")}
				value={int.format(current.clicks)}
				sub={clicks.text}
				tone={clicks.tone}
			/>
			<Stat
				icon={<Target size={16} />}
				label={t("cpc")}
				value={money.format(current.cpcIdr)}
				sub={cpc.text}
				tone={cpc.tone}
			/>
		</section>
	);
}
