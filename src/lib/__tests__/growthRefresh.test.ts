import { describe, expect, it } from "vitest";
import { REFRESH_THROTTLE_MS, recentlyStarted } from "@/lib/growth/refresh";

function minutesAgo(minutes: number): string {
	return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

describe("recentlyStarted", () => {
	it("allows the first ever refresh", () => {
		expect(recentlyStarted(null)).toBe(false);
		expect(recentlyStarted(undefined)).toBe(false);
	});

	it("throttles a run that started inside the window", () => {
		expect(recentlyStarted(minutesAgo(1))).toBe(true);
		// Just inside the boundary, not on it: subtract a second to stay clear of
		// the millisecond the predicate compares against.
		expect(recentlyStarted(new Date(Date.now() - REFRESH_THROTTLE_MS + 1000).toISOString())).toBe(
			true,
		);
	});

	it("allows a run that started before the window", () => {
		expect(recentlyStarted(minutesAgo(16))).toBe(false);
		expect(recentlyStarted(new Date(Date.now() - REFRESH_THROTTLE_MS - 1000).toISOString())).toBe(
			false,
		);
	});

	it("does not throttle on an unparseable timestamp", () => {
		expect(recentlyStarted("not-a-date")).toBe(false);
	});
});
