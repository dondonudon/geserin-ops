/**
 * GA4 report for the lead pipeline.
 *
 * The daily Search Console sync answers "what did these pages earn". This answers
 * the other question: "did the site produce leads, and which CTA earned them".
 *
 * Worth knowing why this needs a script at all. `page_view` travels inside gtag
 * and proves the tag is alive. `generate_lead` cannot: gtag batches for seconds
 * while the WhatsApp hand-off navigates in ~300 ms, so the batch dies with the
 * page — measured, not assumed, which is why the event is forwarded by our own
 * server through the Measurement Protocol. Two consequences that look like bugs
 * and are not:
 *
 *  - Measurement Protocol events land in Realtime after ~1–3 minutes, not
 *    instantly, so a click does not appear on the next refresh.
 *  - Standard reports (this script's default mode) are built by a batch pipeline
 *    that lags 24–48 hours on a new property. An empty report on day one with
 *    traffic in Realtime is expected.
 *
 * Usage (tsx resolves the `server-only` alias via scripts/tsconfig.json):
 *
 *   npm run analytics:report
 *   npm run analytics:report -- --days=28
 *   npm run analytics:report -- --realtime
 *   npm run analytics:report -- --property=565818964
 *
 * Requires `GA4_PROPERTY_ID` (the numeric property id, not the `G-…` measurement
 * id) and a service account with Viewer on the property. `GSC_SERVICE_ACCOUNT_KEY`
 * is reused by default because it is the same service account; override with
 * `GA4_SERVICE_ACCOUNT_KEY` if analytics ever gets its own.
 *
 * Exit code is non-zero only when the run itself failed (bad credentials, API
 * disabled, no property). Zero rows is a finding, not an error.
 */

import { GoogleAuth } from "google-auth-library";

const SCOPE = ["https://www.googleapis.com/auth/analytics.readonly"];
const ENDPOINT = "https://analyticsdata.googleapis.com/v1beta";
const DEFAULT_DAYS = 7;

interface Args {
	property: string;
	days: number;
	realtime: boolean;
}

interface DimensionValue {
	value?: string;
}

interface Row {
	dimensionValues?: DimensionValue[];
	metricValues?: DimensionValue[];
}

interface ReportResponse {
	rows?: Row[];
	error?: { status?: string; message?: string };
}

function usage(): void {
	console.error(
		[
			"Usage: npm run analytics:report [-- --days=7] [--realtime] [--property=123456789]",
			"",
			"  --days=N         standard report window, default 7 (lags 24–48 h on a new property)",
			"  --realtime       last 30 minutes instead; ignores --days",
			"  --property=ID    numeric GA4 property id, defaults to GA4_PROPERTY_ID",
		].join("\n"),
	);
}

