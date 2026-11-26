import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	adsIsConfigured,
	clearAdsTokenCache,
	loadAdsCredentials,
	loadAdsServiceAccountKey,
	normalizeErrorCode,
	resolveAdsAuth,
	searchStream,
} from "@/lib/google-ads/client";
import type { AdsCredentials } from "@/lib/google-ads/types";

const credentials: AdsCredentials = {
	developerToken: "dev-token",
	clientId: "client-id",
	clientSecret: "client-secret",
	refreshToken: "refresh-token",
	customerId: "1234567890",
};

/** `searchStream` takes a resolved auth mode, not loose credentials. */
const oauthAuth = { kind: "oauth" as const, credentials };

const SERVICE_ACCOUNT_JSON = JSON.stringify({
	client_email: "geserin@geserin.iam.gserviceaccount.com",
	private_key: "-----BEGIN PRIVATE KEY-----\nnot-a-real-key\n-----END PRIVATE KEY-----\n",
});

const FULL_ENV = {
	ADS_DEVELOPER_TOKEN: "dev-token",
	ADS_CLIENT_ID: "client-id",
	ADS_CLIENT_SECRET: "client-secret",
	ADS_REFRESH_TOKEN: "refresh-token",
	ADS_CUSTOMER_ID: "1234567890",
};

/** No OAuth variables at all — this is the configuration Ads should prefer. */
const SA_ENV = {
	ADS_DEVELOPER_TOKEN: "dev-token",
	ADS_CUSTOMER_ID: "1234567890",
	ADS_SERVICE_ACCOUNT_KEY: SERVICE_ACCOUNT_JSON,
};

/** Next's lint rejects `_omit` in a rest-destructure, so drop keys explicitly. */
function without(env: Record<string, string>, key: string): Record<string, string> {
	const copy = { ...env };
	delete copy[key];
	return copy;
}

beforeEach(() => {
	clearAdsTokenCache();
});

describe("loadAdsCredentials", () => {
	it("accepts a full environment and strips dashes from the customer id", () => {
		const parsed = loadAdsCredentials({ ...FULL_ENV, ADS_CUSTOMER_ID: "123-456-7890" });
		expect(parsed.customerId).toBe("1234567890");
	});

	it("names every missing OAuth variable in one message", () => {
		expect(() => loadAdsCredentials({})).toThrow(
			/Google Ads OAuth is not configured: missing clientId, clientSecret, refreshToken/,
		);
	});

	it("works without a developer token, which was sunset on 2026-09-09", () => {
		const parsed = loadAdsCredentials(without(FULL_ENV, "ADS_DEVELOPER_TOKEN"));
		expect(parsed.developerToken).toBeUndefined();
		expect(parsed.customerId).toBe("1234567890");
	});

	it("rejects a customer id that is not 10 digits", () => {
		expect(() => loadAdsCredentials({ ...FULL_ENV, ADS_CUSTOMER_ID: "12345" })).toThrow(/10-digit/);
	});

	it("includes the manager id only when present", () => {
		expect(loadAdsCredentials(FULL_ENV).loginCustomerId).toBeUndefined();
		expect(
			loadAdsCredentials({ ...FULL_ENV, ADS_LOGIN_CUSTOMER_ID: "999-999-9999" }).loginCustomerId,
		).toBe("9999999999");
	});
});

describe("loadAdsServiceAccountKey", () => {
	it("returns null when no key is present anywhere", () => {
		expect(loadAdsServiceAccountKey({})).toBeNull();
	});

	it("falls back to the Search Console key, which is normally the same principal", () => {
		const key = loadAdsServiceAccountKey({ GSC_SERVICE_ACCOUNT_KEY: SERVICE_ACCOUNT_JSON });
		expect(key?.client_email).toBe("geserin@geserin.iam.gserviceaccount.com");
	});

	it("prefers a dedicated Ads key over the shared one", () => {
		const dedicated = JSON.stringify({ client_email: "ads@example.com", private_key: "k" });
		const key = loadAdsServiceAccountKey({
			ADS_SERVICE_ACCOUNT_KEY: dedicated,
			GSC_SERVICE_ACCOUNT_KEY: SERVICE_ACCOUNT_JSON,
		});
		expect(key?.client_email).toBe("ads@example.com");
	});

	it("rejects invalid JSON and an incomplete key", () => {
		expect(() => loadAdsServiceAccountKey({ ADS_SERVICE_ACCOUNT_KEY: "{oops" })).toThrow(
			/invalid JSON/,
		);
		expect(() =>
			loadAdsServiceAccountKey({ ADS_SERVICE_ACCOUNT_KEY: '{"client_email":"a@b.c"}' }),
		).toThrow(/client_email or private_key/);
	});
});

