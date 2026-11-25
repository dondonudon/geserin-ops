import "server-only";

import { GoogleAuth } from "google-auth-library";
import type {
	Ga4ErrorCode,
	Ga4ReportRequest,
	Ga4ReportResponse,
	Ga4ReportRow,
	ServiceAccountKey,
} from "./types";

/**
 * Google Analytics 4 — Data API client (server-only).
 *
 * Same shape as `search-console/client.ts`: service-account key → GoogleAuth →
 * short-lived token → raw `fetch`. No `googleapis` package, per repo policy.
 *
 * Two credentials are accepted, in order: `GA4_SERVICE_ACCOUNT_KEY`, then
 * `GSC_SERVICE_ACCOUNT_KEY`. They are normally the same principal, so the
 * fallback keeps one key to rotate; the separate variable exists so analytics
 * can be pointed at a different account without editing the GSC setup.
 *
 * @security Never log the access token, the Authorization header, or the key.
 */

const GA4_SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
const GA4_BASE = "https://analyticsdata.googleapis.com/v1beta";

/** Page size for the offset loop. GA4 allows up to 100k; 10k keeps responses small. */
export const DEFAULT_PAGE_SIZE = 10_000;
/** Defensive cap, same rationale as the GSC client. */
export const DEFAULT_MAX_PAGES = 10;

export const DEFAULT_METRICS = [
	"sessions",
	"activeUsers",
	"conversions",
	"engagementRate",
] as const;

export class Ga4Error extends Error {
	readonly code: Ga4ErrorCode;
	readonly status?: number;

	constructor(code: Ga4ErrorCode, message: string, status?: number) {
		super(message);
		this.name = "Ga4Error";
		this.code = code;
		this.status = status;
	}
}

/** Numeric GA4 property id from the environment. */
export function loadGa4PropertyId(): string {
	const raw = process.env.GA4_PROPERTY_ID?.trim();
	if (!raw) {
		throw new Ga4Error("MISSING_CONFIGURATION", "GA4_PROPERTY_ID is not configured");
	}
	// The G-… measurement id is the mistake everyone makes once; reject it here
	// rather than letting Google answer with an opaque 404.
	if (!/^\d+$/.test(raw)) {
		throw new Ga4Error(
			"MISSING_CONFIGURATION",
			"GA4_PROPERTY_ID must be the numeric property id, not the G-… measurement id",
		);
	}
	return raw;
}

/** Parse + validate the service-account key. */
export function loadServiceAccountCredentials(): ServiceAccountKey {
	const raw = process.env.GA4_SERVICE_ACCOUNT_KEY ?? process.env.GSC_SERVICE_ACCOUNT_KEY;
	if (!raw) {
		throw new Ga4Error(
			"MISSING_CONFIGURATION",
			"Neither GA4_SERVICE_ACCOUNT_KEY nor GSC_SERVICE_ACCOUNT_KEY is configured",
		);
	}

	let parsed: ServiceAccountKey;
	try {
		parsed = JSON.parse(raw) as ServiceAccountKey;
	} catch {
		throw new Ga4Error("INVALID_CREDENTIALS", "The GA4 service-account key is not valid JSON");
	}

	if (!parsed.client_email || !parsed.private_key) {
		throw new Ga4Error(
			"INVALID_CREDENTIALS",
			"The GA4 service-account key is missing client_email or private_key",
		);
	}
	return parsed;
}

/**
 * Map an HTTP status into a normalized code. As with Search Console, a 403 has
 * two causes the body distinguishes: the Data API not enabled in the Cloud
 * project, versus the service account having no grant on the property.
 */
export function normalizeErrorCode(status: number, detail?: string): Ga4ErrorCode {
	if (status === 401) return "INVALID_CREDENTIALS";
	if (status === 403) {
		const disabled =
			detail !== undefined &&
			/has not been used in project|is disabled|accessNotConfigured|SERVICE_DISABLED|serviceusage/i.test(
				detail,
			);
		return disabled ? "API_DISABLED" : "UNAUTHORIZED_PROPERTY";
	}
	if (status === 429) return "RATE_LIMITED";
	return status >= 500 ? "GOOGLE_API_ERROR" : "UNKNOWN";
}

async function getAccessToken(): Promise<string> {
	const auth = new GoogleAuth({
		credentials: loadServiceAccountCredentials(),
		scopes: [GA4_SCOPE],
	});
	const client = await auth.getClient();
	const token = await client.getAccessToken();
	if (!token.token) {
		throw new Ga4Error("INVALID_CREDENTIALS", "Failed to obtain a GA4 access token");
	}
	return token.token;
}

async function readErrorDetail(res: Response): Promise<string> {
	try {
		return (await res.text()).slice(0, 200);
	} catch {
		return "";
	}
}

export type RunReportOptions = {
	/** Injected in tests; defaults to the global fetch. */
	fetchImpl?: typeof fetch;
	/** Injected in tests to skip Google auth entirely. */
	accessToken?: string;
	propertyId?: string;
};

/** Execute one `runReport` page. */
export async function runGa4Report(
	request: Ga4ReportRequest,
	options: RunReportOptions = {},
): Promise<Ga4ReportResponse> {
	const propertyId = options.propertyId ?? loadGa4PropertyId();
	const token = options.accessToken ?? (await getAccessToken());
	const fetchImpl = options.fetchImpl ?? fetch;

	const res = await fetchImpl(`${GA4_BASE}/properties/${propertyId}:runReport`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			dateRanges: [{ startDate: request.startDate, endDate: request.endDate }],
			dimensions: request.dimensions.map((name) => ({ name })),
			metrics: (request.metrics ?? [...DEFAULT_METRICS]).map((name) => ({ name })),
			limit: request.limit ?? DEFAULT_PAGE_SIZE,
			offset: request.offset ?? 0,
			keepEmptyRows: false,
		}),
	});

	if (!res.ok) {
		const detail = await readErrorDetail(res);
		throw new Ga4Error(
			normalizeErrorCode(res.status, detail),
			`GA4 Data API error (${res.status})${detail ? `: ${detail}` : ""}`,
			res.status,
		);
	}

	return (await res.json()) as Ga4ReportResponse;
}

/**
 * Fetch every row for a report, paging by `offset`.
 *
 * `fetchPage` is injectable so the loop is unit-tested without auth or network.
 */
export async function runGa4ReportAllPages(
	request: Omit<Ga4ReportRequest, "offset">,
	options: RunReportOptions & {
		maxPages?: number;
		fetchPage?: (offset: number, limit: number) => Promise<Ga4ReportResponse>;
	} = {},
): Promise<Ga4ReportRow[]> {
	const pageSize = request.limit ?? DEFAULT_PAGE_SIZE;
	const maxPages = options.maxPages ?? DEFAULT_MAX_PAGES;
	const fetchPage =
		options.fetchPage ??
		(async (offset: number, limit: number) => runGa4Report({ ...request, limit, offset }, options));

	const rows: NonNullable<Ga4ReportResponse["rows"]> = [];
	for (let page = 0; page < maxPages; page++) {
		const response = await fetchPage(page * pageSize, pageSize);
		const pageRows = response.rows ?? [];
		rows.push(...pageRows);
		if (pageRows.length < pageSize) break;
	}
	return rows;
}
