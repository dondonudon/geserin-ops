import { Activity, MousePointerClick, Target, Users } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Stat, type Tone } from "@/components/ui";
import { type Ga4Totals, percentChange } from "@/lib/ga4/metrics";

type Props = { current: Ga4Totals; previous: Ga4Totals };

/** KPI cards: current-period value + comparison against the previous period. */
export async function Ga4SummaryCards({ current, previous }: Props) {
	const t = await getTranslations("pages.ga4.kpi");
	const locale = await getLocale();

	const int = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
	const dec = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	const pct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
	const signedPct = new Intl.NumberFormat(locale, {
		style: "percent",
		maximumFractionDigits: 1,
		signDisplay: "exceptZero",
	});

	/** Shared delta rendering — same wording as the SEO tab, on purpose. */
	const delta = (cur: number, prev: number): { text: string; tone: Tone } => {
		const change = percentChange(cur, prev);
		if (change === null) return { text: t("new"), tone: "positive" };
		if (change === 0) return { text: t("noChange"), tone: "neutral" };
		return {
			text: `${signedPct.format(change)} ${t("vsPrevious")}`,
			tone: change > 0 ? "positive" : "danger",
		};
	};

	const sessions = delta(current.sessions, previous.sessions);
	const users = delta(current.activeUsers, previous.activeUsers);
	const conversions = delta(current.conversions, previous.conversions);
	const engagement = delta(current.engagementRate, previous.engagementRate);

	return (
		<section className="grid grid-cols-2 xl:grid-cols-4 gap-4">
			<Stat
				icon={<MousePointerClick size={16} />}
				label={t("sessions")}
				value={int.format(current.sessions)}
				sub={sessions.text}
				tone={sessions.tone}
			/>
			<Stat
				icon={<Users size={16} />}
				label={t("activeUsers")}
				value={int.format(current.activeUsers)}
				sub={users.text}
				tone={users.tone}
			/>
			<Stat
				icon={<Target size={16} />}
				label={t("conversions")}
				value={dec.format(current.conversions)}
				sub={conversions.text}
				tone={conversions.tone}
			/>
			<Stat
				icon={<Activity size={16} />}
				label={t("engagementRate")}
				value={pct.format(current.engagementRate)}
				sub={engagement.text}
				tone={engagement.tone}
			/>
		</section>
	);
}
