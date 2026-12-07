# Website lead intake (geserin.com → dashboard)

How a quote request on the public landing page becomes a lead in this dashboard.

## Why it works this way

`geserin.com` is a fully static Next.js export: no server, no database, no secrets.
Its one job is to hand a visitor to WhatsApp as fast as possible — the page
deliberately delays the `wa.me` redirect until analytics have fired or 300 ms have
passed, because mobile in-app browsers (Instagram/Facebook WebView, iOS Safari)
suspend JavaScript the moment the app switch happens.

Any lead persistence therefore has to satisfy two constraints:

1. **Never delay the hand-off.** It is fire-and-forget; the visitor's click must
   not wait for a database write.
2. **Survive the navigation.** The request uses `fetch(..., { keepalive: true })`
   so it can complete after the tab leaves the page.

## Flow

```mermaid
sequenceDiagram
  participant V as Visitor
  participant L as geserin.com (static)
  participant D as dashboard.geserin.com
  participant S as Supabase
  participant G as GA4
  V->>V: fills estimator + optional name/WhatsApp
  V->>L: taps "Kunci Harga & Jadwal via WhatsApp"
  L->>D: POST /api/leads/intake (text/plain, keepalive)
  Note over L: click-ref touch only; no lead conversion
  D->>D: origin check, rate limit, payload parse
  D->>S: find customer by normalised phone
  D->>S: insert customer (if new) + lead
  opt payload carries a click-ref token
    D->>S: claim click_refs row
    D->>L: POST /api/analytics/lead with the click's client/session
    L->>G: Measurement Protocol generate_lead
  end
  D-->>L: { ok: true }
  L->>V: redirect to wa.me
```

The dashboard response is ignored by the landing page. A 4xx/5xx costs one CRM
row and nothing else — the WhatsApp flow is unaffected by design.

## Conversion point

**A WhatsApp open is not a lead.** The landing page deliberately does not fire
`generate_lead` (GA4, Meta or a direct Ads conversion) on the CTA. The conversion
is sent only after a `click_refs` row is claimed:

- the website intake auto-claims when the payload carries the token, or
- the operator claims a token from the manual lead form — pasted, found by
  phone, or attached later from the lead detail page.

A pasted token or a phone match is measured. A recent-list pick is only a time
guess: it attaches the click and records `match: "time"` in `attribution`, but it
deliberately does **not** report a conversion.

The dashboard then calls `${GESERIN_SITE_URL}/api/analytics/lead` server-to-server
with the click row's own `client_id` / `session_id`, so GA4 receives
`generate_lead` for a real lead rather than another WhatsApp hand-off. If the
claim or the relay fails, the lead is still saved; only the conversion signal is
lost.

## Contract

`POST /api/leads/intake` with `Content-Type: text/plain;charset=UTF-8` (a CORS
"simple request", so no preflight consumes the 300 ms budget) and a JSON body:

| Field | Required | Notes |
|---|---|---|
| `name` | yes | 2–120 chars, whitespace collapsed |
| `phone` | yes | Indonesian mobile; `+62…`, `62…`, `08…` all accepted, stored as `08…` |
| `service`, `route`, `destination` | no | Estimator labels, ≤300 chars each |
| `moveDate` | no | `YYYY-MM-DD`, must be a real calendar date |
| `estimateMin`, `estimateMax` | no | integer IDR; `max >= min` when both present |
| `sourceSection` | no | e.g. `cost_estimator_cta` |
| `locale` | no | `id` / `en` |
| `pageUrl` | no | http(s) only |
| `utm` | no | only `utm_*`, `gclid`, `fbclid`; everything else dropped |
| `sessionId` | no | per-tab id, used for de-duplication |

Responses: `200 {ok:true}`, `400` bad JSON, `403` origin not allowed, `413` body
too large, `422` validation failure, `429` rate limited, `500` server error.

## What the operator sees

The lead lands in the pipeline with:

- `status = 'new'`
- `intake_source = 'website'`
- `notes` — a readable block: service, route, destination, move date, estimate
  range, email, CTA section, `Ref: …` attribution, page URL
- `attribution` — the raw JSONB blob (utm keys, session id, locale, page URL)

Customer matching uses the same normalisation as the manual lead form
(`normalizePhoneDigits`), so `+62 812…` typed on the website matches
`0812…` typed by an operator.

## Security model

The route is exempt from the Supabase auth gate in `middleware.ts`, so these are
the only gates:

| Control | Purpose |
|---|---|
| Origin allow-list (`LEAD_INTAKE_ORIGINS`) | only the landing page's origins may POST |
| Per-IP sliding window (10 / 10 min, in-memory) | cost guard; per-instance, not a security boundary |
| Phone de-dupe (2-minute window) | double-tap does not create two leads |
| Bounded payload (≤16 KB, every field capped) | no oversized writes |

The insert uses the **service-role** client because the caller is anonymous and
RLS grants writes only to authenticated users. That makes this route the second
approved service-role consumer after the SEO sync — the containment rules live in
`src/lib/supabase/admin.ts`.

Never log the payload: it is personal data.

## Provisioning checklist

- [ ] Shared Supabase project: migrations `001`–`015` are already applied — run
      **only** `016_website_lead_intake.sql`
- [ ] `SUPABASE_SERVICE_ROLE_KEY` set in Vercel (server-only, never `NEXT_PUBLIC_`)
- [ ] `LEAD_INTAKE_ORIGINS` set to the real production origins
- [ ] `GESERIN_SITE_URL=https://geserin.com` set in Vercel so a claimed click can
      fire `generate_lead` through the site's `/api/analytics/lead` relay
- [ ] Landing page: `NEXT_PUBLIC_DASHBOARD_URL=https://dashboard.geserin.com`
- [ ] CORS smoke test from the browser console on geserin.com:
      `fetch('https://dashboard.geserin.com/api/leads/intake', {method:'POST', headers:{'content-type':'text/plain'}, body:'{"name":"Test","phone":"08123456789"}'})`
      → expect `{ok:true}` and one lead in the dashboard
