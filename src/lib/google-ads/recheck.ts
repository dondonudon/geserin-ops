/**
 * Post-change recheck for the Search campaign. Pure — the script supplies the data.
 *
 * Encodes the rules written down after the 21 Dec refinement (broad keywords paused,
 * rental/Grab negatives added) so the follow-up is a command, not a memory:
 *
 *   - spend below ~70% of budget for three days → under-delivery; add exact-match
 *     head terms, never turn broad back on (HANDOFF rule, 5 Dec)
 *   - an enabled broad keyword, or a keyword added by Google's "Apply" button → act
 *   - leads are counted from `generate_lead` only; volumes are tiny, so lead rules
 *     fire only on a window long enough to mean something
 */

export type DayRow = {
	date: string;
	impressions: number;
	clicks: number;
	costIdr: number;
	/** `Geserin (web) generate_lead` only — never all_conversions. */
	leads: number;
};

export type WindowSummary = {
	days: number;
	impressionsPerDay: number;
	clicksPerDay: number;
	spendPerDay: number;
	ctr: number;
	leads: number;
	costPerLeadIdr: number | null;
};

export type FindingLevel = "ok" | "watch" | "act";

export type Finding = { level: FindingLevel; code: string; message: string };

export type RecheckInput = {
	baseline: DayRow[];
	/** Full days after the change; today's partial day must not be in here. */
	after: DayRow[];
	dailyBudgetIdr: number;
	/** Enabled keywords whose match type is BROAD. */
	broadEnabled: string[];
	/** Keywords created since the change by `GOOGLE_ADS_RECOMMENDATIONS`. */
	recommendationAdds: number;
};

export type RecheckResult = {
	baseline: WindowSummary;
	after: WindowSummary;
	findings: Finding[];
};

/** Days after a change before any delivery rule is allowed to speak. */
export const MIN_DAYS_FOR_DELIVERY = 3;
/** Days before "no leads" means anything at roughly one lead per five days. */
export const MIN_DAYS_FOR_LEADS = 10;
export const UNDER_SPEND_RATIO = 0.7;
export const CLICKS_DOWN_RATIO = 0.7;
export const COST_PER_LEAD_WORSE_RATIO = 1.5;

export function summarizeWindow(rows: DayRow[]): WindowSummary {
	const days = rows.length;
	const sum = (pick: (r: DayRow) => number) => rows.reduce((total, r) => total + pick(r), 0);
	const impressions = sum((r) => r.impressions);
	const clicks = sum((r) => r.clicks);
	const cost = sum((r) => r.costIdr);
	const leads = sum((r) => r.leads);
	return {
		days,
		impressionsPerDay: days ? impressions / days : 0,
		clicksPerDay: days ? clicks / days : 0,
		spendPerDay: days ? cost / days : 0,
		ctr: impressions ? clicks / impressions : 0,
		leads,
		costPerLeadIdr: leads > 0 ? cost / leads : null,
	};
}

export function evaluateRecheck(input: RecheckInput): RecheckResult {
	const baseline = summarizeWindow(input.baseline);
	const after = summarizeWindow(input.after);
	const findings: Finding[] = [];

	// Integrity first: these do not need any data to be true.
	if (input.broadEnabled.length > 0) {
		findings.push({
			level: "act",
			code: "broad_enabled",
			message: `Broad keyword enabled: ${input.broadEnabled.join(", ")}. They were paused on purpose.`,
		});
	}
	if (input.recommendationAdds > 0) {
		findings.push({
			level: "act",
			code: "recommendation_applied",
			message: `${input.recommendationAdds} keyword(s) were added through a Google recommendation since the change.`,
		});
	}

	if (after.days < MIN_DAYS_FOR_DELIVERY) {
		findings.push({
			level: "watch",
			code: "too_early",
			message: `Only ${after.days} full day(s) since the change; delivery rules start at ${MIN_DAYS_FOR_DELIVERY}.`,
		});
		return { baseline, after, findings };
	}

	const lastThree = summarizeWindow(input.after.slice(-MIN_DAYS_FOR_DELIVERY));
	if (lastThree.spendPerDay < input.dailyBudgetIdr * UNDER_SPEND_RATIO) {
		findings.push({
			level: "act",
			code: "under_spend",
			message: `Last 3 days spent Rp${Math.round(lastThree.spendPerDay)}/day of a Rp${input.dailyBudgetIdr} budget (<${UNDER_SPEND_RATIO * 100}%). Add exact-match head terms; do not re-enable broad.`,
		});
	}

	if (baseline.clicksPerDay > 0 && after.clicksPerDay < baseline.clicksPerDay * CLICKS_DOWN_RATIO) {
		findings.push({
			level: "watch",
			code: "clicks_down",
			message: `Clicks/day ${after.clicksPerDay.toFixed(1)} vs ${baseline.clicksPerDay.toFixed(1)} before.`,
		});
	}

	if (after.days >= MIN_DAYS_FOR_LEADS) {
		if (after.leads === 0) {
			findings.push({
				level: "act",
				code: "no_leads",
				message: `0 generate_lead in ${after.days} days (baseline ${baseline.leads} in ${baseline.days}).`,
			});
		} else if (
			baseline.costPerLeadIdr !== null &&
			after.costPerLeadIdr !== null &&
			after.costPerLeadIdr > baseline.costPerLeadIdr * COST_PER_LEAD_WORSE_RATIO
		) {
			findings.push({
				level: "watch",
				code: "cost_per_lead_worse",
				message: `Cost per lead Rp${Math.round(after.costPerLeadIdr)} vs Rp${Math.round(baseline.costPerLeadIdr)} before (${after.leads} vs ${baseline.leads} leads — small numbers).`,
			});
		}
	} else {
		findings.push({
			level: "watch",
			code: "leads_not_judgeable",
			message: `${after.leads} lead(s) in ${after.days} days; lead rules start at ${MIN_DAYS_FOR_LEADS} days.`,
		});
	}

	if (findings.length === 0) {
		findings.push({ level: "ok", code: "ok", message: "No rule fired." });
	}
	return { baseline, after, findings };
}
