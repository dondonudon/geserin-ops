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
		"- Keep the owner's constraints in mind: this is a small moving business in",
		"  Semarang competing with an established competitor.",
		"",
		`Period: ${input.period.startDate} to ${input.period.endDate} (${input.period.days} days)`,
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
export function parseAdvisorResponse(raw: string): AdvisorParseResult {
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

	const items: AdvisorItem[] = [];
	for (const entry of body.items.slice(0, MAX_ITEMS)) {
		if (typeof entry !== "object" || entry === null) return { ok: false, reason: "invalid_shape" };
		const item = entry as Record<string, unknown>;
		// An unknown signal_type means the model invented a finding. Rejecting the
		// whole answer is the point: silently dropping it would hide the drift.
		if (!isSignalType(item.signal_type)) return { ok: false, reason: "invalid_shape" };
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
						maxOutputTokens: 1200,
						responseMimeType: "application/json",
						responseSchema: advisorResponseSchema(),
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
			candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
			usageMetadata?: { totalTokenCount?: number };
		};

		const text = body.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
		const parsed = parseAdvisorResponse(text);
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
