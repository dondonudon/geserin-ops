import "server-only";

import type { AdsCampaignRow, AdsCredentials, AdsErrorCode, AdsSearchStreamChunk } from "./types";

/**
 * Google Ads API client (server-only).
 *
 * Uses the OAuth2 refresh-token flow rather than a service account: the Ads API
 * refuses service-account credentials unless the account has Workspace
 * domain-wide delegation, which this project does not have.
 *
 * @security Never log the refresh token, the client secret, the developer token,
 * or the access token. Errors are normalized so credential material cannot
 * reach callers or the UI.
 */

/**
 * API version is pinned by env so a deprecated version can be bumped without a
 * code change.
 *
 * Version churn is the sharpest edge in this API: Google retires versions about
 * a year after release, and a retired version answers with an HTML 404 (before
 * the API is enabled) or `UNSUPPORTED_VERSION` (after). Measured 2026-11-25:
 * v17–v21 retired, v22 deprecated-and-blocked, v23–v26 accepted.
 *
 * When this needs bumping again, probe rather than guess: ask several versions
 * for the same query and read `requestError`. The floor moves roughly quarterly.
 */
export const DEFAULT_ADS_API_VERSION = "v24";

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
/** Refresh a little early so a request never races the expiry. */
const TOKEN_SKEW_MS = 60_000;

export const DEFAULT_GAQL = `
	SELECT campaign.id, campaign.name, segments.date,
	       metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions
	FROM campaign
	WHERE segments.date BETWEEN '{start}' AND '{end}'
`;

export class AdsError extends Error {
	readonly code: AdsErrorCode;
	readonly status?: number;

	constructor(code: AdsErrorCode, message: string, status?: number) {
		super(message);
		this.name = "AdsError";
		this.code = code;
		this.status = status;
	}
}

type Env = Partial<Record<string, string>>;

/**
 * Read credentials from the environment.
 *
 * `ADS_LOGIN_CUSTOMER_ID` is optional and only needed when the reporting account
 * is a child of a manager account.
 */
export function loadAdsCredentials(env: Env = process.env as Env): AdsCredentials {
	const map = {
		developerToken: env.ADS_DEVELOPER_TOKEN,
		clientId: env.ADS_CLIENT_ID,
		clientSecret: env.ADS_CLIENT_SECRET,
		refreshToken: env.ADS_REFRESH_TOKEN,
		customerId: env.ADS_CUSTOMER_ID,
	};
	const missing = Object.entries(map)
		.filter(([, value]) => !value?.trim())
		.map(([key]) => key);

	if (missing.length > 0) {
		throw new AdsError(
			"MISSING_CONFIGURATION",
			`Google Ads is not configured: missing ${missing.join(", ")}`,
		);
	}

	const customerId = (map.customerId ?? "").replace(/-/g, "").trim();
	if (!/^\d{10}$/.test(customerId)) {
		throw new AdsError(
			"MISSING_CONFIGURATION",
			"ADS_CUSTOMER_ID must be the 10-digit account id (dashes are stripped if present)",
		);
	}

	return {
		developerToken: (map.developerToken ?? "").trim(),
		clientId: (map.clientId ?? "").trim(),
		clientSecret: (map.clientSecret ?? "").trim(),
		refreshToken: (map.refreshToken ?? "").trim(),
		customerId,
		loginCustomerId: env.ADS_LOGIN_CUSTOMER_ID?.replace(/-/g, "").trim() || undefined,
	};
}

/**
 * Whether the sync should run at all.
 *
 * This is the switch that makes the platform dormant rather than broken: with no
 * Ads account yet, callers skip the run (recording a reason) instead of failing
 * the daily cron.
 */
export function adsIsConfigured(env: Env = process.env as Env): boolean {
	try {
		loadAdsCredentials(env);
		return true;
	} catch {
		return false;
	}
}

/** Map an HTTP status into a normalized code. */
export function normalizeErrorCode(status: number, detail?: string): AdsErrorCode {
	// Version deprecation arrives as a generic 400 INVALID_ARGUMENT, so the body
	// is the only way to make it actionable.
	if (detail !== undefined && /UNSUPPORTED_VERSION|is deprecated|version.+blocked/i.test(detail)) {
		return "UNSUPPORTED_VERSION";
	}
	if (status === 401) return "INVALID_CREDENTIALS";
	if (status === 403) {
		if (
			detail !== undefined &&
			/has not been used in project|is disabled|SERVICE_DISABLED|serviceusage/i.test(detail)
		) {
			return "API_DISABLED";
		}
		// A bad/expired developer token and a customer the token cannot see both
		// arrive as 403; the body is the only way to tell them apart.
		if (detail !== undefined && /developer token/i.test(detail)) return "MISSING_CONFIGURATION";
		return "UNAUTHORIZED_CUSTOMER";
	}
	if (status === 429) return "RATE_LIMITED";
	return status >= 500 ? "GOOGLE_API_ERROR" : "UNKNOWN";
}

