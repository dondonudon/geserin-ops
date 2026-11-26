import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardHeader } from "@/components/ui";
import type { DailySpendPoint } from "@/lib/google-ads/metrics";

/**
 * Daily spend, inline SVG — no chart dependency, same approach as the SEO and
 * GA4 charts.
 *
 * The rule this chart exists to honour: **days with no rows are not drawn as
 * zero.** The sync only writes days Ads actually reported, so a missing day means
 * "nothing collected yet", not "we spent nothing". Plotting it as 0 would draw a
 * cliff in the spend line that never happened. Because the X axis is scaled by
 * real dates, an absent day shows up as a wider gap instead.
 */

const W = 720;
const H = 220;
const PAD = { left: 46, right: 16, top: 14, bottom: 26 };
const INNER_W = W - PAD.left - PAD.right;
const INNER_H = H - PAD.top - PAD.bottom;

const dayMs = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** Round "nice" ticks from 0 to at or above `max` (1/2/5 × 10ⁿ steps). */
function niceTicks(max: number, target = 4): number[] {
	if (max <= 0) return [0, 1];
	const step0 = max / target;
	const mag = 10 ** Math.floor(Math.log10(step0));
	const norm = step0 / mag;
	const step = (norm >= 5 ? 5 : norm >= 2 ? 2 : 1) * mag;
	const top = Math.ceil(max / step) * step;
	const ticks: number[] = [];
	for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
	return ticks;
}

export async function AdsTrendChart({ points }: { points: DailySpendPoint[] }) {
	const t = await getTranslations("pages.ads.trend");
	const locale = await getLocale();

	if (points.length === 0) {
		return (
			<Card>
				<CardHeader title={t("title")} />
				<p className="px-5 py-8 text-sm text-ink-muted text-center">{t("empty")}</p>
			</Card>
		);
	}

	// Compact for axis ticks ("25 rb"), exact everywhere else.
	const axis = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
	const money = new Intl.NumberFormat(locale, {
		style: "currency",
		currency: "IDR",
		maximumFractionDigits: 0,
	});
	const dateFmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });

	const days = points.map((point) => dayMs(point.date));
	const minDay = Math.min(...days);
	const maxDay = Math.max(...days);
	const singleDay = maxDay === minDay;

	const ticks = niceTicks(Math.max(...points.map((point) => point.spendIdr)));
	const yTop = ticks[ticks.length - 1] ?? 1;

	const x = (day: number) =>
		singleDay ? PAD.left + INNER_W / 2 : PAD.left + ((day - minDay) / (maxDay - minDay)) * INNER_W;
	const y = (value: number) => PAD.top + INNER_H - (value / yTop) * INNER_H;

	const path = points
		.map(
			(point, index) =>
				`${index === 0 ? "M" : "L"}${x(days[index]).toFixed(1)},${y(point.spendIdr).toFixed(1)}`,
		)
		.join(" ");
	const area = `${path} L${x(days[days.length - 1]).toFixed(1)},${(PAD.top + INNER_H).toFixed(1)} L${x(days[0]).toFixed(1)},${(PAD.top + INNER_H).toFixed(1)} Z`;

	const last = points[points.length - 1];
	const lastX = x(days[days.length - 1]);
	const lastY = y(last.spendIdr);

	const labelIndexes = Array.from(
		new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]),
	);
	const fmtDay = (index: number) => dateFmt.format(new Date(`${points[index].date}T00:00:00Z`));

	return (
		<Card>
			<CardHeader
				title={t("title")}
				action={<span className="text-xs text-ink-muted">{t("caption")}</span>}
			/>
			<div className="p-4">
				<svg
					viewBox={`0 0 ${W} ${H}`}
					className="w-full h-auto"
					role="img"
					aria-label={t("aria", {
						from: fmtDay(0),
						to: fmtDay(points.length - 1),
						total: money.format(points.reduce((total, point) => total + point.spendIdr, 0)),
					})}
				>
					{ticks.map((tick) => (
						<g key={tick}>
							<line
								x1={PAD.left}
								x2={W - PAD.right}
								y1={y(tick)}
								y2={y(tick)}
								className="stroke-line"
								strokeDasharray={tick === 0 ? undefined : "3 4"}
							/>
							<text
								x={PAD.left - 8}
								y={y(tick) + 4}
								textAnchor="end"
								className="fill-ink-faint text-[10px]"
							>
								{axis.format(tick)}
							</text>
						</g>
					))}

					<path d={area} className="fill-primary" opacity={0.12} />
					<path
						d={path}
						fill="none"
						className="stroke-primary"
						strokeWidth={2}
						strokeLinejoin="round"
						strokeLinecap="round"
					/>

					{points.map((point, index) => (
						<circle
							key={point.date}
							cx={x(days[index])}
							cy={y(point.spendIdr)}
							r={2.5}
							className="fill-primary"
						>
							<title>{`${fmtDay(index)}: ${money.format(point.spendIdr)}`}</title>
						</circle>
					))}

					<circle cx={lastX} cy={lastY} r={4} className="fill-primary" />
					<text
						x={Math.min(lastX, W - PAD.right - 34)}
						y={Math.max(lastY - 10, PAD.top + 10)}
						textAnchor="middle"
						className="fill-ink text-[10px] font-semibold"
					>
						{axis.format(last.spendIdr)}
					</text>

					{labelIndexes.map((index) => (
						<text
							key={points[index].date}
							x={x(days[index])}
							y={H - 8}
							textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}
							className="fill-ink-faint text-[10px]"
						>
							{fmtDay(index)}
						</text>
					))}
				</svg>
			</div>
		</Card>
	);
}
