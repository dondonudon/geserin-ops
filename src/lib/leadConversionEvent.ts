import "server-only";

import type { ClickRefRow } from "@/lib/clickRefs";

/**
 * Fire the lead conversion at the only point where a lead actually claims a
 * click. The public site's `generate_lead` event is deliberately not sent on
 * the WhatsApp hand-off: that would count every open as a lead. This helper is
 * called after the click-ref claim wins, using the click's own GA identity.
 *
 * The site owns the GA4 Measurement Protocol secret; the dashboard calls its
 * server-only relay instead of duplicating the secret here. A failure costs the
 * conversion signal, never the lead.
 */

const TIMEOUT_MS = 1_500;

export interface LeadConversionDetails {
	sourceSection?: string | null;
	value?: number | null;
}

export async function sendLeadConversionEvent(
	click: ClickRefRow,
	details: LeadConversionDetails = {},
): Promise<void> {
	// GA4 Measurement Protocol requires a client id; without the click's own
	// identity there is no lawful event to send.
	if (!click.client_id) return;

	const siteBase = (process.env.GESERIN_SITE_URL ?? "https://geserin.com").replace(/\/+$/, "");
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

	try {
		const response = await fetch(`${siteBase}/api/analytics/lead`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				clientId: click.client_id,
				sessionId: click.session_id ?? undefined,
				eventLabel: details.sourceSection ?? click.source_section ?? "lead_claimed",
				value: Math.max(0, Math.round(details.value ?? 0)),
			}),
			signal: controller.signal,
		});

		if (!response.ok) {
			console.warn(`[lead-conversion] relay returned ${response.status}`);
		}
	} catch {
		// A conversion report is not worth a failed lead response.
	} finally {
		clearTimeout(timer);
	}
}