describe("resolveAdsAuth", () => {
	it("prefers the service account, and needs no OAuth variables to do so", () => {
		const auth = resolveAdsAuth(SA_ENV);
		expect(auth.kind).toBe("service-account");
		expect(auth).toMatchObject({ developerToken: "dev-token", customerId: "1234567890" });
	});

	it("falls back to OAuth when only OAuth credentials exist", () => {
		expect(resolveAdsAuth(FULL_ENV).kind).toBe("oauth");
	});

	it("explains both options when neither is configured", () => {
		expect(() =>
			resolveAdsAuth({ ADS_DEVELOPER_TOKEN: "t", ADS_CUSTOMER_ID: "1234567890" }),
		).toThrow(/ADS_SERVICE_ACCOUNT_KEY[\s\S]*OAuth set/);
	});
});

describe("adsIsConfigured", () => {
	it("is false while any credential is absent", () => {
		expect(adsIsConfigured({})).toBe(false);
		expect(adsIsConfigured({ ...FULL_ENV, ADS_REFRESH_TOKEN: "" })).toBe(false);
	});

	it("is true with a full OAuth environment", () => {
		expect(adsIsConfigured(FULL_ENV)).toBe(true);
	});

	it("is true with a service account and no OAuth variables at all", () => {
		expect(adsIsConfigured(SA_ENV)).toBe(true);
	});

	it("is true without a developer token, now that access is decided by the Cloud project", () => {
		expect(adsIsConfigured(without(SA_ENV, "ADS_DEVELOPER_TOKEN"))).toBe(true);
	});
});

describe("normalizeErrorCode", () => {
	it("distinguishes disabled API, bad developer token, and unowned customer", () => {
		expect(normalizeErrorCode(403, "has not been used in project 1 before")).toBe("API_DISABLED");
		expect(normalizeErrorCode(403, "invalid developer token")).toBe("MISSING_CONFIGURATION");
		expect(normalizeErrorCode(403, "User doesn't have permission")).toBe("UNAUTHORIZED_CUSTOMER");
	});

	it("maps the rest", () => {
		expect(normalizeErrorCode(401)).toBe("INVALID_CREDENTIALS");
		expect(normalizeErrorCode(429)).toBe("RATE_LIMITED");
		expect(normalizeErrorCode(502)).toBe("GOOGLE_API_ERROR");
	});

	it("recognizes a Cloud project that may only touch test accounts", () => {
		// v25+ names it; v24 and earlier say ACTION_NOT_PERMITTED for the same state.
		const v25 = '{"errorCode":{"authorizationError":"CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION"}}';
		expect(normalizeErrorCode(403, v25)).toBe("PROJECT_NOT_APPROVED");
		expect(
			normalizeErrorCode(403, '{"errorCode":{"authorizationError":"ACTION_NOT_PERMITTED"}}'),
		).toBe("PROJECT_NOT_APPROVED");
	});

	it("recognizes a retired API version instead of a generic bad request", () => {
		const detail =
			'{"errorCode":{"requestError":"UNSUPPORTED_VERSION"},"message":"Version v22 is deprecated. Requests to this version will be blocked."}';
		expect(normalizeErrorCode(400, detail)).toBe("UNSUPPORTED_VERSION");
	});
});

