/**
 * Read-only recheck of the Search campaign after the 21 Dec 2026 refinement
 * (broad keywords paused, rental/Grab negatives). Compares the full days since the
 * change to the 7–20 Dec baseline and applies the rules in `lib/google-ads/recheck.ts`.
 *
 *   npm run ads:recheck
 *   npm run ads:recheck -- --change=2026-12-21 --json
 *
 * Exit code 1 when any finding is `act`, so it can sit behind a scheduler.
 * Nothing here mutates the account.
 */

import { searchStream } from "@/lib/google-ads/client";
import { type DayRow, evaluateRecheck } from "@/lib/google-ads/recheck";
import { shiftDate } from "@/lib/search-console/dates";
import { todayInJakarta } from "@/lib/utils";

const MICROS = 1_000_000;
const CAMPAIGN_ID = "24555040720";
const LEAD_ACTION = "Geserin (web) generate_lead";

interface Row {
	segments?: { date?: string; conversionActionName?: string };
	metrics?: { impressions?: string; clicks?: string; costMicros?: string; allConversions?: number };
	campaignBudget?: { amountMicros?: string };
	adGroupCriterion?: { keyword?: { text?: string } };
}

function arg(argv: string[], name: string): string | undefined {
	const hit = argv.find((a) => a.startsWith(`--${name}=`));
	return hit ? hit.slice(name.length + 3) : undefined;
}

async function main(): Promise<void> {
	const argv = process.argv.slice(2);
	const customerId = arg(argv, "customer") ?? process.env.ADS_CUSTOMER_ID ?? "4954180135";
	const changeDate = arg(argv, "change") ?? "2026-12-21";
	const baselineFrom = arg(argv, "baseline-from") ?? "2026-12-07";
	const baselineTo = arg(argv, "baseline-to") ?? "2026-12-20";
	const json = argv.includes("--json");

	// Full days only: the change day is partial and today is still running.
	const afterFrom = shiftDate(changeDate, 1);
	const afterTo = shiftDate(todayInJakarta(), -1);

	const run = async (query: string) =>
		(await searchStream(query, { customerId })) as unknown as Row[];

	const metrics = await run(
		`SELECT segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros
		 FROM campaign
		 WHERE campaign.id = ${CAMPAIGN_ID}
		   AND segments.date BETWEEN '${baselineFrom}' AND '${afterTo}'`,
	);
	const leadRows = await run(
		`SELECT segments.date, segments.conversion_action_name, metrics.all_conversions
		 FROM campaign
		 WHERE campaign.id = ${CAMPAIGN_ID}
		   AND segments.date BETWEEN '${baselineFrom}' AND '${afterTo}'
		   AND metrics.all_conversions > 0`,
	);
	const budget = await run(
		`SELECT campaign_budget.amount_micros FROM campaign WHERE campaign.id = ${CAMPAIGN_ID}`,
	);
	const broad = await run(
		`SELECT ad_group_criterion.keyword.text FROM ad_group_criterion
		 WHERE ad_group_criterion.type = KEYWORD AND ad_group_criterion.negative = FALSE
		   AND ad_group_criterion.status = 'ENABLED'
		   AND ad_group_criterion.keyword.match_type = 'BROAD'`,
	);
	const changes = await run(
		`SELECT change_event.client_type FROM change_event
		 WHERE change_event.change_date_time >= '${changeDate} 00:00:00'
		   AND change_event.change_date_time <= '${shiftDate(todayInJakarta(), 1)} 00:00:00'
		   AND change_event.change_resource_type = 'AD_GROUP_CRITERION'
		   AND change_event.resource_change_operation = 'CREATE'
		   AND change_event.client_type = 'GOOGLE_ADS_RECOMMENDATIONS'
		 LIMIT 100`,
	);

	const leadsByDate = new Map<string, number>();
	for (const r of leadRows) {
		const date = r.segments?.date;
		if (!date || r.segments?.conversionActionName !== LEAD_ACTION) continue;
		leadsByDate.set(date, (leadsByDate.get(date) ?? 0) + Number(r.metrics?.allConversions ?? 0));
	}
	const days: DayRow[] = metrics
		.flatMap((r) => {
			const date = r.segments?.date;
			if (!date) return [];
			return [
				{
					date,
					impressions: Number(r.metrics?.impressions ?? 0),
					clicks: Number(r.metrics?.clicks ?? 0),
					costIdr: Number(r.metrics?.costMicros ?? 0) / MICROS,
					leads: leadsByDate.get(date) ?? 0,
				},
			];
		})
		.sort((a, b) => a.date.localeCompare(b.date));

	const result = evaluateRecheck({
		baseline: days.filter((d) => d.date >= baselineFrom && d.date <= baselineTo),
		after: days.filter((d) => d.date >= afterFrom && d.date <= afterTo),
		dailyBudgetIdr: Number(budget[0]?.campaignBudget?.amountMicros ?? 0) / MICROS,
		broadEnabled: broad.flatMap((r) => r.adGroupCriterion?.keyword?.text ?? []),
		recommendationAdds: changes.length,
	});

	if (json) {
		console.log(JSON.stringify(result, null, 2));
	} else {
		const line = (label: string, w: typeof result.baseline) =>
			`${label.padEnd(9)} ${String(w.days).padStart(2)}d  impr/d ${w.impressionsPerDay.toFixed(0).padStart(4)}  clicks/d ${w.clicksPerDay.toFixed(1).padStart(5)}  spend/d Rp${Math.round(w.spendPerDay)}  CTR ${(w.ctr * 100).toFixed(1)}%  leads ${w.leads}  CPL ${w.costPerLeadIdr === null ? "—" : `Rp${Math.round(w.costPerLeadIdr)}`}`;
		console.log(`Ads recheck · customer ${customerId} · change ${changeDate}`);
		console.log(line("baseline", result.baseline));
		console.log(line("after", result.after));
		for (const f of result.findings)
			console.log(`[${f.level.toUpperCase()}] ${f.code}: ${f.message}`);
	}
	process.exit(result.findings.some((f) => f.level === "act") ? 1 : 0);
}

main().catch((err: unknown) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(2);
});
