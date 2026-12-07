import { type NextRequest, NextResponse } from "next/server";
import { claimClickRef, parseClickRef } from "@/lib/clickRefs";
import { findDuplicateCustomer } from "@/lib/customerDuplicates";
import {
	allowedOrigins,
	buildAttribution,
	buildLeadNotes,
	isAllowedOrigin,
	parseIntakePayload,
	WEBSITE_INTAKE_SOURCE,
} from "@/lib/lead-intake";
import { buildLeadAddressRows } from "@/lib/leadAddresses";
import { sendLeadConversionEvent } from "@/lib/leadConversionEvent";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/leads/intake — public lead intake for geserin.com.
 *
 * The landing page fires this with `fetch(keepalive: true)` immediately before
 * handing the visitor to WhatsApp. Two consequences shape the contract:
 *
 *  - It must answer fast. The visitor is leaving the page; a slow response just
 *    burns their `keepalive` budget. Everything here is one small indexed read
 *    plus at most three writes.
 *  - It must never break the WhatsApp handoff. The caller ignores the response
 *    entirely, so a 500 here costs a dashboard record and nothing else.
 *
 * Security: this route is exempt from the Supabase auth gate in middleware.ts,
 * so the checks below are the only gate. Untrusted input is bounded in
 * `lib/lead-intake.ts`; the service-role client is required because the caller
 * is anonymous (RLS grants writes only to authenticated users).
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BODY_BYTES = 16 * 1024;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 10;
/** Same visitor double-clicking the CTA must not create two leads. */
const DEDUPE_WINDOW_MS = 2 * 60 * 1000;

/**
 * Per-instance sliding window. Serverless instances are per-region and
 * short-lived, so this is a cost guard, not a security boundary — the origin
 * allow-list and the phone dedupe are what actually protect the table.
 */
const hits = new Map<string, number[]>();

function isRateLimited(key: string, now: number): boolean {
	const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < RATE_LIMIT_WINDOW_MS);
	recent.push(now);
	hits.set(key, recent);

	// Bound memory: drop the oldest entries once the map grows past a few
	// thousand distinct callers.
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

export async function OPTIONS(request: NextRequest) {
	const origin = request.headers.get("origin");
	const allowed = allowedOrigins(
		process.env.LEAD_INTAKE_ORIGINS,
		process.env.NODE_ENV === "production",
	);

	if (!isAllowedOrigin(origin, allowed)) {
		return new NextResponse(null, { status: 403, headers: { Vary: "Origin" } });
	}

	return new NextResponse(null, { status: 204, headers: corsHeaders(origin) });
}

export async function POST(request: NextRequest) {
	const origin = request.headers.get("origin");
	const allowed = allowedOrigins(
		process.env.LEAD_INTAKE_ORIGINS,
		process.env.NODE_ENV === "production",
	);

	if (!isAllowedOrigin(origin, allowed)) {
		return json({ ok: false }, 403, { Vary: "Origin" });
	}

	const headers = corsHeaders(origin);

	const declaredLength = Number(request.headers.get("content-length") ?? 0);
	if (declaredLength > MAX_BODY_BYTES) {
		return json({ ok: false }, 413, headers);
	}

	const key = clientKey(request);
	if (key && isRateLimited(key, Date.now())) {
		return json({ ok: false }, 429, headers);
	}

	let raw: string;
	try {
		raw = await request.text();
	} catch {
		return json({ ok: false }, 400, headers);
	}
	if (raw.length > MAX_BODY_BYTES) {
		return json({ ok: false }, 413, headers);
	}

	let body: unknown;
	try {
		body = JSON.parse(raw);
	} catch {
		return json({ ok: false }, 400, headers);
	}

	const parsed = parseIntakePayload(body);
	if (!parsed.ok) {
		// The landing page never surfaces this, so keep the reason for logs only.
		return json({ ok: false, error: parsed.error }, 422, headers);
	}

	const lead = parsed.value;

	try {
		const admin = createAdminClient();

		// Match on the normalised phone so "0812…", "+62812…" and "62812…"
		// converge on one customer instead of creating a new one each time.
		// Ordered newest-first so that if the table ever outgrows the window, the
		// customers most likely to repeat a booking are still considered.
		const { data: customers, error: customersError } = await admin
			.from("customers")
			.select("id, prefix, name, phone")
			.not("phone", "is", null)
			.order("created_at", { ascending: false })
			.limit(5_000);
		if (customersError) throw customersError;

		const existing = findDuplicateCustomer(customers ?? [], {
			name: lead.name,
			phone: lead.phone,
		});

		let customerId = existing?.id ?? null;

		if (!customerId) {
			const { data: created, error: customerError } = await admin
				.from("customers")
				.insert({
					name: lead.name,
					phone: lead.phone,
					email: lead.email,
					type: "individual",
				})
				.select("id")
				.single();
			if (customerError) throw customerError;
			customerId = created.id;
		}

		const since = new Date(Date.now() - DEDUPE_WINDOW_MS).toISOString();
		const { data: recent, error: recentError } = await admin
			.from("leads")
			.select("id")
			.eq("customer_id", customerId)
			.eq("intake_source", WEBSITE_INTAKE_SOURCE)
			.gte("created_at", since)
			.limit(1);
		if (recentError) throw recentError;

		if (recent && recent.length > 0) {
			return json({ ok: true, deduped: true }, 200, headers);
		}

		const { data: leadRow, error: leadError } = await admin
			.from("leads")
			.insert({
				customer_id: customerId,
				preferred_date: lead.moveDate,
				status: "new",
				notes: buildLeadNotes(lead),
				intake_source: WEBSITE_INTAKE_SOURCE,
				attribution: buildAttribution(lead),
			})
			.select("id")
			.single();
		if (leadError) throw leadError;

		// Close the click-ref loop for leads the site created itself. The payload
		// carries the token the visitor saw, so the click is claimed without the
		// operator pasting anything. Claiming is also the conversion point: a
		// WhatsApp open is not a lead, a claimed click is. Best effort: a miss
		// costs the badge on one lead, never the lead.
		const clickRefToken = lead.clickRef ? parseClickRef(lead.clickRef) : null;
		if (clickRefToken) {
			try {
				const click = await claimClickRef(admin, clickRefToken, leadRow.id);
				if (click) {
					await sendLeadConversionEvent(click, {
						sourceSection: lead.sourceSection,
						value: lead.estimateMax ?? 0,
					});
				}
			} catch (claimError) {
				console.error(
					"[lead-intake] click ref claim/conversion failed:",
					claimError instanceof Error ? claimError.message : "unknown error",
				);
			}
		}

		// The landing page only knows where the customer is going; the pickup
		// address is collected later on the survey. `replaceLeadAddresses` is
		// client-oriented (it deletes first); a fresh lead has nothing to delete.
		const rows = buildLeadAddressRows(
			leadRow.id,
			[],
			lead.destination ? [{ address: lead.destination, lat: null, lng: null }] : [],
		);
		if (rows.length > 0) {
			const { error: addressError } = await admin.from("lead_addresses").insert(rows);
			// A missing address must not fail the lead itself — the operator can
			// still work the lead, and the destination is already in notes.
			if (addressError) {
				console.error("[lead-intake] address insert failed:", addressError.message);
			}
		}

		return json({ ok: true }, 200, headers);
	} catch (err) {
		// Never log the payload: it is personal data.
		console.error("[lead-intake] failed:", err instanceof Error ? err.message : "unknown error");
		return json({ ok: false }, 500, headers);
	}
}
