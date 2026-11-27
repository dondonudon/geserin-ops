import { describe, expect, it, vi } from "vitest";
import {
	ADVISOR_MODEL_DEFAULT,
	ADVISOR_SIGNAL_TYPES,
	type AdvisorInput,
	advisorResponseSchema,
	buildAdvisorPrompt,
	generateAdvisorInsights,
	parseAdvisorResponse,
	resolveAdvisorConfig,
} from "@/lib/ai/advisor";

const CONFIG = { apiKey: "test-key", model: "gemini-3-flash-preview" };

const INPUT: AdvisorInput = {
	period: { startDate: "2026-10-30", endDate: "2026-11-26", days: 28 },
	context: { ads_spend_idr: 73_932, leads_total: 42 },
	signals: [
		{ type: "spend_without_return", priority: "high", metrics: { spendIdr: 73_932 } },
		{ type: "unattributed_leads", priority: "medium", metrics: { totalLeads: 42 } },
	],
};

const GOOD_ANSWER = {
	headline: "Fix measurement before buying more clicks",
	items: [
		{
			signal_type: "spend_without_return",
			priority: "high",
			why: "Spend is accruing with nothing recorded against it.",
			action: "Confirm the Ads conversion action fires before raising budget.",
		},
	],
};

function respondWith(payload: unknown, status = 200): typeof fetch {
	return vi.fn(
		async () =>
			new Response(JSON.stringify(payload), {
				status,
				headers: { "content-type": "application/json" },
			}),
	) as unknown as typeof fetch;
}

function geminiBody(answer: unknown): unknown {
	return {
		candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }],
		usageMetadata: { totalTokenCount: 1090 },
	};
}

describe("resolveAdvisorConfig", () => {
	it("is null without a key, so the feature stays dormant", () => {
		expect(resolveAdvisorConfig({})).toBeNull();
		expect(resolveAdvisorConfig({ GEMINI_API_KEY: "   " })).toBeNull();
	});

	it("defaults the model but allows an override", () => {
		expect(resolveAdvisorConfig({ GEMINI_API_KEY: "k" })?.model).toBe(ADVISOR_MODEL_DEFAULT);
		expect(resolveAdvisorConfig({ GEMINI_API_KEY: "k", GEMINI_MODEL: "x-flash" })?.model).toBe(
			"x-flash",
		);
	});
});

describe("buildAdvisorPrompt", () => {
	it("lists every signal with its numbers", () => {
		const prompt = buildAdvisorPrompt(INPUT);

		expect(prompt).toContain("signal_type=spend_without_return");
		expect(prompt).toContain('"spendIdr":73932');
		expect(prompt).toContain("signal_type=unattributed_leads");
		expect(prompt).toContain("2026-10-30 to 2026-11-26 (28 days)");
	});

	it("explains what each finding means, so the action cannot misread it", () => {
		const prompt = buildAdvisorPrompt(INPUT);

		// Live, without this the model answered "re-authenticate GSC" to a finding
		// that only says the property is younger than the period.
		expect(prompt).toContain("history problem, not a credentials");
		expect(prompt).toContain("none arrived through the website intake");
	});

	it("forbids reading pre-campaign business figures as campaign results", () => {
		const prompt = buildAdvisorPrompt(INPUT);

		// The 42 leads in the period all predate the campaign that started on the
		// 26th; putting them beside ad spend is how the owner reads a paid result
		// that never happened.
		expect(prompt).toContain("ads_first_day");
		expect(prompt).toContain("never divide them by");
	});

	it("forbids inventing findings", () => {
		const prompt = buildAdvisorPrompt(INPUT);

		expect(prompt).toContain("Do not add findings, numbers, or causes");
		expect(prompt).toContain("Repeat signal_type exactly as given");
	});

	it("is deterministic, so a changed answer means changed inputs", () => {
		expect(buildAdvisorPrompt(INPUT)).toBe(buildAdvisorPrompt(INPUT));
	});
});

describe("advisorResponseSchema", () => {
	it("pins signal_type to our own finding types", () => {
		const schema = advisorResponseSchema() as {
			properties: { items: { items: { properties: { signal_type: { enum: string[] } } } } };
		};

		expect(schema.properties.items.items.properties.signal_type.enum).toEqual([
			...ADVISOR_SIGNAL_TYPES,
		]);
	});
});

