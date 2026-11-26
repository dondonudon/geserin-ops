/**
 * Local historical backfill for Google Ads.
 *
 * Not required for the daily sync — this exists so that the first day a campaign
 * serves, past spend can be pulled in one go instead of waiting for the cron to
 * accumulate it.
 *
 * Usage (tsx resolves the `server-only` alias via scripts/tsconfig.json):
 *
 *   npm run ads:backfill
 *   npm run ads:backfill -- --days=90
 *   npm run ads:backfill -- --start=2026-08-01 --end=2026-11-20
 *   npm run ads:backfill -- --customer=1234567890 --label="Geserin Ads"
 *
 * Exits 0 when the sync is skipped for missing credentials: dormancy is a valid
 * state, not a script failure.
 */

import { adsIsConfigured, resolveAdsAuth } from "@/lib/google-ads/client";
import { adsSyncWindow } from "@/lib/google-ads/dates";
import { syncAdsCustomer } from "@/lib/google-ads/sync";
import { todayInJakarta } from "@/lib/utils";

type Args = {
	start: string | null;
	end: string | null;
	days: number;
	customerId: string;
	label: string;
};

function usage(): void {
	console.error(
		[
			"Usage: npm run ads:backfill [-- --days=30] [--start=YYYY-MM-DD --end=YYYY-MM-DD]",
			"                              [--customer=1234567890] [--label=Geserin Ads]",
		].join("\n"),
	);
}

function isValidDate(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const d = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function parseArgs(argv: string[]): Args | null {
	const args: Args = { start: null, end: null, days: 30, customerId: "", label: "Geserin Ads" };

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
			case "customer":
				args.customerId = value;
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

	if (!adsIsConfigured()) {
		console.log("Google Ads is not configured — nothing to backfill. This is expected while no");
		console.log("campaign is running. The daily sync will start on its own once the credentials");
		console.log("and a serving campaign exist.");
		return;
	}

	const auth = resolveAdsAuth();
	const customerId =
		args.customerId ||
		(auth.kind === "service-account" ? auth.customerId : auth.credentials.customerId);
	if (!customerId) {
		console.error("No customer id: pass --customer=<10 digits> or set ADS_CUSTOMER_ID.");
		process.exitCode = 1;
		return;
	}
	const today = todayInJakarta();
	const base = adsSyncWindow(today, { lookbackDays: args.days });
	const window =
		args.start && args.end
			? { startDate: args.start, endDate: args.end }
			: { startDate: args.start ?? base.startDate, endDate: base.endDate };

	if (window.startDate > window.endDate) {
		console.error(`Empty window: ${window.startDate} → ${window.endDate}`);
		process.exitCode = 1;
		return;
	}

	console.log(`Google Ads backfill · customer ${customerId} (${args.label})`);
	console.log(`window ${window.startDate} → ${window.endDate}\n`);

	const result = await syncAdsCustomer({
		customerId,
		label: args.label,
		startDate: window.startDate,
		endDate: window.endDate,
		syncType: "backfill",
	});

	if (result.status === "skipped") {
		console.log(`skipped: ${result.reason}`);
		return;
	}

	console.log(
		result.campaignRowsSynced === 0
			? "done: 0 campaign rows — the account has no serving campaign in this window yet."
			: `done: ${result.campaignRowsSynced} campaign rows (${result.skippedRows} skipped)`,
	);
	console.log(`run id: ${result.syncRunId}`);
}

main().catch((error: unknown) => {
	console.error(`Failed: ${error instanceof Error ? error.message : String(error)}`);
	process.exitCode = 1;
});
