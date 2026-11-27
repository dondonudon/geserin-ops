/**
 * Growth advisor — Gemini, constrained to prioritise and phrase.
 *
 * The design constraint comes from testing the model against real numbers: asked
 * to "analyse this growth data", it produced confident fiction in one call —
 * claiming a website friction problem from zero attributed leads, and conflating
 * total revenue with ad performance. Those claims were not in the data.
 *
 * So the model is not asked to analyse anything. The dashboard computes the
 * signals; the model receives them with their numbers and returns an ordering, a
 * one-line rationale, and one action each. The response schema pins
 * `signal_type` to an enum of our own signal types, so a fourth, invented finding
 * cannot be represented, let alone rendered. Every number the UI shows still
 * comes from our tables.
 *
 * No I/O beyond one `fetch`, and it is injectable, so every failure path —
 * timeout, 429, malformed JSON, invented signal — is unit-tested.
 */

/** The signal types the advisor may talk about. Deliberately the same list the
 *  dashboard can produce; a finding outside it cannot be expressed. */
export const ADVISOR_SIGNAL_TYPES = [
	"missing_data",
	"spend_without_return",
	"unattributed_leads",
] as const;

export type AdvisorSignalType = (typeof ADVISOR_SIGNAL_TYPES)[number];

export type AdvisorPriority = "high" | "medium" | "low";

/**
 * Default model. `gemini-2.5-flash` now 404s for new keys and the GA aliases
 * (`gemini-flash-latest`, `gemini-3.8-flash`) timed out past 55 s when this was
 * written, so the preview id is the only one that answered reliably (~3–6 s).
 * Overridable with `GEMINI_MODEL` for when that changes — which it will.
 */
export const ADVISOR_MODEL_DEFAULT = "gemini-3-flash-preview";

/** Leaves headroom under a 60 s route budget; a hung call must not hold the page. */
export const ADVISOR_TIMEOUT_MS = 40_000;

const MAX_ITEMS = 5;
const MAX_TEXT = 600;

export type AdvisorConfig = { apiKey: string; model: string };

/**
 * Config is optional by design: an unconfigured deployment stays dormant, not
 * broken. Takes a plain record so `process.env` can be passed directly — a
 * narrow all-optional type trips TypeScript's weak-type check.
 */
export function resolveAdvisorConfig(
	env: Record<string, string | undefined>,
): AdvisorConfig | null {
	const apiKey = env.GEMINI_API_KEY?.trim();
	if (!apiKey) return null;
	const model = env.GEMINI_MODEL?.trim() || ADVISOR_MODEL_DEFAULT;
	return { apiKey, model };
}

export type AdvisorSignal = {
	type: AdvisorSignalType;
	priority: AdvisorPriority;
	/** The numbers behind the finding, exactly as the dashboard computed them. */
	metrics: Record<string, string | number | null>;
};

export type AdvisorInput = {
	period: { startDate: string; endDate: string; days: number };
	/** Plain context figures so the model can size a finding without inventing one. */
	context: Record<string, string | number>;
	signals: AdvisorSignal[];
};

/**
 * Build the prompt. Deterministic (signals in the order given, no timestamps) so
 * a regression test can assert its content, and so the same period produces the
 * same request — which makes "the advice changed" mean something.
 */
export function buildAdvisorPrompt(input: AdvisorInput): string {
	const signalLines = input.signals
		.map(
			(signal, index) =>
				`${index + 1}. signal_type=${signal.type}; priority=${signal.priority}; metrics=${JSON.stringify(signal.metrics)}`,
		)
		.join("\n");

	const contextLines = Object.entries(input.context)
		.map(([key, value]) => `- ${key}: ${value}`)
		.join("\n");

	return [
		"You prioritise findings for a moving company's growth dashboard.",
		"",
		"The findings below were computed by the dashboard, not by you. Your job is",
		"to order them by likely impact and write, for each, one sentence of why it",
		"matters and one concrete action the owner can take this week.",
		"",
		"Hard rules:",
		"- Use only the findings listed. Do not add findings, numbers, or causes.",
		"- Repeat signal_type exactly as given.",
		"- Never state a cause that the finding does not already imply.",
		"- Business figures (leads, jobs, revenue) cover the whole period and may",
		"  predate the campaign: ads_first_day is when paid traffic started. Never",
		"  present those figures as results of the campaign, and never divide them by",
		"  ad spend.",
		"- One item per finding. why: one sentence, at most 25 words.",
		"  action: one sentence, at most 25 words. Brevity is part of the job: this",
		"  is read on a phone by a business owner.",
		"- Keep the owner's constraints in mind: this is a small moving business in",
		"  Semarang competing with an established competitor.",
		"",
		`Period: ${input.period.startDate} to ${input.period.endDate} (${input.period.days} days)`,
		"",
		// The model cannot infer what a finding means from a name, and left to guess
		// it read a young property as a broken credential ("re-authenticate GSC").
		// So the meaning is stated, once per type, and the action has to live with it.
		"Finding types and what they mean:",
		"- missing_data: the source's FIRST recorded day is inside the period, so the",
		"  period is only partly covered. This is a history problem, not a credentials",
		"  or configuration problem — there is simply nothing before that date yet.",
		"- spend_without_return: spend accrued with no recorded conversion. Either no",
		"  conversion is being tracked, or the campaign is buying nothing. Say which of",
		"  the two the owner should check first, using the numbers given.",
		"- unattributed_leads: leads exist but none arrived through the website intake,",
		"  so no channel can be credited for any of them.",
		"",
		"Findings:",
		signalLines || "(none)",
		"",
		"Context numbers:",
		contextLines || "(none)",
	].join("\n");
}