describe("parseAdvisorResponse", () => {
	it("accepts a well-formed answer", () => {
		const parsed = parseAdvisorResponse(JSON.stringify(GOOD_ANSWER));

		expect(parsed.ok).toBe(true);
		if (parsed.ok) {
			expect(parsed.headline).toBe(GOOD_ANSWER.headline);
			expect(parsed.items[0]).toMatchObject({
				signalType: "spend_without_return",
				priority: "high",
			});
		}
	});

	it("rejects unparseable output", () => {
		expect(parseAdvisorResponse("I think you should raise the budget.")).toEqual({
			ok: false,
			reason: "invalid_json",
		});
	});

	it("rejects a finding the dashboard did not produce", () => {
		// The whole point of the enum: a hallucinated category must not be storable.
		const invented = {
			headline: "Website is broken",
			items: [
				{
					signal_type: "website_friction",
					priority: "high",
					why: "Users bounce.",
					action: "Fix it.",
				},
			],
		};

		expect(parseAdvisorResponse(JSON.stringify(invented))).toEqual({
			ok: false,
			reason: "invalid_shape",
		});
	});

	it("rejects a known type that was not among the supplied findings", () => {
		// Live, the model added a spend_without_return item for a period where that
		// finding had not fired. Restricting the budget per supplied finding is what
		// makes "one item per finding" enforceable rather than advisory.
		const answer = {
			headline: "H",
			items: [
				{
					signal_type: "spend_without_return",
					priority: "high",
					why: "Spend with nothing back.",
					action: "Check tracking.",
				},
			],
		};

		expect(parseAdvisorResponse(JSON.stringify(answer), ["missing_data"]).ok).toBe(false);
	});

	it("allows one item per supplied finding of that type, and no more", () => {
		const answer = {
			headline: "H",
			items: [
				{ signal_type: "missing_data", priority: "high", why: "A.", action: "Do A." },
				{ signal_type: "missing_data", priority: "high", why: "B.", action: "Do B." },
			],
		};

		// Two supplied findings of that type justify two items.
		expect(parseAdvisorResponse(JSON.stringify(answer), ["missing_data", "missing_data"]).ok).toBe(
			true,
		);
		// One does not.
		expect(parseAdvisorResponse(JSON.stringify(answer), ["missing_data"]).ok).toBe(false);
	});

	it("refuses to call the provider when there are no findings", async () => {
		const fetchImpl = vi.fn();
		const result = await generateAdvisorInsights(
			{ ...INPUT, signals: [] },
			{ config: CONFIG, fetchImpl: fetchImpl as unknown as typeof fetch },
		);

		expect(result).toMatchObject({ status: "failed", errorCode: "NO_FINDINGS" });
		expect(fetchImpl).not.toHaveBeenCalled();
	});

	it("rejects an item missing its rationale or action", () => {
		const partial = {
			headline: "H",
			items: [{ signal_type: "missing_data", priority: "high", why: "", action: "Do it." }],
		};

		expect(parseAdvisorResponse(JSON.stringify(partial)).ok).toBe(false);
	});

	it("rejects an empty item list rather than showing a headline alone", () => {
		expect(parseAdvisorResponse(JSON.stringify({ headline: "H", items: [] })).ok).toBe(false);
	});
});

describe("generateAdvisorInsights", () => {
	it("does not call the provider when unconfigured", async () => {
		const fetchImpl = vi.fn();
		const result = await generateAdvisorInsights(INPUT, {
			config: null,
			fetchImpl: fetchImpl as unknown as typeof fetch,
		});

		expect(result.status).toBe("unconfigured");
		expect(fetchImpl).not.toHaveBeenCalled();
	});

	it("calls the configured model with structured output and returns the answer", async () => {
		const fetchImpl = respondWith(geminiBody(GOOD_ANSWER));
		const result = await generateAdvisorInsights(INPUT, {
			config: CONFIG,
			fetchImpl,
			now: () => 1_000,
		});

		const [url, init] = (fetchImpl as unknown as { mock: { calls: [string, RequestInit][] } }).mock
			.calls[0];
		expect(String(url)).toContain(`/models/${CONFIG.model}:generateContent`);
		expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(CONFIG.apiKey);
		const sent = JSON.parse(String(init.body));
		expect(sent.generationConfig.responseMimeType).toBe("application/json");

		expect(result.status).toBe("completed");
		if (result.status === "completed") {
			expect(result.headline).toBe(GOOD_ANSWER.headline);
			expect(result.totalTokens).toBe(1090);
			expect(result.model).toBe(CONFIG.model);
		}
	});

	it("records a rate limit as a code, not as a message", async () => {
		const result = await generateAdvisorInsights(INPUT, {
			config: CONFIG,
			fetchImpl: respondWith({ error: { message: "quota" } }, 429),
		});

		expect(result).toMatchObject({ status: "failed", errorCode: "HTTP_429" });
	});

	it("distinguishes auth failure from an outage", async () => {
		const unauthorized = await generateAdvisorInsights(INPUT, {
			config: CONFIG,
			fetchImpl: respondWith({}, 401),
		});
		const outage = await generateAdvisorInsights(INPUT, {
			config: CONFIG,
			fetchImpl: respondWith({}, 503),
		});

		expect(unauthorized).toMatchObject({ errorCode: "HTTP_401" });
		expect(outage).toMatchObject({ errorCode: "HTTP_5XX" });
	});

	it("treats a malformed answer as a failed run", async () => {
		const result = await generateAdvisorInsights(INPUT, {
			config: CONFIG,
			fetchImpl: respondWith({ candidates: [{ content: { parts: [{ text: "not json" }] } }] }),
		});

		expect(result).toMatchObject({ status: "failed", errorCode: "INVALID_RESPONSE" });
	});

	it("names truncation instead of blaming the schema", async () => {
		const result = await generateAdvisorInsights(INPUT, {
			config: CONFIG,
			// A cut-off answer is invalid JSON; reporting INVALID_RESPONSE here would
			// send the next reader hunting for a shape mismatch that does not exist.
			fetchImpl: respondWith({
				candidates: [
					{
						finishReason: "MAX_TOKENS",
						content: { parts: [{ text: '{"headline":"H","items":[' }] },
					},
				],
			}),
		});

		expect(result).toMatchObject({ status: "failed", errorCode: "TRUNCATED" });
	});

	it("reports a timeout when the provider aborts", async () => {
		const abort = Object.assign(new Error("aborted"), { name: "AbortError" });
		const result = await generateAdvisorInsights(INPUT, {
			config: CONFIG,
			fetchImpl: vi.fn(async () => {
				throw abort;
			}) as unknown as typeof fetch,
		});

		expect(result).toMatchObject({ status: "failed", errorCode: "TIMEOUT" });
	});

	it("reports a transport failure separately from a timeout", async () => {
		const result = await generateAdvisorInsights(INPUT, {
			config: CONFIG,
			fetchImpl: vi.fn(async () => {
				throw new TypeError("fetch failed");
			}) as unknown as typeof fetch,
		});

		expect(result).toMatchObject({ status: "failed", errorCode: "NETWORK" });
	});
});
