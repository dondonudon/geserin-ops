/**
 * Index-status check for every URL in the sitemap.
 *
 * Search Analytics (the daily sync) answers "what did these pages earn". It
 * cannot answer "did Google actually index them", which on a new domain is the
 * question that matters: a page in `Discovered – currently not indexed` needs
 * internal links and crawl budget, while `Crawled – currently not indexed` means
 * Google fetched it and declined to rank it — a content problem with a different
 * fix. The URL Inspection API is the only place that distinction is exposed.
 *
 * Usage (tsx resolves the `server-only` alias via scripts/tsconfig.json):
 *
 *   npm run seo:inspect
 *   npm run seo:inspect -- --property=sc-domain:geserin.com
 *   npm run seo:inspect -- --url=https://geserin.com/en/movers-semarang
 *   npm run seo:inspect -- --sitemap=https://geserin.com/sitemap.xml --json
 *
 * Requires `GSC_SERVICE_ACCOUNT_KEY` (a service-account JSON) and the service
 * account to have at least full access to the property — the inspection endpoint
 * refuses credentials that can only read Search Analytics for a URL they do not
 * own. Quota is 2,000 inspections/day, so a sitemap of a few dozen URLs is free;
 * the script still inspects sequentially rather than in parallel.
 *
 * Exit code is non-zero only when the run itself failed (bad credentials, API
 * disabled, sitemap unreachable). Pages Google has not indexed are a finding,
 * not an error.
 */

import { GoogleAuth } from "google-auth-library";
import { loadServiceAccountCredentials } from "@/lib/search-console/client";

const INSPECT_ENDPOINT = "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect";
const DEFAULT_PROPERTY = "sc-domain:geserin.com";
const DEFAULT_SITEMAP = "https://geserin.com/sitemap.xml";
const REQUEST_PAUSE_MS = 250;

interface Args {
	property: string;
	sitemap: string;
	urls: string[];
	json: boolean;
}

interface IndexStatus {
	verdict?: string;
	coverageState?: string;
	indexingState?: string;
	robotsTxtState?: string;
	pageFetchState?: string;
	lastCrawlTime?: string;
	googleCanonical?: string;
	userCanonical?: string;
	crawledAs?: string;
}

function usage(): void {
	console.error(
		[
			"Usage: npm run seo:inspect [-- --property=sc-domain:example.com]",
			"                            [--sitemap=https://example.com/sitemap.xml]",
			"                            [--url=https://example.com/page ...] [--json]",
		].join("\n"),
	);
}

function parseArgs(argv: string[]): Args {
	const urls: string[] = [];
	let property = process.env.GSC_SITE_URL ?? DEFAULT_PROPERTY;
	let sitemap = DEFAULT_SITEMAP;
	let json = false;

	for (const arg of argv) {
		if (arg === "--json") {
			json = true;
			continue;
		}
		if (arg === "--help" || arg === "-h") {
			usage();
			process.exit(0);
		}
		const match = arg.match(/^--([^=]+)=(.*)$/);
		if (!match) {
			console.error(`Error: unrecognised argument "${arg}".`);
			usage();
			process.exit(1);
		}
		const [, key, value] = match;
		if (key === "property") property = value;
		else if (key === "sitemap") sitemap = value;
		else if (key === "url") urls.push(value);
		else {
			console.error(`Error: unknown option "--${key}".`);
			usage();
			process.exit(1);
		}
	}

	return { property, sitemap, urls, json };
}

/** Pull `<loc>` values out of a sitemap. Enough for the shape Next emits. */
function parseSitemap(xml: string): string[] {
	const pattern = /<loc>\s*(?:<!\[CDATA\[)?([^<\]]+?)(?:\]\]>)?\s*<\/loc>/g;
	const urls = new Set<string>();
	let match = pattern.exec(xml);
	while (match !== null) {
		urls.add(match[1].trim());
		match = pattern.exec(xml);
	}
	// The repo's tsconfig targets a pre-ES2015 lib, so a Set cannot be spread.
	return Array.from(urls);
}

async function loadSitemapUrls(sitemap: string): Promise<string[]> {
	const res = await fetch(sitemap, { headers: { "user-agent": "geserin-ops seo:inspect" } });
	if (!res.ok) {
		throw new Error(`Sitemap ${sitemap} returned HTTP ${res.status}.`);
	}
	const urls = parseSitemap(await res.text());
	if (urls.length === 0) {
		throw new Error(`Sitemap ${sitemap} contained no <loc> entries.`);
	}
	return urls;
}

