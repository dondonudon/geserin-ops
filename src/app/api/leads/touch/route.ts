import { type NextRequest, NextResponse } from "next/server";
import { parseClickTouch } from "@/lib/clickRefs";
import { allowedOrigins, isAllowedOrigin } from "@/lib/lead-intake";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/types";

/**
 * POST /api/leads/touch — record the ad click behind a WhatsApp conversation.
 *
 * Called twice by the landing page, both times fire-and-forget:
 *  - on arrival, when the URL carries a paid signal (gclid / gad_campaignid),
 *    so the row exists before a token is printed in any message;
 *  - on the WhatsApp CTA, with the phone number the estimator captured, so a
 *    customer who deletes the `[Ref: G-…]` tag can still be matched by number.
 *
 * Writes are upserts on the token: the second call enriches the first row
 * without erasing it, because null fields are simply not part of the update
 * payload (PostgREST only updates the columns present).
 *
 * Security mirrors `/api/leads/intake`: exempt from the auth gate in
 * middleware.ts, therefore the origin allow-list is the gate, the service-role
 * client is required (the caller is anonymous), and every field is bounded in
 * `parseClickTouch`.
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BODY_BYTES = 4 * 1024;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
/** Two calls per session, so a real visitor never approaches this. */
const RATE_LIMIT_MAX = 40;

/** Per-instance sliding window; a cost guard, not a security boundary. */
const hits = new Map<string, number[]>();

function isRateLimited(key: string, now: number): boolean {
	const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < RATE_LIMIT_WINDOW_MS);
	recent.push(now);
	hits.set(key, recent);

	if (hits.size > 5_000) {
		for (const entry of Array.from(hits.keys())) {
			hits.delete(entry);
			if (hits.size <= 2_500) break;
		}
	}

	return recent.length > RATE_LIMIT_MAX;
}

function corsHeaders(origin: string | null): HeadersInit {
	if (!origin) return { Vary: "Origin" };
	return {
		"Access-Control-Allow-Origin": origin,
		"Access-Control-Allow-Methods": "POST, OPTIONS",
		"Access-Control-Allow-Headers": "content-type",
		"Access-Control-Max-Age": "86400",
		Vary: "Origin",
	};
}

function json(body: unknown, status: number, headers: HeadersInit) {
	return NextResponse.json(body, { status, headers });
}

function clientKey(request: NextRequest): string | null {
	const forwarded = request.headers.get("x-forwarded-for");
	if (forwarded) return forwarded.split(",")[0]?.trim() || null;
	return request.headers.get("x-real-ip");
}

function requestOrigins() {
	return allowedOrigins(process.env.LEAD_INTAKE_ORIGINS, process.env.NODE_ENV === "production");
}

export async function OPTIONS(request: NextRequest) {
	const origin = request.headers.get("origin");
	if (!isAllowedOrigin(origin, requestOrigins())) {
		return new NextResponse(null, { status: 403, headers: { Vary: "Origin" } });
	}
	return new NextResponse(null, { status: 204, headers: corsHeaders(origin) });
}

export async function POST(request: NextRequest) {
	const origin = request.headers.get("origin");
	if (!isAllowedOrigin(origin, requestOrigins())) {
		return json({ ok: false }, 403, { Vary: "Origin" });
	}

	const headers = corsHeaders(origin);

	const declaredLength = Number(request.headers.get("content-length") ?? 0);
	if (declaredLength > MAX_BODY_BYTES) return json({ ok: false }, 413, headers);

	const key = clientKey(request);
	if (key && isRateLimited(key, Date.now())) return json({ ok: false }, 429, headers);

	let raw: string;
	try {
		raw = await request.text();
	} catch {
		return json({ ok: false }, 400, headers);
	}
	if (raw.length > MAX_BODY_BYTES) return json({ ok: false }, 413, headers);

	let body: unknown;
	try {
		body = JSON.parse(raw);
	} catch {
		return json({ ok: false }, 400, headers);
	}

	const parsed = parseClickTouch(body);
	if (!parsed.ok) {
		// The page never reads this, so the reason is for logs only.
		return json({ ok: false, error: parsed.error }, 422, headers);
	}

	const touch = parsed.value;
	const row: Database["public"]["Tables"]["click_refs"]["Insert"] = {
		token: touch.token,
		updated_at: new Date().toISOString(),
	};

	if (touch.gclid) row.gclid = touch.gclid;
	if (touch.gbraid) row.gbraid = touch.gbraid;
	if (touch.wbraid) row.wbraid = touch.wbraid;
	if (touch.gadCampaignId) row.gad_campaign_id = touch.gadCampaignId;
	if (touch.gadSource) row.gad_source = touch.gadSource;
	if (touch.utmSource) row.utm_source = touch.utmSource;
	if (touch.utmMedium) row.utm_medium = touch.utmMedium;
	if (touch.utmCampaign) row.utm_campaign = touch.utmCampaign;
	if (touch.utmContent) row.utm_content = touch.utmContent;
	if (touch.utmTerm) row.utm_term = touch.utmTerm;
	if (touch.landingPage) row.landing_page = touch.landingPage;
	if (touch.sessionId) row.session_id = touch.sessionId;
	if (touch.clientId) row.client_id = touch.clientId;
	if (touch.phone) row.phone = touch.phone;
	if (touch.sourceSection) row.source_section = touch.sourceSection;

	try {
		const admin = createAdminClient();
		const { error } = await admin.from("click_refs").upsert(row, { onConflict: "token" });
		if (error) throw error;
		return json({ ok: true }, 200, headers);
	} catch (err) {
		// Never log the payload: it carries a phone number and a click id.
		console.error(
			"[click-ref] write failed:",
			err instanceof Error ? err.message : "unknown error",
		);
		return json({ ok: false }, 500, headers);
	}
}
