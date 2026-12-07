import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClickRefRow } from "@/lib/clickRefs";
import { sendLeadConversionEvent } from "@/lib/leadConversionEvent";

function click(overrides: Partial<ClickRefRow> = {}): ClickRefRow {
	return {
		token: "G-8FQ2XK",
		gclid: null,
		gbraid: null,
		wbraid: null,
		gad_campaign_id: null,
		gad_source: null,
		utm_source: null,
		utm_medium: null,
		utm_campaign: null,
		utm_content: null,
		utm_term: null,
		landing_page: null,
		session_id: null,
		client_id: "1234567890.1699999999",
		source_section: null,
		phone: null,
		consumed_by: null,
		consumed_at: null,
		created_at: "2026-12-07T02:00:00.000Z",
		updated_at: "2026-12-07T02:00:00.000Z",
		...overrides,
	};
}

describe("sendLeadConversionEvent", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	});

	it("posts the claimed click's GA identity through the site relay", async () => {
		vi.stubEnv("GESERIN_SITE_URL", "https://geserin.example");
		const fetchMock = vi.fn().mockResolvedValue({ ok: true });
		vi.stubGlobal("fetch", fetchMock);

		await sendLeadConversionEvent(
			click({ client_id: "123.456", session_id: "789", source_section: "cost_estimator_cta" }),
			{ value: 500 },
		);

		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe("https://geserin.example/api/analytics/lead");
		expect(JSON.parse(String(init.body))).toEqual({
			clientId: "123.456",
			sessionId: "789",
			eventLabel: "cost_estimator_cta",
			value: 500,
		});
	});

	it("skips when the click has no GA client id", async () => {
		vi.stubEnv("GESERIN_SITE_URL", "https://geserin.example");
		const fetchMock = vi.fn().mockResolvedValue({ ok: true });
		vi.stubGlobal("fetch", fetchMock);

		await sendLeadConversionEvent(click({ client_id: null }));

		expect(fetchMock).not.toHaveBeenCalled();
	});
});