async function getAccessToken(): Promise<string> {
	const auth = new GoogleAuth({
		credentials: loadServiceAccountCredentials(),
		scopes: ["https://www.googleapis.com/auth/webmasters.readonly"],
	});
	const client = await auth.getClient();
	const token = await client.getAccessToken();
	if (!token.token) throw new Error("Failed to obtain a Search Console access token.");
	return token.token;
}

async function inspect(
	token: string,
	property: string,
	url: string,
): Promise<IndexStatus | { error: string }> {
	const res = await fetch(INSPECT_ENDPOINT, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ inspectionUrl: url, siteUrl: property, languageCode: "en-US" }),
	});

	if (!res.ok) {
		const detail = await res.text().catch(() => "");
		const hint =
			res.status === 403
				? " — the service account is not a user/owner of this property, or the API is disabled"
				: "";
		return { error: `HTTP ${res.status}${hint}${detail ? `: ${detail.slice(0, 160)}` : ""}` };
	}

	const body = (await res.json()) as {
		inspectionResult?: { indexStatusResult?: IndexStatus };
	};
	return body.inspectionResult?.indexStatusResult ?? {};
}

function shorten(url: string, root: string): string {
	return url.startsWith(root) ? url.slice(root.length) || "/" : url;
}

async function main(): Promise<void> {
	const args = parseArgs(process.argv.slice(2));
	const urls = args.urls.length > 0 ? args.urls : await loadSitemapUrls(args.sitemap);
	const token = await getAccessToken();

	if (!args.json) {
		console.log(`Property : ${args.property}`);
		console.log(`Source   : ${args.urls.length > 0 ? "--url arguments" : args.sitemap}`);
		console.log(`URLs     : ${urls.length}\n`);
	}

	const rows: Array<{ url: string; status: IndexStatus; error?: string }> = [];

	for (const url of urls) {
		const result = await inspect(token, args.property, url);
		rows.push(
			"error" in result ? { url, status: {}, error: result.error } : { url, status: result },
		);
		if (!args.json) {
			const status = rows[rows.length - 1];
			const label = status.error ?? status.status.coverageState ?? "(no status)";
			console.log(`  ${label.padEnd(42)} ${shorten(url, "https://geserin.com")}`);
		}
		await new Promise((resolve) => setTimeout(resolve, REQUEST_PAUSE_MS));
	}

	if (args.json) {
		console.log(JSON.stringify(rows, null, 2));
	} else {
		console.log("\nDetails");
		for (const row of rows) {
			const s = row.status;
			console.log(`\n${row.url}`);
			if (row.error) {
				console.log(`  error          ${row.error}`);
				continue;
			}
			console.log(`  verdict        ${s.verdict ?? "—"}`);
			console.log(`  coverage       ${s.coverageState ?? "—"}`);
			console.log(`  indexing       ${s.indexingState ?? "—"}`);
			console.log(`  fetch          ${s.pageFetchState ?? "—"}`);
			console.log(`  robots.txt     ${s.robotsTxtState ?? "—"}`);
			console.log(`  last crawl     ${s.lastCrawlTime ?? "never"}`);
			console.log(`  crawled as     ${s.crawledAs ?? "—"}`);
			if (s.googleCanonical && s.googleCanonical !== s.userCanonical) {
				console.log(
					`  canonical      Google chose ${s.googleCanonical} (page says ${s.userCanonical})`,
				);
			}
		}

		// Group by coverage state: the fix differs per bucket, so the count per
		// bucket is the only summary worth printing.
		const buckets = new Map<string, number>();
		for (const row of rows) {
			const key = row.error ? "inspection failed" : (row.status.coverageState ?? "unknown");
			buckets.set(key, (buckets.get(key) ?? 0) + 1);
		}
		console.log("\nSummary");
		for (const [label, count] of Array.from(buckets.entries()).sort((a, b) => b[1] - a[1])) {
			console.log(`  ${String(count).padStart(3)}  ${label}`);
		}
	}

	const failed = rows.filter((row) => row.error).length;
	if (failed > 0) {
		process.exitCode = 1;
	}
}

main().catch((err) => {
	console.error(`\nInspection failed: ${err instanceof Error ? err.message : String(err)}`);
	process.exit(1);
});
