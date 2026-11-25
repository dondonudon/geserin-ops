/**
 * Local historical backfill for GA4 data.
 *
 * The daily cron only pulls a short delayed window; this fills the trend from
 * day one so `/growth/analytics` is not blank for months.
 *
 * Usage (tsx resolves the `server-only` alias via scripts/tsconfig.json):
 *
 *   npm run ga4:backfill
 *   npm run ga4:backfill -- --days=180
 *   npm run ga4:backfill -- --start=2026-08-01 --end=2026-11-20
 *   npm run ga4:backfill -- --property=565818964 --label=Geserin
 *
 * Property id and credentials come from the environment (`GA4_PROPERTY_ID`,
 * `GA4_SERVICE_ACCOUNT_KEY` or `GSC_SERVICE_ACCOUNT_KEY`), which the npm script
 * loads from `.env.local`.
 *
 * GA4 keeps finalizing recent days, so the default window ends two days back.
 * Pass an explicit --end to override that.
 */

import { loadGa4PropertyId } from "@/lib/ga4/client";
import { ga4SyncWindow } from "@/lib/ga4/dates";
import { syncGa4Property } from "@/lib/ga4/sync";
import { todayInJakarta } from "@/lib/utils";

type Args = {
	start: string | null;
	end: string | null;
	days: number;
	propertyId: string;
	label: string;
};

function usage(): void {
	console.error(
		[
			"Usage: npm run ga4:backfill [-- --days=90] [--start=YYYY-MM-DD --end=YYYY-MM-DD]",
			"                                [--property=565818964] [--label=Geserin]",
		].join("\n"),
	);
}

function isValidDate(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const d = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function parseArgs(argv: string[]): Args | null {
	const args: Args = {
		start: null,
		end: null,
		days: 90,
		propertyId: "",
		label: "Geserin",
	};

	for (const raw of argv) {
		const match = raw.match(/^--([^=]+)=(.*)$/);
		if (!match) {
			console.error(`Unknown argument: ${raw}`);
			return null;
		}
		const [, key, value] = match;
		switch (key) {
			case "start":
				if (!isValidDate(value)) {
					console.error(`Invalid --start: ${value}`);
					return null;
				}
				args.start = value;
				break;
			case "end":
				if (!isValidDate(value)) {
					console.error(`Invalid --end: ${value}`);
					return null;
				}
				args.end = value;
				break;
			case "days": {
				const days = Number(value);
				if (!Number.isInteger(days) || days < 1) {
					console.error(`Invalid --days: ${value}`);
					return null;
				}
				args.days = days;
				break;
			}
			case "property":
				args.propertyId = value;
				break;
			case "label":
				args.label = value;
				break;
			default:
				console.error(`Unknown argument: --${key}`);
				return null;
		}
	}

	return args;
}

async function main(): Promise<void> {
	const args = parseArgs(process.argv.slice(2));
	if (!args) {
		usage();
		process.exitCode = 1;
		return;
	}

	const propertyId = args.propertyId || loadGa4PropertyId();
	const today = todayInJakarta();
	const base = ga4SyncWindow(today, { lookbackDays: args.days });
	const window =
		args.start && args.end
			? { startDate: args.start, endDate: args.end }
			: {
					// An explicit --start with no --end still respects finalization.
					startDate: args.start ?? base.startDate,
					endDate: base.endDate,
				};

	if (window.startDate > window.endDate) {
		console.error(`Empty window: ${window.startDate} → ${window.endDate}`);
		process.exitCode = 1;
		return;
	}

	console.log(`GA4 backfill · property ${propertyId} (${args.label})`);
	console.log(`window ${window.startDate} → ${window.endDate}\n`);

	const result = await syncGa4Property({
		propertyId,
		label: args.label,
		startDate: window.startDate,
		endDate: window.endDate,
		syncType: "backfill",
	});

	console.log(
		`done: ${result.status} · channel rows ${result.channelRowsSynced} · source rows ${result.sourceRowsSynced} · skipped ${result.skippedRows}`,
	);
	console.log(`run id: ${result.syncRunId}`);
	if (result.status === "partial") process.exitCode = 2;
}

main().catch((error: unknown) => {
	console.error(`Failed: ${error instanceof Error ? error.message : String(error)}`);
	process.exitCode = 1;
});
