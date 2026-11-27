import { Banknote, Briefcase, Target, Wallet } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Stat, type Tone } from "@/components/ui";
import { type CoverageMap, periodChange, type SourceCoverage } from "@/lib/growth/funnel";
import type { GrowthSnapshot } from "@/lib/growth/queries";

type Props = {
	current: GrowthSnapshot;
	previous: GrowthSnapshot;
	coverage: CoverageMap;
	previousCoverage: CoverageMap;
};

/**
 * The four numbers worth reading first.
 *
 * Ads spend is deliberately first and deliberately allowed to look incomplete: it
 * shows a *muted* figure with "1 of 28 days" rather than a green delta, because a
 * spend total that only covers one day must not be compared with a 28-day period.
 * Every other card is gated on the same rule.
 */
export async function FunnelKpis({ current, previous, coverage, previousCoverage }: Props) {
	const t = await getTranslations("pages.growthOverview.kpi");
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

	const delta = (
		cur: number,
		prev: number,
		curCoverage: SourceCoverage | undefined,
		prevCoverage: SourceCoverage | undefined,
	): { text: string; tone: Tone } => {
		// Comparing two periods where one is incomplete is not a comparison.
		if (!curCoverage?.sufficient || !prevCoverage?.sufficient) {
			return { text: t("notComparable"), tone: "neutral" };
		}
		const change = periodChange(cur, prev);
		if (change === null) return { text: t("new"), tone: "positive" };
		if (change === 0) return { text: t("noChange"), tone: "neutral" };
		return {
			text: `${signedPct.format(change)} ${t("vsPrevious")}`,
			tone: change > 0 ? "positive" : "danger",
		};
	};

	const adsCoverage = coverage.ads;
	const adsNote = adsCoverage?.sufficient
		? delta(current.ads.spendIdr, previous.ads.spendIdr, adsCoverage, previousCoverage.ads)
		: {
				text: t("daysOfData", {
					covered: adsCoverage?.coveredDays ?? 0,
					total: adsCoverage?.windowDays ?? 0,
				}),
				tone: "neutral" as Tone,
			};

	const leads = delta(
		current.leads.total,
		previous.leads.total,
		coverage.leads,
		previousCoverage.leads,
	);
	const jobs = delta(
		current.jobs.delivered,
		previous.jobs.delivered,
		coverage.jobs,
		previousCoverage.jobs,
	);
	const revenue = delta(
		current.jobs.revenueIdr,
		previous.jobs.revenueIdr,
		coverage.jobs,
		previousCoverage.jobs,
	);

	return (
		<section className="grid grid-cols-2 xl:grid-cols-4 gap-4">
			<Stat
				icon={<Wallet size={16} />}
				label={t("adsSpend")}
				value={money.format(current.ads.spendIdr)}
				sub={adsNote.text}
				tone={adsNote.tone}
			/>
			<Stat
				icon={<Target size={16} />}
				label={t("leads")}
				value={int.format(current.leads.total)}
				sub={leads.text}
				tone={leads.tone}
			/>
			<Stat
				icon={<Briefcase size={16} />}
				label={t("jobs")}
				value={int.format(current.jobs.delivered)}
				sub={jobs.text}
				tone={jobs.tone}
			/>
			<Stat
				icon={<Banknote size={16} />}
				label={t("revenue")}
				value={money.format(current.jobs.revenueIdr)}
				sub={revenue.text}
				tone={revenue.tone}
			/>
		</section>
	);
}
