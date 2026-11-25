/**
 * Pure GA4 rollups for the analytics dashboard. No I/O — unit-tested directly.
 *
 * The rule that matters here: **rates are weighted, never averaged.** An
 * unweighted mean of daily engagement rates counts a 1-session day the same as a
 * 400-session day, which is how a dashboard ends up disagreeing with the GA4 UI
 * it is supposed to mirror. Every percentage below is reweighted on sessions.
 */

export type Ga4MetricRow = {
	metric_date: string;
	sessions: number;
	active_users: number;
	conversions: number;
	engagement_rate: number;
};

export type Ga4ChannelRow = Ga4MetricRow & { channel_group: string };
export type Ga4SourceRow = Ga4MetricRow & { source: string; medium: string };

export type Ga4Totals = {
	sessions: number;
	activeUsers: number;
	conversions: number;
	/** Sessions-weighted engagement rate; 0 when there are no sessions. */
	engagementRate: number;
};

/**
 * Percentage change against the previous period.
 *
 * Returns `null` when there is no baseline to compare against (previous = 0), so
 * callers can say "New" instead of rendering "+∞%" or a misleading "+100%".
 * This mirrors the Search Console metric guard deliberately — two tabs in the
 * same section should not disagree about what a zero baseline means.
 */
export function percentChange(current: number, previous: number): number | null {
	if (previous === 0) return null;
	return (current - previous) / previous;
}

/** Sessions-weighted mean of a per-row rate. */
function weightedRate(rows: Ga4MetricRow[]): number {
	const sessions = rows.reduce((sum, row) => sum + row.sessions, 0);
	if (sessions <= 0) return 0;
	const weighted = rows.reduce((sum, row) => sum + row.engagement_rate * row.sessions, 0);
	return weighted / sessions;
}

export function summarize(rows: Ga4MetricRow[]): Ga4Totals {
	return {
		sessions: rows.reduce((sum, row) => sum + row.sessions, 0),
		activeUsers: rows.reduce((sum, row) => sum + row.active_users, 0),
		conversions: rows.reduce((sum, row) => sum + row.conversions, 0),
		engagementRate: weightedRate(rows),
	};
}

/** One row per channel, sorted by sessions (the ordering the eye expects). */
export type ChannelBreakdown = Ga4Totals & { channel: string };

export function aggregateByChannel(rows: Ga4ChannelRow[]): ChannelBreakdown[] {
	const groups = new Map<string, Ga4ChannelRow[]>();
	for (const row of rows) {
		const key = row.channel_group || "(not set)";
		const bucket = groups.get(key);
		if (bucket) bucket.push(row);
		else groups.set(key, [row]);
	}

	return Array.from(groups.entries())
		.map(([channel, groupRows]) => ({ channel, ...summarize(groupRows) }))
		.sort((a, b) => b.sessions - a.sessions || a.channel.localeCompare(b.channel));
}

export type SourceBreakdown = Ga4Totals & { source: string; medium: string };

export function aggregateBySource(rows: Ga4SourceRow[]): SourceBreakdown[] {
	const groups = new Map<string, Ga4SourceRow[]>();
	for (const row of rows) {
		// Source and medium are joined with a NUL so "a|b" and "a"+"|b" can never
		// collide into one bucket.
		const key = `${row.source}\u0000${row.medium}`;
		const bucket = groups.get(key);
		if (bucket) bucket.push(row);
		else groups.set(key, [row]);
	}

	return Array.from(groups.entries())
		.map(([, groupRows]) => {
			const first = groupRows[0] as Ga4SourceRow;
			return {
				source: first.source || "(not set)",
				medium: first.medium || "(not set)",
				...summarize(groupRows),
			};
		})
		.sort((a, b) => b.sessions - a.sessions || a.source.localeCompare(b.source));
}

export type DailyPoint = { date: string; sessions: number };

/**
 * Sessions per day, **only for days that actually have rows**.
 *
 * Days with no data are omitted rather than turned into zeroes: a missing day
 * means "not collected yet" (GA4's batch pipeline lags 24–48 h, and the sync
 * window stops before that), not "nobody visited". Plotting it as 0 would draw a
 * cliff that never happened.
 */
export function dailySessions(rows: Ga4MetricRow[]): DailyPoint[] {
	const perDay = new Map<string, number>();
	for (const row of rows) {
		perDay.set(row.metric_date, (perDay.get(row.metric_date) ?? 0) + row.sessions);
	}
	return Array.from(perDay.entries())
		.map(([date, sessions]) => ({ date, sessions }))
		.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Share of total sessions, 0 when the total is 0. */
export function share(sessions: number, total: number): number {
	return total > 0 ? sessions / total : 0;
}