describe("searchStream", () => {
	it("flattens batches and sends the developer token", async () => {
		const fetchImpl = vi.fn(
			async () =>
				new Response(
					JSON.stringify([
						{ results: [{ campaign: { id: "1" } }] },
						{ results: [{ campaign: { id: "2" } }, { campaign: { id: "3" } }] },
					]),
					{ status: 200 },
				),
		);

		const rows = await searchStream("SELECT campaign.id FROM campaign", {
			auth: oauthAuth,
			accessToken: "cached",
			fetchImpl: fetchImpl as unknown as typeof fetch,
			version: "v22",
		});

		expect(rows).toHaveLength(3);
		const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(
			"https://googleads.googleapis.com/v22/customers/1234567890/googleAds:searchStream",
		);
		expect((init.headers as Record<string, string>)["developer-token"]).toBe("dev-token");
		expect((init.headers as Record<string, string>)["login-customer-id"]).toBeUndefined();
	});

	it("exchanges the refresh token once and caches it", async () => {
		const fetchImpl = vi.fn(async (url: string) => {
			if (String(url).includes("oauth2.googleapis.com")) {
				return new Response(JSON.stringify({ access_token: "fresh", expires_in: 3600 }), {
					status: 200,
				});
			}
			return new Response(JSON.stringify([]), { status: 200 });
		});

		await searchStream("q", { auth: oauthAuth, fetchImpl: fetchImpl as unknown as typeof fetch });
		await searchStream("q", { auth: oauthAuth, fetchImpl: fetchImpl as unknown as typeof fetch });

		const tokenCalls = fetchImpl.mock.calls.filter(([url]) =>
			String(url).includes("oauth2.googleapis.com"),
		);
		expect(tokenCalls).toHaveLength(1);
	});

	it("surfaces a revoked refresh token as an auth failure", async () => {
		const fetchImpl = vi.fn(async () => new Response("invalid_grant", { status: 400 }));

		await expect(
			searchStream("q", { auth: oauthAuth, fetchImpl: fetchImpl as unknown as typeof fetch }),
		).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
	});

	it("surfaces a disabled API distinctly", async () => {
		const fetchImpl = vi.fn(
			async () => new Response("has not been used in project 1", { status: 403 }),
		);

		await expect(
			searchStream("q", {
				auth: oauthAuth,
				accessToken: "cached",
				fetchImpl: fetchImpl as unknown as typeof fetch,
			}),
		).rejects.toMatchObject({ code: "API_DISABLED" });
	});

	it("uses the service-account mode without ever calling the OAuth endpoint", async () => {
		const fetchImpl = vi.fn(async () => new Response(JSON.stringify([]), { status: 200 }));

		const rows = await searchStream("q", {
			auth: resolveAdsAuth({
				...SA_ENV,
				ADS_LOGIN_CUSTOMER_ID: "999-999-9999",
			}),
			accessToken: "cached",
			fetchImpl: fetchImpl as unknown as typeof fetch,
			version: "v24",
		});

		expect(rows).toEqual([]);
		// The mock is declared without parameters, so widen the recorded calls
		// once here instead of typing every parameter just to satisfy the linter.
		const calls = fetchImpl.mock.calls as unknown as [string, RequestInit][];
		expect(calls.some(([url]) => String(url).includes("oauth2.googleapis.com"))).toBe(false);

		const [url, init] = calls[0] as [string, RequestInit];
		expect(url).toBe(
			"https://googleads.googleapis.com/v24/customers/1234567890/googleAds:searchStream",
		);
		const headers = init.headers as Record<string, string>;
		expect(headers["developer-token"]).toBe("dev-token");
		expect(headers["login-customer-id"]).toBe("9999999999");
	});

	it("queries the customer given for this call, not the env default", async () => {
		const fetchImpl = vi.fn(async () => new Response(JSON.stringify([]), { status: 200 }));

		await searchStream("q", {
			auth: resolveAdsAuth(FULL_ENV),
			accessToken: "cached",
			customerId: "6780890500",
			fetchImpl: fetchImpl as unknown as typeof fetch,
		});

		const [url] = fetchImpl.mock.calls[0] as unknown as [string];
		// Two advertiser accounts can live under one manager; the target is a
		// property of the call, not of the process.
		expect(url).toContain("/customers/6780890500/");
		expect(url).not.toContain("/customers/1234567890/");
	});

	it("refuses to guess a customer id when none is supplied", async () => {
		const fetchImpl = vi.fn(async () => new Response(JSON.stringify([]), { status: 200 }));

		await expect(
			searchStream("q", {
				auth: resolveAdsAuth(without(FULL_ENV, "ADS_CUSTOMER_ID")),
				accessToken: "cached",
				fetchImpl: fetchImpl as unknown as typeof fetch,
			}),
		).rejects.toMatchObject({ code: "MISSING_CONFIGURATION" });
		// Failing before the request is the point: the alternative is querying the
		// wrong account and storing its data under the right one's id.
		expect(fetchImpl).not.toHaveBeenCalled();
	});

	it("omits the sunset developer-token header when none is configured", async () => {
		const fetchImpl = vi.fn(async () => new Response(JSON.stringify([]), { status: 200 }));

		await searchStream("q", {
			auth: resolveAdsAuth(without(SA_ENV, "ADS_DEVELOPER_TOKEN")),
			accessToken: "cached",
			fetchImpl: fetchImpl as unknown as typeof fetch,
		});

		const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
		const headers = init.headers as Record<string, string>;
		expect(headers).not.toHaveProperty("developer-token");
		expect(headers.Authorization).toBe("Bearer cached");
	});
});
