import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardHeader } from "@/components/ui";
import type { DailyPoint } from "@/lib/ga4/metrics";

/**
 * Daily sessions, inline SVG — no chart dependency, same approach as the SEO
 * keyword trend.
 *
 * The one rule this chart exists to honour: **days with no data are not drawn as
 * zero.** GA4's batch pipeline lags 24–48 h and the sync window stops before
 * that, so a missing day means "not collected yet", not "nobody visited".
 * Plotting it as 0 would draw a cliff that never happened. Because the X axis is
 * scaled by real dates, an absent day shows up as a wider gap instead.
 *
 * Rendered on the server: hover text comes from native `<title>` elements, so
 * there is no client bundle for a chart this simple.
 */

const W = 720;
const H = 220;
const PAD = { left: 38, right: 16, top: 14, bottom: 26 };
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

export async function Ga4TrendChart({ points }: { points: DailyPoint[] }) {
	const t = await getTranslations("pages.ga4.trend");
	const locale = await getLocale();

	if (points.length === 0) {
		return (
			<Card>
				<CardHeader title={t("title")} />
				<p className="px-5 py-8 text-sm text-ink-muted text-center">{t("empty")}</p>
			</Card>
		);
	}

	const numFmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	const dateFmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });

	const days = points.map((point) => dayMs(point.date));
	const minDay = Math.min(...days);
	const maxDay = Math.max(...days);
	const singleDay = maxDay === minDay;

	const ticks = niceTicks(Math.max(...points.map((point) => point.sessions)));
	const yTop = ticks[ticks.length - 1] ?? 1;

	const x = (day: number) =>
		singleDay ? PAD.left + INNER_W / 2 : PAD.left + ((day - minDay) / (maxDay - minDay)) * INNER_W;
	const y = (value: number) => PAD.top + INNER_H - (value / yTop) * INNER_H;

	const path = points
		.map(
			(point, index) =>
				`${index === 0 ? "M" : "L"}${x(days[index]).toFixed(1)},${y(point.sessions).toFixed(1)}`,
		)
		.join(" ");
	const area = `${path} L${x(days[days.length - 1]).toFixed(1)},${(PAD.top + INNER_H).toFixed(1)} L${x(days[0]).toFixed(1)},${(PAD.top + INNER_H).toFixed(1)} Z`;

	const last = points[points.length - 1];
	const lastX = x(days[days.length - 1]);
	const lastY = y(last.sessions);

	// X labels: first, middle and last date — enough to orient without crowding.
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
						total: numFmt.format(points.reduce((sum, point) => sum + point.sessions, 0)),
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
								{numFmt.format(tick)}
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
							cy={y(point.sessions)}
							r={2.5}
							className="fill-primary"
						>
							<title>{`${fmtDay(index)}: ${numFmt.format(point.sessions)}`}</title>
						</circle>
					))}

					{/* Direct-label the latest value: the number people actually came for. */}
					<circle cx={lastX} cy={lastY} r={4} className="fill-primary" />
					<text
						x={Math.min(lastX, W - PAD.right - 24)}
						y={Math.max(lastY - 10, PAD.top + 10)}
						textAnchor="middle"
						className="fill-ink text-[10px] font-semibold"
					>
						{numFmt.format(last.sessions)}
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