/** JSON schema handed to Gemini, so the shape is the provider's problem too. */
export function advisorResponseSchema(
	allowed: readonly AdvisorSignalType[] = ADVISOR_SIGNAL_TYPES,
) {
	return {
		type: "object",
		properties: {
			headline: { type: "string" },
			items: {
				type: "array",
				items: {
					type: "object",
					properties: {
						signal_type: { type: "string", enum: [...allowed] },
						priority: { type: "string", enum: ["high", "medium", "low"] },
						why: { type: "string" },
						action: { type: "string" },
					},
					required: ["signal_type", "priority", "why", "action"],
				},
			},
		},
		required: ["headline", "items"],
	};
}

export type AdvisorItem = {
	signalType: AdvisorSignalType;
	priority: AdvisorPriority;
	why: string;
	action: string;
};

export type AdvisorParseResult =
	| { ok: true; headline: string; items: AdvisorItem[] }
	| { ok: false; reason: "invalid_json" | "invalid_shape" };

const isPriority = (value: unknown): value is AdvisorPriority =>
	value === "high" || value === "medium" || value === "low";

const isSignalType = (value: unknown): value is AdvisorSignalType =>
	typeof value === "string" && (ADVISOR_SIGNAL_TYPES as readonly string[]).includes(value);

const clip = (value: unknown): string =>
	typeof value === "string" ? value.trim().slice(0, MAX_TEXT) : "";

/**
 * Validate the model's answer. Structural failures are rejections, not
 * best-effort repairs: a partially understood insight is worse than a visible
 * "the last run failed", because it reads as advice.
 */
export function parseAdvisorResponse(
	raw: string,
	allowed: readonly AdvisorSignalType[] = ADVISOR_SIGNAL_TYPES,
): AdvisorParseResult {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return { ok: false, reason: "invalid_json" };
	}

	if (typeof parsed !== "object" || parsed === null) return { ok: false, reason: "invalid_shape" };
	const body = parsed as Record<string, unknown>;
	const headline = clip(body.headline);
	if (!headline) return { ok: false, reason: "invalid_shape" };
	if (!Array.isArray(body.items)) return { ok: false, reason: "invalid_shape" };

	// A type may appear once per supplied finding of that type: three sources with
	// missing data justify three items; a fourth would be an invented finding.
	const remaining = new Map<AdvisorSignalType, number>();
	for (const type of allowed) remaining.set(type, (remaining.get(type) ?? 0) + 1);

	const items: AdvisorItem[] = [];
	for (const entry of body.items.slice(0, MAX_ITEMS)) {
		if (typeof entry !== "object" || entry === null) return { ok: false, reason: "invalid_shape" };
		const item = entry as Record<string, unknown>;
		// An unknown signal_type means the model invented a finding. Rejecting the
		// whole answer is the point: silently dropping it would hide the drift.
		if (!isSignalType(item.signal_type)) return { ok: false, reason: "invalid_shape" };
		const budget = remaining.get(item.signal_type) ?? 0;
		if (budget <= 0) return { ok: false, reason: "invalid_shape" };
		remaining.set(item.signal_type, budget - 1);
		if (!isPriority(item.priority)) return { ok: false, reason: "invalid_shape" };
		const why = clip(item.why);
		const action = clip(item.action);
		if (!why || !action) return { ok: false, reason: "invalid_shape" };
		items.push({ signalType: item.signal_type, priority: item.priority, why, action });
	}

	if (items.length === 0) return { ok: false, reason: "invalid_shape" };
	return { ok: true, headline, items };
}

