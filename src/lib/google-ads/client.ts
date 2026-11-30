import "server-only";

import { GoogleAuth } from "google-auth-library";
import type { AdsCampaignRow, AdsCredentials, AdsErrorCode, AdsSearchStreamChunk } from "./types";

/**
 * Google Ads API client (server-only).
 *
 * Authenticates either as a **service account** (preferred, and what Google
 * recommends) or with an **OAuth2 refresh token**.
 *
 * The service-account route works by adding the service account's email as a
 * user inside the Ads account — no Workspace domain-wide delegation is involved,
 * which is a common misconception. It is configuration, not a consent flow, so
 * it cannot be broken by a token expiring or by the granting employee leaving.
 * `resolveAdsAuth` prefers it and falls back to OAuth when a key is absent.
 *
 * @security Never log the refresh token, the client secret, the developer token,
 * the private key, or the access token. Errors are normalized so credential
 * material cannot reach callers or the UI.
 */

/**
 * API version, overridable by env so a retirement is a one-line fix.
 *
 * Two separate reasons to stay at v25+:
 *
 * 1. Retirement. Measured 2026-11-25: v17–v21 retired, v22 deprecated and
 *    blocked, v23–v26 accepted. A retired version answers with Google's HTML
 *    404 page before the API is enabled and `UNSUPPORTED_VERSION` after, so the
 *    failure looks like a wrong URL or a bad request rather than a dead version.
 * 2. Error quality. v25+ reports a Cloud project that is not approved for
 *    production as `CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION`; v24 and earlier
 *    report the same condition as `ACTION_NOT_PERMITTED`, which reads like a
 *    permission problem on the account and sends you looking in the wrong place.
 *
 * When bumping, probe rather than guess: ask several versions for the same
 * query and read `requestError`. The floor moves roughly quarterly.
 */
export const DEFAULT_ADS_API_VERSION = "v26";

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
/** Refresh a little early so a request never races the expiry. */
const TOKEN_SKEW_MS = 60_000;

