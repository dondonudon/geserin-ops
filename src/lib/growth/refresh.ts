/**
 * Shared contract for the manual "Refresh" action on the growth tabs.
 *
 * All three sources are written by the same daily cron, so the manual path has
 * to behave identically everywhere: same auth check, same throttle window, the
 * same three outcomes the button knows how to word. Keeping the constant and
 * the type in one place is what stops the tabs from drifting apart.
 */

/** Reject a manual refresh if the last run started within this window. */
export const REFRESH_THROTTLE_MS = 15 * 60 * 1000;

export type RefreshResult = { ok: true } | { ok: false; reason: "throttled" | "running" | "error" };

/**
 * True when the newest run for this source started inside the throttle window.
 * A missing run (never synced) is never throttled — the first refresh must be
 * allowed through.
 */
export function recentlyStarted(lastStartedAt: string | null | undefined): boolean {
	if (!lastStartedAt) return false;
	const startedAt = new Date(lastStartedAt).getTime();
	if (Number.isNaN(startedAt)) return false;
	return Date.now() - startedAt < REFRESH_THROTTLE_MS;
}