export type AdvisorErrorCode =
	| "HTTP_401"
	| "HTTP_403"
	| "HTTP_429"
	| "HTTP_5XX"
	| "HTTP_ERROR"
	| "TIMEOUT"
	| "NETWORK"
	| "TRUNCATED"
	| "NO_FINDINGS"
	| "INVALID_RESPONSE";

export type AdvisorResult =
	| {
			status: "completed";
			headline: string;
			items: AdvisorItem[];
			model: string;
			latencyMs: number;
			totalTokens: number | null;
	  }
	| { status: "failed"; errorCode: AdvisorErrorCode; model: string; latencyMs: number }
	| { status: "unconfigured"; model: string };

export type AdvisorDeps = {
	fetchImpl?: typeof fetch;
	now?: () => number;
	timeoutMs?: number;
	config?: AdvisorConfig | null;
};

function errorCodeFor(status: number): AdvisorErrorCode {
	if (status === 401) return "HTTP_401";
	if (status === 403) return "HTTP_403";
	if (status === 429) return "HTTP_429";
	if (status >= 500) return "HTTP_5XX";
	return "HTTP_ERROR";
}

/**
 * One generation. Never throws: every outcome is a value, because the caller
 * stores a row either way and a thrown error would lose the record of the failure.
 *
 * The provider's message is deliberately not returned — only a code. Error bodies
 * can echo the request, and this row is rendered in the UI.
 */
export async function generateAdvisorInsights(
	input: AdvisorInput,
	deps: AdvisorDeps = {},
): Promise<AdvisorResult> {
	const config = deps.config === undefined ? resolveAdvisorConfig(process.env) : deps.config;
	if (!config) return { status: "unconfigured", model: "none" };

	const fetchImpl = deps.fetchImpl ?? fetch;
	const now = deps.now ?? Date.now;
	const timeoutMs = deps.timeoutMs ?? ADVISOR_TIMEOUT_MS;
	const started = now();

	// No findings ⇒ nothing to prioritise. Never spend a call to be told so.
	if (input.signals.length === 0) {
		return { status: "failed", errorCode: "NO_FINDINGS", model: config.model, latencyMs: 0 };
	}

	const allowedTypes = Array.from(new Set(input.signals.map((signal) => signal.type)));

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);

	try {
		const response = await fetchImpl(
			`https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent`,
			{
				method: "POST",
				headers: { "x-goog-api-key": config.apiKey, "content-type": "application/json" },
				body: JSON.stringify({
					contents: [{ role: "user", parts: [{ text: buildAdvisorPrompt(input) }] }],
					generationConfig: {
						temperature: 0.2,
						maxOutputTokens: 1024,
						responseMimeType: "application/json",
						responseSchema: advisorResponseSchema(allowedTypes),
						// Gemini 3 spends "thinking" tokens out of the same output budget —
						// 507 of them for a 130-token answer, which is what truncated the
						// first live run into unparseable JSON. This task is prioritising
						// and phrasing, not reasoning from scratch, so thinking buys nothing
						// here and costs both truncation risk and latency (3.4 s → 1.5 s).
						thinkingConfig: { thinkingBudget: 0 },
					},
				}),
				signal: controller.signal,
			},
		);

		const latencyMs = now() - started;

		if (!response.ok) {
			return {
				status: "failed",
				errorCode: errorCodeFor(response.status),
				model: config.model,
				latencyMs,
			};
		}

		const body = (await response.json()) as {
			candidates?: Array<{
				finishReason?: string;
				content?: { parts?: Array<{ text?: string }> };
			}>;
			usageMetadata?: { totalTokenCount?: number };
		};

		const candidate = body.candidates?.[0];
		// A cut-off answer is invalid JSON, which would otherwise be reported as a
		// schema problem. Name the real cause: the output budget, not the schema.
		if (candidate?.finishReason === "MAX_TOKENS" || candidate?.finishReason === "LENGTH") {
			return { status: "failed", errorCode: "TRUNCATED", model: config.model, latencyMs };
		}

		const text = candidate?.content?.parts?.[0]?.text ?? "";
		const parsed = parseAdvisorResponse(
			text,
			input.signals.map((signal) => signal.type),
		);
		if (!parsed.ok) {
			return {
				status: "failed",
				errorCode: "INVALID_RESPONSE",
				model: config.model,
				latencyMs,
			};
		}

		return {
			status: "completed",
			headline: parsed.headline,
			items: parsed.items,
			model: config.model,
			latencyMs,
			totalTokens: body.usageMetadata?.totalTokenCount ?? null,
		};
	} catch (err) {
		const latencyMs = now() - started;
		const aborted =
			err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError");
		return {
			status: "failed",
			errorCode: aborted ? "TIMEOUT" : "NETWORK",
			model: config.model,
			latencyMs,
		};
	} finally {
		clearTimeout(timer);
	}
}
