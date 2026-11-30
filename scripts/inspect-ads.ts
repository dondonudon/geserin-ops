/**
 * Read-only Ads inspection: search terms, keywords, ad strength, impression share.
 *
 * The daily sync stores *campaign* totals, which answer "how much did we spend".
 * They cannot answer the questions that decide what to change next:
 *
 *   - which queries the budget actually bought (`search_term_view`)
 *   - which keywords earned the clicks, and which are eligible but never served
 *     (`keyword_view` + `primary_status_reasons`)
 *   - whether low volume is budget-limited or rank-limited (`search_impression_share`
 *     and its budget/rank lost components)
 *   - whether the ads themselves are strong enough to serve (`ad_group_ad.ad_strength`)
 *
 * Nothing here mutates the account. Usage:
 *
 *   npm run ads:inspect
 *   npm run ads:inspect -- --from=2026-11-26 --to=2026-11-29
 *   npm run ads:inspect -- --customer=4954180135 --json
 *
 * `--customer` defaults to `ADS_CUSTOMER_ID`. Requires the service-account key and
 * the Ads account under the configured login customer.
 */

import { searchStream } from "@/lib/google-ads/client";

const MICROS = 1_000_000;

interface Args {
	customerId: string | undefined;
	from: string;
	to: string;
	json: boolean;
}

function parseArgs(argv: string[]): Args {
	const get = (name: string) => {
		const hit = argv.find((a) => a.startsWith(`--${name}=`));
		return hit ? hit.slice(name.length + 3) : undefined;
	};
	return {
		customerId: get("customer") ?? process.env.ADS_CUSTOMER_ID,
		from: get("from") ?? "2026-11-26",
		to: get("to") ?? "2026-11-29",
		json: argv.includes("--json"),
	};
}

function micros(value: string | number | undefined): number {
	return Number(value ?? 0) / MICROS;
}

function num(value: string | number | undefined): number {
	return Number(value ?? 0);
}

function pct(value: string | number | undefined): string {
	const n = Number(value ?? 0);
	return n === 0 ? "—" : `${(n * 100).toFixed(1)}%`;
}

interface Row {
	searchTermView?: { searchTerm?: string; status?: string };
	campaign?: {
		id?: string;
		name?: string;
		status?: string;
		biddingStrategyType?: string;
		geoTargetType?: string;
	};
	adGroup?: { name?: string };
	adGroupCriterion?: {
		keyword?: { text?: string; matchType?: string };
		status?: string;
		primaryStatusReasons?: string[];
	};
	adGroupAd?: { adStrength?: string; status?: string };
	geoTargetConstant?: {
		resourceName?: string;
		name?: string;
		targetType?: string;
		countryCode?: string;
	};
	conversionAction?: {
		name?: string;
		type?: string;
		status?: string;
		primaryForGoal?: boolean;
		category?: string;
		countingType?: string;
		includeInConversionsMetric?: boolean;
	};
	campaignCriterion?: { location?: { geoTargetConstant?: string }; negative?: boolean };
	customer?: { id?: string; descriptiveName?: string; timeZone?: string; currencyCode?: string };
	metrics?: Record<string, string | number>;
}

async function query(q: string, customerId: string): Promise<Row[]> {
	return (await searchStream(q, { customerId })) as unknown as Row[];
}

