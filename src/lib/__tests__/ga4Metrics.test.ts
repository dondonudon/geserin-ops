import { describe, expect, it } from "vitest";
import {
	aggregateByChannel,
	aggregateBySource,
	dailySessions,
	type Ga4ChannelRow,
	type Ga4SourceRow,
	percentChange,
	share,
	summarize,
} from "@/lib/ga4/metrics";

function channelRow(overrides: Partial<Ga4ChannelRow> = {}): Ga4ChannelRow {
	return {
		metric_date: "2026-11-20",
		channel_group: "Organic Search",
		sessions: 10,
		active_users: 8,
		conversions: 1,
		engagement_rate: 0.5,
		...overrides,
	};
}

function sourceRow(overrides: Partial<Ga4SourceRow> = {}): Ga4SourceRow {
	return {
		metric_date: "2026-11-20",
		source: "google",
		medium: "organic",
		sessions: 10,
		active_users: 8,
		conversions: 1,
		engagement_rate: 0.5,
		...overrides,
	};
}

describe("summarize", () => {
	it("sums counts and weights the engagement rate by sessions", () => {
		const totals = summarize([
			channelRow({ sessions: 100, active_users: 80, conversions: 2, engagement_rate: 0.5 }),
			channelRow({ sessions: 1, active_users: 1, conversions: 0, engagement_rate: 0 }),
		]);

		expect(totals.sessions).toBe(101);
		expect(totals.activeUsers).toBe(81);
		expect(totals.conversions).toBe(2);

		// An unweighted mean would report 0.25 here. The weighted answer is what
		// GA4 shows, and a 1-session day must not drag the site's rate down.
		expect(totals.engagementRate).toBeCloseTo(50 / 101, 6);
		expect(totals.engagementRate).not.toBeCloseTo(0.25, 3);
	});

	it("returns a zero rate rather than NaN when there are no sessions", () => {
		expect(summarize([channelRow({ sessions: 0, engagement_rate: 0.9 })]).engagementRate).toBe(0);
		expect(summarize([]).engagementRate).toBe(0);
	});

	it("handles an empty row set", () => {
		expect(summarize([])).toEqual({
			sessions: 0,
			activeUsers: 0,
			conversions: 0,
			engagementRate: 0,
		});
	});
});

describe("percentChange", () => {
	it("returns null with no baseline so the UI can say 'New'", () => {
		expect(percentChange(10, 0)).toBeNull();
		expect(percentChange(0, 0)).toBeNull();
	});

	it("computes ordinary growth and decline", () => {
		expect(percentChange(150, 100)).toBeCloseTo(0.5, 6);
		expect(percentChange(50, 100)).toBeCloseTo(-0.5, 6);
		expect(percentChange(100, 100)).toBe(0);
	});
});

describe("aggregateByChannel", () => {
	it("groups by channel and sorts by sessions, descending", () => {
		const rows = [
			channelRow({ channel_group: "Direct", sessions: 5 }),
			channelRow({ channel_group: "Organic Search", sessions: 100 }),
			channelRow({ channel_group: "Organic Search", sessions: 20 }),
		];

		const out = aggregateByChannel(rows);

		expect(out.map((row) => row.channel)).toEqual(["Organic Search", "Direct"]);
		expect(out[0]?.sessions).toBe(120);
	});

	it("labels an empty channel instead of dropping the row", () => {
		expect(aggregateByChannel([channelRow({ channel_group: "" })])[0]?.channel).toBe("(not set)");
	});
});

describe("aggregateBySource", () => {
	it("keeps the same source separate per medium", () => {
		const out = aggregateBySource([
			sourceRow({ source: "google", medium: "organic", sessions: 10 }),
			sourceRow({ source: "google", medium: "cpc", sessions: 4 }),
		]);

		expect(out).toHaveLength(2);
		expect(out.map((row) => row.medium)).toEqual(["organic", "cpc"]);
	});

	it("cannot be tricked into merging a source that contains the separator", () => {
		// "a" + "b|c" and "a|b" + "c" must not collide into one bucket.
		const out = aggregateBySource([
			sourceRow({ source: "a", medium: "b|c", sessions: 1 }),
			sourceRow({ source: "a|b", medium: "c", sessions: 2 }),
		]);

		expect(out).toHaveLength(2);
		expect(out.reduce((sum, row) => sum + row.sessions, 0)).toBe(3);
	});
});

describe("dailySessions", () => {
	it("sums channels per day and sorts chronologically", () => {
		const points = dailySessions([
			channelRow({ metric_date: "2026-11-21", sessions: 3 }),
			channelRow({ metric_date: "2026-11-20", sessions: 7, channel_group: "Direct" }),
			channelRow({ metric_date: "2026-11-20", sessions: 5, channel_group: "Referral" }),
		]);

		expect(points).toEqual([
			{ date: "2026-11-20", sessions: 12 },
			{ date: "2026-11-21", sessions: 3 },
		]);
	});

	it("omits missing days instead of inventing zeroes", () => {
		// A gap means "not collected yet"; plotting 0 would draw a cliff.
		const points = dailySessions([
			channelRow({ metric_date: "2026-11-19", sessions: 4 }),
			channelRow({ metric_date: "2026-11-22", sessions: 6 }),
		]);

		expect(points.map((point) => point.date)).toEqual(["2026-11-19", "2026-11-22"]);
		expect(points).toHaveLength(2);
	});
});

describe("share", () => {
	it("returns 0 rather than dividing by zero", () => {
		expect(share(5, 0)).toBe(0);
		expect(share(5, 20)).toBe(0.25);
	});
});
