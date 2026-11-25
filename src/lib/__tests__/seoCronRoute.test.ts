import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/seo-sync/route";
import { runScheduledGa4Sync } from "@/lib/ga4/scheduled";
import { runScheduledAdsSync } from "@/lib/google-ads/scheduled";
import { runScheduledSync } from "@/lib/search-console/scheduled";

// The route's job is auth + delegation; the per-source orchestration is tested
// separately. All three are mocked so the route never touches Google or the DB.
vi.mock("@/lib/search-console/scheduled", () => ({ runScheduledSync: vi.fn() }));
vi.mock("@/lib/ga4/scheduled", () => ({ runScheduledGa4Sync: vi.fn() }));
vi.mock("@/lib/google-ads/scheduled", () => ({ runScheduledAdsSync: vi.fn() }));

const SECRET = "test-cron-secret";

function request(authHeader?: string): Request {
	const headers = new Headers();
	if (authHeader) headers.set("authorization", authHeader);
	return new Request("http://localhost/api/cron/seo-sync", { headers });
}

// The handler only reads request.headers; a plain Request satisfies NextRequest here.
const asNextRequest = (r: Request) => r as unknown as Parameters<typeof GET>[0];

const seoOk = {
	window: { startDate: "2026-11-18", endDate: "2026-11-24" },
	results: [{ propertyId: "p1", status: "success" as const, queryRowsSynced: 3 }],
	ok: true,
};
const ga4Ok = {
	window: { startDate: "2026-11-18", endDate: "2026-11-24" },
	results: [{ propertyId: "565818964", status: "success" as const, channelRowsSynced: 4 }],
	ok: true,
};
const adsOk = {
	window: { startDate: "2026-11-19", endDate: "2026-11-25" },
	results: [{ customerId: "4954180135", status: "success" as const, campaignRowsSynced: 1 }],
	ok: true,
};

describe("GET /api/cron/seo-sync", () => {
	beforeEach(() => {
		process.env.CRON_SECRET = SECRET;
		vi.mocked(runScheduledSync).mockReset();
		vi.mocked(runScheduledGa4Sync).mockReset();
		vi.mocked(runScheduledAdsSync).mockReset();
		vi.mocked(runScheduledSync).mockResolvedValue(seoOk);
		vi.mocked(runScheduledGa4Sync).mockResolvedValue(ga4Ok);
		vi.mocked(runScheduledAdsSync).mockResolvedValue(adsOk);
	});
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("401s when the Authorization header is missing", async () => {
		const res = await GET(asNextRequest(request()));
		expect(res.status).toBe(401);
		expect(runScheduledSync).not.toHaveBeenCalled();
		expect(runScheduledGa4Sync).not.toHaveBeenCalled();
	});

	it("401s on an incorrect secret", async () => {
		const res = await GET(asNextRequest(request("Bearer wrong")));
		expect(res.status).toBe(401);
		expect(runScheduledSync).not.toHaveBeenCalled();
	});

	it("401s when CRON_SECRET is not configured (even with a bearer)", async () => {
		process.env.CRON_SECRET = "";
		const res = await GET(asNextRequest(request("Bearer whatever")));
		expect(res.status).toBe(401);
		expect(runScheduledSync).not.toHaveBeenCalled();
	});

	it("chains all three sources and returns 200 when each is healthy", async () => {
		const res = await GET(asNextRequest(request(`Bearer ${SECRET}`)));

		expect(res.status).toBe(200);
		expect(runScheduledSync).toHaveBeenCalledTimes(1);
		expect(runScheduledGa4Sync).toHaveBeenCalledTimes(1);
		expect(runScheduledAdsSync).toHaveBeenCalledTimes(1);

		const body = (await res.json()) as { ok: boolean; results: { source: string }[] };
		expect(body.ok).toBe(true);
		expect(body.results.map((r) => r.source)).toEqual(["seo", "ga4", "ads"]);
	});

	it("keeps the per-source detail so a failure is diagnosable", async () => {
		vi.mocked(runScheduledAdsSync).mockResolvedValue({
			window: { startDate: "2026-11-19", endDate: "2026-11-25" },
			results: [{ customerId: "4954180135", status: "skipped", reason: "not_configured" }],
			ok: true,
		});

		const res = await GET(asNextRequest(request(`Bearer ${SECRET}`)));
		const body = (await res.json()) as { results: { source: string; detail?: unknown }[] };

		expect(body.results[2]?.detail).toMatchObject({ results: [{ status: "skipped" }] });
	});

	it("returns 500 when any source hard-failed, without skipping the others", async () => {
		vi.mocked(runScheduledGa4Sync).mockResolvedValue({
			window: { startDate: "2026-11-18", endDate: "2026-11-24" },
			results: [{ propertyId: "p1", status: "failed", errorCode: "INVALID_CREDENTIALS" }],
			ok: false,
		});

		const res = await GET(asNextRequest(request(`Bearer ${SECRET}`)));

		expect(res.status).toBe(500);
		// Ads still ran: one source failing must not cancel the rest.
		expect(runScheduledAdsSync).toHaveBeenCalledTimes(1);
	});

	it("returns a generic 500 (no leak) when orchestration throws", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		vi.mocked(runScheduledSync).mockRejectedValue(new Error("connection string leak?"));

		const res = await GET(asNextRequest(request(`Bearer ${SECRET}`)));

		expect(res.status).toBe(500);
		const body = await res.json();
		expect(JSON.stringify(body)).not.toContain("connection string");
		expect(log).toHaveBeenCalled();
	});
});