export const DEFAULT_GAQL = `
	SELECT campaign.id, campaign.name, segments.date,
	       metrics.impressions, metrics.clicks, metrics.cost_micros,
	       metrics.conversions, metrics.all_conversions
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

/** The only scope the Ads API accepts. There is no read-only variant. */
const ADS_SCOPE = "https://www.googleapis.com/auth/adwords";

export type AdsServiceAccountKey = {
	client_email: string;
	private_key: string;
	[key: string]: unknown;
};

/**
 * Credentials for the OAuth refresh-token flow.
 *
 * Kept as its own type because callers may inject it directly (tests, scripts),
 * independently of how the environment is shaped.
 */
/** Validate a customer id. Returns undefined when absent — the id is per call. */
function optionalCustomerId(raw: string | undefined): string | undefined {
	const customerId = (raw ?? "").replace(/-/g, "").trim();
	if (!customerId) return undefined;
	if (!/^\d{10}$/.test(customerId)) {
		throw new AdsError(
			"MISSING_CONFIGURATION",
			"Customer id must be the 10-digit account id (dashes are stripped if present)",
		);
	}
	return customerId;
}

/**
 * The developer token is optional.
 *
 * Developer tokens were sunset on 2026-09-09. The header is still accepted and
 * ignored, so it is sent when present and omitted otherwise. What actually gates
 * production access now is the access level of the Cloud project that owns the
 * credentials — see `PROJECT_NOT_APPROVED`.
 */
function optionalDeveloperToken(env: Env): string | undefined {
	return env.ADS_DEVELOPER_TOKEN?.trim() || undefined;
}

/**
 * Read OAuth refresh-token credentials from the environment.
 *
 * Only used when the service-account key is absent, so it throws rather than
 * silently returning a half-populated object.
 */
export function loadAdsCredentials(env: Env = process.env as Env): AdsCredentials {
	const map = {
		clientId: env.ADS_CLIENT_ID,
		clientSecret: env.ADS_CLIENT_SECRET,
		refreshToken: env.ADS_REFRESH_TOKEN,
	};
	const missing = Object.entries(map)
		.filter(([, value]) => !value?.trim())
		.map(([key]) => key);

	if (missing.length > 0) {
		throw new AdsError(
			"MISSING_CONFIGURATION",
			`Google Ads OAuth is not configured: missing ${missing.join(", ")}`,
		);
	}

	return {
		developerToken: optionalDeveloperToken(env),
		clientId: (map.clientId ?? "").trim(),
		clientSecret: (map.clientSecret ?? "").trim(),
		refreshToken: (map.refreshToken ?? "").trim(),
		customerId: optionalCustomerId(env.ADS_CUSTOMER_ID),
		loginCustomerId: env.ADS_LOGIN_CUSTOMER_ID?.replace(/-/g, "").trim() || undefined,
	};
}

/**
 * Parse a service-account key.
 *
 * Falls back to `GSC_SERVICE_ACCOUNT_KEY` for the same reason the GA4 client
 * does: it is normally the same principal, so one key serves Search Console,
 * Analytics and Ads. A separate variable exists so Ads can be pointed at a
 * different account without disturbing the others.
 */
export function loadAdsServiceAccountKey(
	env: Env = process.env as Env,
): AdsServiceAccountKey | null {
	const raw = env.ADS_SERVICE_ACCOUNT_KEY?.trim() || env.GSC_SERVICE_ACCOUNT_KEY?.trim();
	if (!raw) return null;

	let parsed: AdsServiceAccountKey;
	try {
		parsed = JSON.parse(raw) as AdsServiceAccountKey;
	} catch {
		throw new AdsError("INVALID_CREDENTIALS", "The Ads service-account key contains invalid JSON");
	}
	if (!parsed.client_email || !parsed.private_key) {
		throw new AdsError(
			"INVALID_CREDENTIALS",
			"The Ads service-account key is missing client_email or private_key",
		);
	}
	return parsed;
}

/**
 * How the Ads client will authenticate.
 *
 * Google recommends the service-account workflow over the single-user OAuth one:
 * the service account is added as a user inside the Ads account, so access is a
 * configuration step rather than a consent flow. OAuth is kept because it is the
 * only option when organizational policy forbids service accounts.
 */
export type AdsAuth =
	| {
			kind: "service-account";
			developerToken?: string;
			/** Default only. The sync passes the customer it is syncing per call. */
			customerId?: string;
			loginCustomerId?: string;
			key: AdsServiceAccountKey;
	  }
	| { kind: "oauth"; credentials: AdsCredentials };

/**
 * Resolve the auth mode from the environment, service account first.
 *
 * Both modes still need the developer token (it is an Ads-account credential,
 * not an OAuth one) and a customer id.
 */
export function resolveAdsAuth(env: Env = process.env as Env): AdsAuth {
	const key = loadAdsServiceAccountKey(env);
	const loginCustomerId = env.ADS_LOGIN_CUSTOMER_ID?.replace(/-/g, "").trim() || undefined;

	if (key) {
		return {
			kind: "service-account",
			developerToken: optionalDeveloperToken(env),
			customerId: optionalCustomerId(env.ADS_CUSTOMER_ID),
			loginCustomerId,
			key,
		};
	}

	const hasOAuth = Boolean(env.ADS_CLIENT_ID?.trim() && env.ADS_REFRESH_TOKEN?.trim());
	if (!hasOAuth) {
		throw new AdsError(
			"MISSING_CONFIGURATION",
			"Google Ads has no usable credentials: set ADS_SERVICE_ACCOUNT_KEY (or GSC_SERVICE_ACCOUNT_KEY), or the OAuth set ADS_CLIENT_ID + ADS_CLIENT_SECRET + ADS_REFRESH_TOKEN",
		);
	}

	return { kind: "oauth", credentials: loadAdsCredentials(env) };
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
		resolveAdsAuth(env);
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
	// Since the developer-token sunset, "this project may only touch test
	// accounts" is the single most likely 403 — and the fix is an application on
	// the Cloud project, not anything to do with the Ads account.
	if (
		detail !== undefined &&
		/CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION|ACTION_NOT_PERMITTED|not approved for production/i.test(
			detail,
		)
	) {
		return "PROJECT_NOT_APPROVED";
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

async function requestServiceAccountToken(
	key: AdsServiceAccountKey,
	now: () => number,
): Promise<string> {
	// GoogleAuth performs the JWT-bearer exchange itself; there is no scope
	// parameter on the request because the scope is bound into the assertion.
	const auth = new GoogleAuth({ credentials: key, scopes: [ADS_SCOPE] });
	const client = await auth.getClient();
	const token = await client.getAccessToken();
	if (!token.token) {
		throw new AdsError("INVALID_CREDENTIALS", "Service account returned no access token");
	}

	cachedToken = {
		token: token.token,
		// Google issues 1-hour tokens; mirror the OAuth path's conservative
		// treatment rather than reading an undocumented property off the client.
		expiresAt: now() + 55 * 60 * 1000,
	};
	return token.token;
}

async function getAccessToken(
	auth: AdsAuth,
	fetchImpl: typeof fetch,
	now: () => number,
): Promise<string> {
	if (cachedToken && cachedToken.expiresAt - TOKEN_SKEW_MS > now()) {
		return cachedToken.token;
	}
	return auth.kind === "service-account"
		? requestServiceAccountToken(auth.key, now)
		: requestAccessToken(auth.credentials, fetchImpl);
}

export type SearchStreamOptions = {
	fetchImpl?: typeof fetch;
	/** Injected in tests to bypass token acquisition entirely. */
	accessToken?: string;
	/** Injected in tests to bypass env resolution. */
	auth?: AdsAuth;
	/**
	 * Which account to query.
	 *
	 * Required in practice: a deployment can hold several advertiser accounts
	 * under one manager, so the target is a property of the *call*, not of the
	 * process. `ADS_CUSTOMER_ID` is only a default for scripts.
	 */
	customerId?: string;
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
	const auth = options.auth ?? resolveAdsAuth();
	const fetchImpl = options.fetchImpl ?? fetch;
	const version = options.version ?? process.env.ADS_API_VERSION ?? DEFAULT_ADS_API_VERSION;
	const token =
		options.accessToken ?? (await getAccessToken(auth, fetchImpl, options.now ?? Date.now));

	const developerToken =
		auth.kind === "service-account" ? auth.developerToken : auth.credentials.developerToken;
	const customerId =
		options.customerId ??
		(auth.kind === "service-account" ? auth.customerId : auth.credentials.customerId);
	if (!customerId) {
		throw new AdsError(
			"MISSING_CONFIGURATION",
			"No customer id for this request: pass one per call (the sync does), or set ADS_CUSTOMER_ID as a default",
		);
	}
	const loginCustomerId =
		auth.kind === "service-account" ? auth.loginCustomerId : auth.credentials.loginCustomerId;

	const headers: Record<string, string> = {
		Authorization: `Bearer ${token}`,
		"content-type": "application/json",
	};
	// Sunset header: harmless while Google still accepts it, and the API starts
	// rejecting it in a future major version, so it is sent only if configured.
	if (developerToken) headers["developer-token"] = developerToken;
	if (loginCustomerId) headers["login-customer-id"] = loginCustomerId;

	const res = await fetchImpl(
		`https://googleads.googleapis.com/${version}/customers/${customerId}/googleAds:searchStream`,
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

