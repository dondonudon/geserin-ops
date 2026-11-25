import { afterEach, describe, expect, it, vi } from "vitest";
import {
	Ga4Error,
	loadGa4PropertyId,
	normalizeErrorCode,
	type RunReportOptions,
	runGa4Report,
	runGa4ReportAllPages,
} from "@/lib/ga4/client";

/** A fetch double that returns one JSON body. */
function jsonFetch(body: unknown, status = 200): typeof fetch {
	return vi.fn(
		async () =>
			new Response(JSON.stringify(body), {
				status,
				headers: { "content-type": "application/json" },
			}),
	) as unknown as typeof fetch;
}

function textFetch(text: string, status: number): typeof fetch {
	return vi.fn(async () => new Response(text, { status })) as unknown as typeof fetch;
}

/** Auth is bypassed with a literal token + property id — no GoogleAuth in tests. */
const opts = (fetchImpl: typeof fetch): RunReportOptions => ({
	fetchImpl,
	accessToken: "test-token",
	propertyId: "565818964",
});

afterEach(() => {
	vi.unstubAllEnvs();
});

describe("normalizeErrorCode", () => {
	it("maps the statuses that mean something specific", () => {
		expect(normalizeErrorCode(401)).toBe("INVALID_CREDENTIALS");
		expect(normalizeErrorCode(429)).toBe("RATE_LIMITED");
		expect(normalizeErrorCode(500)).toBe("GOOGLE_API_ERROR");
		expect(normalizeErrorCode(503)).toBe("GOOGLE_API_ERROR");
	});

	it("distinguishes a disabled API from a missing property grant", () => {
		expect(normalizeErrorCode(403, "accessNotConfigured")).toBe("API_DISABLED");
		expect(
			normalizeErrorCode(403, "Google Analytics Data API has not been used in project 123 before"),
		).toBe("API_DISABLED");
		expect(normalizeErrorCode(403, "User does not have sufficient permissions")).toBe(
			"UNAUTHORIZED_PROPERTY",
		);
	});

	it("falls back to UNKNOWN for anything else", () => {
		expect(normalizeErrorCode(404)).toBe("UNKNOWN");
	});
});

describe("loadGa4PropertyId", () => {
	it("accepts a numeric property id", () => {
		vi.stubEnv("GA4_PROPERTY_ID", "565818964");
		expect(loadGa4PropertyId()).toBe("565818964");
	});

	it("rejects the G- measurement id with an explanatory message", () => {
		vi.stubEnv("GA4_PROPERTY_ID", "G-JT29Z3TS46");
		expect(() => loadGa4PropertyId()).toThrow(/measurement id/i);
	});

	it("fails loudly when unset", () => {
		vi.stubEnv("GA4_PROPERTY_ID", "");
		expect(() => loadGa4PropertyId()).toThrow(Ga4Error);
	});
});

describe("runGa4Report", () => {
	it("posts the expected report shape", async () => {
		const fetchImpl = jsonFetch({ rows: [] });
		await runGa4Report(
			{
				startDate: "2026-11-01",
				endDate: "2026-11-20",
				dimensions: ["date", "sessionDefaultChannelGroup"],
			},
			opts(fetchImpl),
		);

		const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
			string,
			RequestInit,
		];
		expect(url).toBe("https://analyticsdata.googleapis.com/v1beta/properties/565818964:runReport");
		const body = JSON.parse(String(init.body)) as {
			dateRanges: Array<{ startDate: string; endDate: string }>;
			dimensions: Array<{ name: string }>;
			metrics: Array<{ name: string }>;
		};
		expect(body.dateRanges).toEqual([{ startDate: "2026-11-01", endDate: "2026-11-20" }]);
		expect(body.dimensions.map((d) => d.name)).toEqual(["date", "sessionDefaultChannelGroup"]);
		expect(body.metrics.map((m) => m.name)).toContain("engagementRate");
		expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-token");
	});

	it("normalizes a 403 caused by a disabled API", async () => {
		await expect(
			runGa4Report(
				{ startDate: "2026-11-01", endDate: "2026-11-02", dimensions: ["date"] },
				opts(textFetch("accessNotConfigured", 403)),
			),
		).rejects.toMatchObject({ code: "API_DISABLED", status: 403 });
	});

	it("normalizes a 429 as rate limiting", async () => {
		await expect(
			runGa4Report(
				{ startDate: "2026-11-01", endDate: "2026-11-02", dimensions: ["date"] },
				opts(textFetch("quota exceeded", 429)),
			),
		).rejects.toMatchObject({ code: "RATE_LIMITED" });
	});
});

describe("runGa4ReportAllPages", () => {
	it("stops after the first short page", async () => {
		const fetchPage = vi.fn(async (offset: number) => ({
			rows:
				offset === 0
					? [
							{ dimensionValues: [{ value: "20261101" }] },
							{ dimensionValues: [{ value: "20261102" }] },
						]
					: [{ dimensionValues: [{ value: "20261103" }] }],
		}));

		const rows = await runGa4ReportAllPages(
			{ startDate: "2026-11-01", endDate: "2026-11-03", dimensions: ["date"], limit: 2 },
			{ fetchPage },
		);

		expect(fetchPage).toHaveBeenCalledTimes(2);
		expect(rows).toHaveLength(3);
	});

	it("does not loop forever when Google keeps returning full pages", async () => {
		const fetchPage = vi.fn(async () => ({
			rows: [
				{ dimensionValues: [{ value: "20261101" }] },
				{ dimensionValues: [{ value: "20261102" }] },
			],
		}));

		await runGa4ReportAllPages(
			{ startDate: "2026-11-01", endDate: "2026-11-03", dimensions: ["date"], limit: 2 },
			{ fetchPage, maxPages: 3 },
		);

		expect(fetchPage).toHaveBeenCalledTimes(3);
	});
});