type CachedToken = { token: string; expiresAt: number };
let cachedToken: CachedToken | null = null;

/** Test seam only — a cached token would otherwise leak between test cases. */
export function clearAdsTokenCache(): void {
	cachedToken = null;
}

async function requestAccessToken(
	credentials: AdsCredentials,
	fetchImpl: typeof fetch,
): Promise<string> {
	const body = new URLSearchParams({
		grant_type: "refresh_token",
		client_id: credentials.clientId,
		client_secret: credentials.clientSecret,
		refresh_token: credentials.refreshToken,
	});

	const res = await fetchImpl(TOKEN_ENDPOINT, {
		method: "POST",
		headers: { "content-type": "application/x-www-form-urlencoded" },
		body,
	});

	if (!res.ok) {
		// The body distinguishes "invalid_grant" (revoked/expired refresh token)
		// from a bad client secret; neither is safe to log verbatim.
		const detail = await res.text().catch(() => "");
		throw new AdsError(
			"INVALID_CREDENTIALS",
			`Google OAuth token exchange failed (${res.status})${detail ? `: ${detail.slice(0, 120)}` : ""}`,
			res.status,
		);
	}

	const payload = (await res.json()) as { access_token?: string; expires_in?: number };
	if (!payload.access_token) {
		throw new AdsError("INVALID_CREDENTIALS", "OAuth response contained no access_token");
	}

	cachedToken = {
		token: payload.access_token,
		expiresAt: Date.now() + (payload.expires_in ?? 3600) * 1000,
	};
	return payload.access_token;
}

async function getAccessToken(
	credentials: AdsCredentials,
	fetchImpl: typeof fetch,
	now: () => number,
): Promise<string> {
	if (cachedToken && cachedToken.expiresAt - TOKEN_SKEW_MS > now()) {
		return cachedToken.token;
	}
	return requestAccessToken(credentials, fetchImpl);
}

export type SearchStreamOptions = {
	fetchImpl?: typeof fetch;
	/** Injected in tests to bypass the OAuth exchange. */
	accessToken?: string;
	credentials?: AdsCredentials;
	now?: () => number;
	version?: string;
};

/**
 * Run one GAQL query via `googleAds:searchStream` and return the flattened rows.
 *
 * `searchStream` returns an array of batches; callers want one flat list.
 */
export async function searchStream(
	query: string,
	options: SearchStreamOptions = {},
): Promise<AdsCampaignRow[]> {
	const credentials = options.credentials ?? loadAdsCredentials();
	const token =
		options.accessToken ??
		(await getAccessToken(credentials, options.fetchImpl ?? fetch, options.now ?? Date.now));
	const fetchImpl = options.fetchImpl ?? fetch;
	const version = options.version ?? process.env.ADS_API_VERSION ?? DEFAULT_ADS_API_VERSION;

	const headers: Record<string, string> = {
		Authorization: `Bearer ${token}`,
		"developer-token": credentials.developerToken,
		"content-type": "application/json",
	};
	if (credentials.loginCustomerId) headers["login-customer-id"] = credentials.loginCustomerId;

	const res = await fetchImpl(
		`https://googleads.googleapis.com/${version}/customers/${credentials.customerId}/googleAds:searchStream`,
		{ method: "POST", headers, body: JSON.stringify({ query }) },
	);

	if (!res.ok) {
		const detail = await res.text().catch(() => "");
		const code = normalizeErrorCode(res.status, detail);
		throw new AdsError(
			code,
			code === "UNSUPPORTED_VERSION"
				? `Google Ads API ${version} is no longer accepted — set ADS_API_VERSION to a supported version (${detail.slice(0, 140)})`
				: `Google Ads API error (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`,
			res.status,
		);
	}

	const chunks = (await res.json()) as AdsSearchStreamChunk[];
	return chunks.flatMap((chunk) => chunk.results ?? []);
}

/** Build the campaign report query for a date range (YYYY-MM-DD). */
export function buildCampaignQuery(startDate: string, endDate: string): string {
	return DEFAULT_GAQL.replace("{start}", startDate).replace("{end}", endDate);
}