async function main(): Promise<void> {
	const args = parseArgs(process.argv.slice(2));
	if (!args.customerId) {
		console.error("No customer id: pass --customer=<id> or set ADS_CUSTOMER_ID.");
		process.exit(1);
	}
	const customer = args.customerId;
	const range = `segments.date BETWEEN '${args.from}' AND '${args.to}'`;

	const [terms, keywords, campaignShare, ads, conversions, geoCriteria, account] =
		await Promise.all([
			query(
				`SELECT search_term_view.search_term, search_term_view.status, campaign.name, ad_group.name,
			        metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions
			 FROM search_term_view
			 WHERE ${range}
			 ORDER BY metrics.impressions DESC`,
				customer,
			),
			query(
				`SELECT ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type,
			        ad_group_criterion.status, ad_group_criterion.primary_status_reasons,
			        ad_group.name, metrics.impressions, metrics.clicks, metrics.cost_micros
			 FROM keyword_view
			 WHERE ${range}
			 ORDER BY metrics.impressions DESC`,
				customer,
			),
			query(
				`SELECT campaign.name, campaign.status, campaign.bidding_strategy_type,
			        metrics.impressions, metrics.clicks, metrics.cost_micros,
			        metrics.search_impression_share, metrics.search_budget_lost_impression_share,
			        metrics.search_rank_lost_impression_share
			 FROM campaign
			 WHERE ${range}`,
				customer,
			),
			query(
				`SELECT campaign.name, ad_group.name, ad_group_ad.ad_strength, ad_group_ad.status,
			        metrics.impressions, metrics.clicks
			 FROM ad_group_ad
			 WHERE ${range}
			 ORDER BY metrics.impressions DESC`,
				customer,
			),
			query(
				`SELECT conversion_action.name, conversion_action.type, conversion_action.status,
			        conversion_action.primary_for_goal, conversion_action.category,
			        conversion_action.counting_type, conversion_action.include_in_conversions_metric
			 FROM conversion_action`,
				customer,
			),
			query(
				`SELECT campaign.name, campaign_criterion.location.geo_target_constant, campaign_criterion.negative
			 FROM campaign_criterion
			 WHERE campaign_criterion.type = 'LOCATION'`,
				customer,
			),
			query(
				`SELECT customer.id, customer.descriptive_name, customer.time_zone, customer.currency_code
			 FROM customer`,
				customer,
			),
		]);

	// Resolve the location criteria to names in one extra call: the criterion row
	// only carries `geoTargetConstants/<id>`, which is unreadable in a report.
	const geoIds = Array.from(
		new Set(
			geoCriteria
				.map((row) => row.campaignCriterion?.location?.geoTargetConstant)
				.filter((id): id is string => typeof id === "string"),
		),
	);
	const geoNames: Record<string, string> = {};
	if (geoIds.length > 0) {
		const constants = await query(
			`SELECT geo_target_constant.resource_name, geo_target_constant.name, geo_target_constant.target_type,
			        geo_target_constant.country_code
			 FROM geo_target_constant
			 WHERE geo_target_constant.resource_name IN (${geoIds.map((id) => `'${id}'`).join(", ")})`,
			customer,
		);
		for (const row of constants) {
			const g = row.geoTargetConstant;
			if (g?.resourceName)
				geoNames[g.resourceName] = `${g.name} (${g.targetType}, ${g.countryCode})`;
		}
	}

	if (args.json) {
		console.log(
			JSON.stringify(
				{
					customer,
					from: args.from,
					to: args.to,
					terms,
					keywords,
					campaignShare,
					ads,
					conversions,
					geoCriteria,
					geoNames,
				},
				null,
				2,
			),
		);
		return;
	}

	console.log(`\nAds inspection · customer ${customer} · ${args.from} → ${args.to}`);
	const acct = account[0]?.customer;
	console.log(
		`account: ${acct?.descriptiveName ?? "?"} · time zone ${acct?.timeZone ?? "?"} · currency ${acct?.currencyCode ?? "?"}\n`,
	);

	console.log("IMPRESSION SHARE (campaign)");
	console.log(
		"campaign                        status    bidding            impr   clicks    spend   IS     budget-lost  rank-lost",
	);
	for (const row of campaignShare) {
		const m = row.metrics ?? {};
		console.log(
			`${(row.campaign?.name ?? "?").slice(0, 30).padEnd(31)} ${(row.campaign?.status ?? "?").padEnd(9)} ${(row.campaign?.biddingStrategyType ?? "?").slice(0, 18).padEnd(18)} ${num(
				m.impressions,
			)
				.toString()
				.padStart(6)} ${num(m.clicks).toString().padStart(8)} ${micros(m.costMicros)
				.toFixed(0)
				.padStart(
					8,
				)} ${pct(m.searchImpressionShare).padStart(6)} ${pct(m.searchBudgetLostImpressionShare).padStart(12)} ${pct(m.searchRankLostImpressionShare).padStart(10)}`,
		);
	}

	console.log("\nSEARCH TERMS");
	console.log(
		"term                                            status     campaign            impr  clicks    spend  conv",
	);
	for (const row of terms) {
		const m = row.metrics ?? {};
		console.log(
			`${(row.searchTermView?.searchTerm ?? "?").slice(0, 46).padEnd(47)} ${(row.searchTermView?.status ?? "?").padEnd(10)} ${(row.campaign?.name ?? "?").slice(0, 18).padEnd(19)} ${num(
				m.impressions,
			)
				.toString()
				.padStart(
					5,
				)} ${num(m.clicks).toString().padStart(6)} ${micros(m.costMicros).toFixed(0).padStart(8)} ${num(m.conversions).toString().padStart(5)}`,
		);
	}

	console.log("\nKEYWORDS");
	console.log(
		"keyword                              match   status    impr  clicks    spend  reasons",
	);
	for (const row of keywords) {
		const m = row.metrics ?? {};
		const reasons = (row.adGroupCriterion?.primaryStatusReasons ?? []).join(",");
		console.log(
			`${(row.adGroupCriterion?.keyword?.text ?? "?").slice(0, 36).padEnd(37)} ${(row.adGroupCriterion?.keyword?.matchType ?? "?").slice(0, 7).padEnd(7)} ${(row.adGroupCriterion?.status ?? "?").padEnd(9)} ${num(
				m.impressions,
			)
				.toString()
				.padStart(
					4,
				)} ${num(m.clicks).toString().padStart(6)} ${micros(m.costMicros).toFixed(0).padStart(8)}  ${reasons}`,
		);
	}

	console.log("\nADS");
	console.log("campaign            ad group             strength  status    impr  clicks");
	for (const row of ads) {
		const m = row.metrics ?? {};
		console.log(
			`${(row.campaign?.name ?? "?").slice(0, 19).padEnd(20)} ${(row.adGroup?.name ?? "?").slice(0, 20).padEnd(21)} ${(row.adGroupAd?.adStrength ?? "?").padEnd(9)} ${(row.adGroupAd?.status ?? "?").padEnd(9)} ${num(
				m.impressions,
			)
				.toString()
				.padStart(5)} ${num(m.clicks).toString().padStart(6)}`,
		);
	}
	console.log("\nCONVERSION ACTIONS");
	console.log(
		"name                                type                    status     primary  counting   in-metric  category",
	);
	for (const row of conversions) {
		const c = row.conversionAction;
		console.log(
			`${(c?.name ?? "?").slice(0, 35).padEnd(36)} ${(c?.type ?? "?").slice(0, 22).padEnd(23)} ${(c?.status ?? "?").padEnd(10)} ${String(c?.primaryForGoal ?? false).padEnd(8)} ${(c?.countingType ?? "?").padEnd(10)} ${String(c?.includeInConversionsMetric ?? false).padEnd(10)} ${c?.category ?? ""}`,
		);
	}

	console.log("\nGEO TARGETS");
	console.log("campaign                       target");
	for (const row of geoCriteria) {
		const id = row.campaignCriterion?.location?.geoTargetConstant ?? "?";
		const negative = row.campaignCriterion?.negative ? " (excluded)" : "";
		console.log(
			`${(row.campaign?.name ?? "?").slice(0, 30).padEnd(31)} ${geoNames[id] ?? id}${negative}`,
		);
	}
	console.log();
}

main().catch((err: unknown) => {
	console.error("ads:inspect failed:", err instanceof Error ? err.message : err);
	process.exit(1);
});