function parseArgs(argv: string[]): Args | null {
	const property = process.env.GA4_PROPERTY_ID ?? "";
	const args: Args = { property, days: DEFAULT_DAYS, realtime: false };

	for (const raw of argv) {
		const [flag, value] = raw.replace(/^--/, "").split("=");
		switch (flag) {
			case "property":
				args.property = value ?? "";
				break;
			case "days": {
				const days = Number(value);
				if (!Number.isInteger(days) || days < 1) {
					console.error(`Invalid --days: ${value ?? "(missing)"}`);
					return null;
				}
				args.days = days;
				break;
			}
			case "realtime":
				args.realtime = true;
				break;
			case "help":
				usage();
				return null;
			default:
				console.error(`Unknown argument: ${raw}`);
				return null;
		}
	}

	// Accept the id with or without the `properties/` prefix, and reject the
	// measurement id early — it is the mistake everyone makes once.
	args.property = args.property.replace(/^properties\//, "").trim();
	if (!args.property) {
		console.error("No property id. Set GA4_PROPERTY_ID or pass --property=<numeric id>.");
		return null;
	}
	if (!/^\d+$/.test(args.property)) {
		console.error(
			`"${args.property}" is not a numeric property id. It is not the G-… measurement id: ` +
				"GA4 → Admin → Property settings → Property ID.",
		);
		return null;
	}

	return args;
}

async function accessToken(): Promise<string> {
	const raw = process.env.GA4_SERVICE_ACCOUNT_KEY ?? process.env.GSC_SERVICE_ACCOUNT_KEY;
	if (!raw) {
		throw new Error("GA4_SERVICE_ACCOUNT_KEY and GSC_SERVICE_ACCOUNT_KEY are both unset");
	}
	const auth = new GoogleAuth({ credentials: JSON.parse(raw), scopes: SCOPE });
	const token = await (await auth.getClient()).getAccessToken();
	if (!token.token) throw new Error("service account returned no access token");
	return token.token;
}

async function runReport(
	token: string,
	args: Args,
	method: "runReport" | "runRealtimeReport",
	payload: Record<string, unknown>,
): Promise<ReportResponse> {
	const res = await fetch(`${ENDPOINT}/properties/${args.property}:${method}`, {
		method: "POST",
		headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
		body: JSON.stringify(payload),
	});
	return (await res.json()) as ReportResponse;
}

function printTable(rows: Row[] | undefined, headers: string[]): void {
	if (!rows || rows.length === 0) {
		console.log("  (no rows)");
		return;
	}

	const cells = (row: Row): string[] =>
		headers.map((_, i) =>
			i < headers.length - 1
				? (row.dimensionValues?.[i]?.value ?? "") || "(not set)"
				: (row.metricValues?.[0]?.value ?? "0"),
		);

	const widths = headers.map((header, i) =>
		Math.max(header.length, ...rows.map((row) => cells(row)[i]?.length ?? 0)),
	);

	console.log(`  ${headers.map((h, i) => h.padEnd(widths[i])).join("  ")}`);
	for (const row of rows) {
		console.log(
			`  ${cells(row)
				.map((cell, i) => (i < cells(row).length - 1 ? cell.padEnd(widths[i]) : cell))
				.join("  ")}`,
		);
	}
}

function describeError(response: ReportResponse): string {
	return `${response.error?.status ?? "ERROR"} — ${response.error?.message?.slice(0, 220) ?? "no message"}`;
}

async function standardReport(token: string, args: Args): Promise<void> {
	const dateRanges = [{ startDate: `${args.days}daysAgo`, endDate: "today" }];

	console.log(`\nStandard report · last ${args.days} day(s)`);

	// 1. Everything collected, so a missing event is visible as an absence.
	console.log("\n1. events collected");
	const events = await runReport(token, args, "runReport", {
		dateRanges,
		dimensions: [{ name: "eventName" }],
		metrics: [{ name: "eventCount" }, { name: "totalUsers" }],
		orderBys: [{ metric: { metricName: "eventCount" }, desc: true }],
		limit: 25,
	});
	if (events.error) {
		console.error(`  ${describeError(events)}`);
		return;
	}
	printTable(events.rows, ["eventName", "count", "users"]);
	if (!events.rows?.length) {
		console.log(
			"  Nothing processed yet. Standard reports lag 24–48 h on a new property —\n" +
				"  `npm run analytics:report -- --realtime` is the surface that answers today.",
		);
	}

	// 2. Which CTA earned the conversation. Needs `event_label` registered as an
	//    event-scoped custom dimension; parameters that are not registered are
	//    collected but not queryable, which reads as silence.
	console.log("\n2. generate_lead by CTA section");
	const leadFilter = {
		filter: {
			fieldName: "eventName",
			stringFilter: { matchType: "EXACT", value: "generate_lead" },
		},
	};
	const bySection = await runReport(token, args, "runReport", {
		dateRanges,
		dimensions: [{ name: "customEvent:event_label" }],
		metrics: [{ name: "eventCount" }],
		dimensionFilter: leadFilter,
		limit: 30,
	});
	if (bySection.error) {
		console.error(`  ${describeError(bySection)}`);
		console.log(
			"  Fix: GA4 → Admin → Custom definitions → Create custom dimension →\n" +
				"       Scope Event, event parameter `event_label`, name “CTA section”.\n" +
				"       No backfill happens, so sections recorded before it exists stay blank.",
		);
	} else {
		printTable(bySection.rows, ["event_label", "leads"]);
	}

	// 3. Which page. `pagePath` is automatic, so this works without setup.
	console.log("\n3. generate_lead by page");
	const byPage = await runReport(token, args, "runReport", {
		dateRanges,
		dimensions: [{ name: "pagePath" }],
		metrics: [{ name: "eventCount" }],
		dimensionFilter: leadFilter,
		limit: 20,
	});
	if (byPage.error) console.error(`  ${describeError(byPage)}`);
	else printTable(byPage.rows, ["pagePath", "leads"]);

	// 4. Whether AI referrers are attributed at all — the AEO question.
	console.log("\n4. sessions by source / medium");
	const sources = await runReport(token, args, "runReport", {
		dateRanges,
		dimensions: [{ name: "sessionSource" }, { name: "sessionMedium" }],
		metrics: [{ name: "sessions" }],
		orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
		limit: 20,
	});
	if (sources.error) console.error(`  ${describeError(sources)}`);
	else printTable(sources.rows, ["source", "medium", "sessions"]);
}

async function realtimeReport(token: string, args: Args): Promise<void> {
	console.log("\nRealtime · last 30 minutes (Measurement Protocol events take 1–3 min)");

	const events = await runReport(token, args, "runRealtimeReport", {
		dimensions: [{ name: "eventName" }],
		metrics: [{ name: "eventCount" }],
		limit: 25,
	});
	if (events.error) {
		console.error(`  ${describeError(events)}`);
		return;
	}
	printTable(events.rows, ["eventName", "count"]);

	// Custom event parameters are not exposed to the Realtime API, so the CTA
	// section cannot be read here even when the dimension is registered.
	console.log(
		"\n  Note: Realtime cannot report `event_label` / `ai_source` — those need the\n" +
			"  standard report above, or the event detail panel in the GA4 UI.",
	);
}

async function main(): Promise<void> {
	const args = parseArgs(process.argv.slice(2));
	if (!args) {
		process.exitCode = 1;
		return;
	}

	console.log(`GA4 property ${args.property}`);
	const token = await accessToken();

	if (args.realtime) await realtimeReport(token, args);
	else await standardReport(token, args);
}

main().catch((error: unknown) => {
	console.error(`Failed: ${error instanceof Error ? error.message : String(error)}`);
	process.exitCode = 1;
});