/** A thin reflect of the mutate response: Google returns one entry per operation. */
export type MutateResult = {
	results?: Array<Record<string, unknown>>;
	/** Present when `partialFailure` is set and some operations were rejected. */
	partialFailureError?: { code?: number; message?: string };
};

/** Resource names the mutate endpoint accepts, e.g. `campaignCriteria`. */
export type MutateResource =
	| "campaigns"
	| "adGroups"
	| "adGroupCriteria"
	| "campaignCriteria"
	| "conversionActions"
	| "campaignBudgets";

/**
 * Apply mutations to one Ads resource.
 *
 * The counterpart to `searchStream`: same auth, same error normalization, one
 * resource per call. Mutations are sent with `partialFailure` so a single
 * rejected operation does not silently discard the rest — the response names the
 * failures and the caller decides whether that is acceptable.
 */
export async function mutateAds(
	resource: MutateResource,
	operations: Array<Record<string, unknown>>,
	options: SearchStreamOptions = {},
): Promise<MutateResult> {
	const auth = options.auth ?? resolveAdsAuth();
	const fetchImpl = options.fetchImpl ?? fetch;
	const version = options.version ?? process.env.ADS_API_VERSION ?? DEFAULT_ADS_API_VERSION;
	const token =
		options.accessToken ?? (await getAccessToken(auth, fetchImpl, options.now ?? Date.now));

	const developerToken =
		auth.kind === "service-account" ? auth.developerToken : auth.credentials.developerToken;
	const customerId =
		options.customerId ??
		(auth.kind === "service-account" ? auth.customerId : auth.credentials.customerId);
	if (!customerId) {
		throw new AdsError(
			"MISSING_CONFIGURATION",
			"No customer id for this request: pass one per call, or set ADS_CUSTOMER_ID as a default",
		);
	}
	const loginCustomerId =
		auth.kind === "service-account" ? auth.loginCustomerId : auth.credentials.loginCustomerId;

	const headers: Record<string, string> = {
		Authorization: `Bearer ${token}`,
		"content-type": "application/json",
	};
	if (developerToken) headers["developer-token"] = developerToken;
	if (loginCustomerId) headers["login-customer-id"] = loginCustomerId;

	const res = await fetchImpl(
		`https://googleads.googleapis.com/${version}/customers/${customerId}/${resource}:mutate`,
		{ method: "POST", headers, body: JSON.stringify({ operations, partialFailure: true }) },
	);

	if (!res.ok) {
		const detail = await res.text().catch(() => "");
		throw new AdsError(
			normalizeErrorCode(res.status, detail),
			`Google Ads mutate error (${res.status})${detail ? `: ${detail.slice(0, 300)}` : ""}`,
			res.status,
		);
	}

	return (await res.json()) as MutateResult;
}
