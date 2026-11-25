import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	adsIsConfigured,
	clearAdsTokenCache,
	loadAdsCredentials,
	normalizeErrorCode,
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

const FULL_ENV = {
	ADS_DEVELOPER_TOKEN: "dev-token",
	ADS_CLIENT_ID: "client-id",
	ADS_CLIENT_SECRET: "client-secret",
	ADS_REFRESH_TOKEN: "refresh-token",
	ADS_CUSTOMER_ID: "1234567890",
};

beforeEach(() => {
	clearAdsTokenCache();
});

describe("loadAdsCredentials", () => {
	it("accepts a full environment and strips dashes from the customer id", () => {
		const parsed = loadAdsCredentials({ ...FULL_ENV, ADS_CUSTOMER_ID: "123-456-7890" });
		expect(parsed.customerId).toBe("1234567890");
	});

	it("names every missing variable in one message", () => {
		expect(() => loadAdsCredentials({})).toThrow(
			/developerToken.*clientId.*clientSecret.*refreshToken.*customerId/,
		);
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

describe("adsIsConfigured", () => {
	it("is false while any credential is absent", () => {
		expect(adsIsConfigured({})).toBe(false);
		expect(adsIsConfigured({ ...FULL_ENV, ADS_REFRESH_TOKEN: "" })).toBe(false);
	});

	it("is true with a full environment", () => {
		expect(adsIsConfigured(FULL_ENV)).toBe(true);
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
			credentials,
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

		await searchStream("q", { credentials, fetchImpl: fetchImpl as unknown as typeof fetch });
		await searchStream("q", { credentials, fetchImpl: fetchImpl as unknown as typeof fetch });

		const tokenCalls = fetchImpl.mock.calls.filter(([url]) =>
			String(url).includes("oauth2.googleapis.com"),
		);
		expect(tokenCalls).toHaveLength(1);
	});

	it("surfaces a revoked refresh token as an auth failure", async () => {
		const fetchImpl = vi.fn(async () => new Response("invalid_grant", { status: 400 }));

		await expect(
			searchStream("q", { credentials, fetchImpl: fetchImpl as unknown as typeof fetch }),
		).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
	});

	it("surfaces a disabled API distinctly", async () => {
		const fetchImpl = vi.fn(
			async () => new Response("has not been used in project 1", { status: 403 }),
		);

		await expect(
			searchStream("q", {
				credentials,
				accessToken: "cached",
				fetchImpl: fetchImpl as unknown as typeof fetch,
			}),
		).rejects.toMatchObject({ code: "API_DISABLED" });
	});
});
