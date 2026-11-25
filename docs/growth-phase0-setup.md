# Growth Dashboard — Phase 0 Setup Checklist

> Actionable checklist for the external Google setup required by
> `docs/growth-dashboard-plan.md`. Work through it top to bottom; each step
> lists which PR it unblocks. Last updated: 2026-11-10.

> **Progress so far — inherited, not re-verified.** Everything below was true for
> Indo Mover's Google accounts. Treat it as a list of *steps that exist*, not as
> Geserin's current state.
>
> **What is reused vs. what is new.** Because Geserin succeeds Indo Mover on the
> same database (see `docs/fork-notes.md`), the Google *credentials* are reused
> rather than re-created — there is no new Cloud project and no new service
> account. What is genuinely new is where those credentials are *granted*:
> a `sc-domain:geserin.com` Search Console property and a GA4 property for
> geserin.com. Concretely, the one live service account
> (`gsc-869@indo-mover.iam.gserviceaccount.com`, named for the old brand) is
> pasted verbatim into this deployment's `GSC_SERVICE_ACCOUNT_KEY`, and is then
> added as a **user inside Search Console and GA4** — not a new key.
> - ⬜ Google Ads developer token — apply for Basic access on Geserin's Ads account
> - ⬜ OAuth brand (app name, logo, homepage `dashboard.geserin.com`, privacy
>   policy) configured
> - ⬜ Search Console ownership confirmed — a Geserin Google account must be
>   Owner (Verified) on `sc-domain:geserin.com`
> - ⚠️ If the branding page shows "not verified": after the ~24 h propagation
>   window, Branding → View issues → "I have fixed the issues" → Proceed.

---

## A. GA4 service account access — 5 min → unblocks PR 2 (GA4 sync)

1. Open the project's `.env.local` and copy the `"client_email"` value from
   `GSC_SERVICE_ACCOUNT_KEY`. This deployment reuses the inherited account, so
   it is still named for the old brand —
   `gsc-869@indo-mover.iam.gserviceaccount.com`. That name is expected: the
   Cloud project it lives in does not matter to Google's APIs, only the grant
   on the property does. (Do not invent a `@geserin.iam.gserviceaccount.com`
   address — that account does not exist and the Add-user dialog will reject
   it.)
2. [analytics.google.com](https://analytics.google.com) → select the GA4
   property for geserin.com.
3. **Admin** (gear, bottom-left) → Property → **Property Access Management**.
4. **+** (top-right) → **Add users** → paste the service account email →
   role **Viewer** → Add. (This is GA4's own user list — *not* Cloud IAM.
   Same gotcha as Search Console users.)
5. **Admin → Property Settings** → copy the **Property ID** (numeric, e.g.
   `4825xxxxx` — *not* the `G-XXXXXXX` Measurement ID). → `GA4_PROPERTY_ID`
6. While here — **Admin → Events**: check whether any event is flagged as a
   **key event** (WhatsApp click / form submit / call click). Write down what
   you find: without a key event, GA4 has no "Leads" metric for the funnel and
   the dashboard will fall back to geserin-ops lead counts.
7. If the geserin-www landing page does **not** have the GA4 gtag snippet
   installed yet, that's a separate task in the `geserin-www` repo — flag it.

## B. Enable the APIs — 2 min → unblocks PR 2 & PR 4

In [console.cloud.google.com](https://console.cloud.google.com), project
**Geserin**:

1. **APIs & Services → Library** → "**Google Analytics Data API**" → Enable.
2. Same → "**Google Ads API**" → Enable.
3. **APIs & Services → Enabled APIs** should now show: Search Console API,
   Google Calendar API, Google Analytics Data API, Google Ads API.

## C. Gemini API key — 2 min → unblocks PR 7 (AI advisor)

1. [aistudio.google.com](https://aistudio.google.com) → **Get API key** →
   **Create API key** → choose the **Geserin** project.
2. Copy the key (`AIza...`) → `GEMINI_API_KEY`.
3. Free tier is enough to start; no billing needed. (The Google AI Plus /
   one.google.com subscription does **not** cover API usage — API billing is
   separate, but the free tier covers a weekly digest easily.)

## D. Google Ads credentials — 5 min → unblocks PR 4 (Ads sync)

> **Ads is the one API in this stack whose docs are easy to misread.** It works
> with the service account already in use here; you do **not** need Workspace
> domain-wide delegation, an OAuth client, or a refresh token. Google's own guide
> recommends the service-account workflow over OAuth. Access is granted by
> adding the service account's email as a *user inside the Ads account* — a
> configuration step, not a consent flow, so nothing expires and nothing breaks
> when a person leaves.

### D1. Grant the existing service account access (preferred)

1. Google Ads UI → **Admin → Access and security → Users** → **+**
2. Email: `geserin@geserin.iam.gserviceaccount.com`
3. Access level: **Read only** — the sync only issues `SELECT` queries.
   (Service accounts cannot be granted the "Email only" level.)
4. **Add account**
5. If the Ads account is a child of a manager account, also set
   `ADS_LOGIN_CUSTOMER_ID` to the manager's 10-digit id — reporting a child
   through a manager fails without it.

That is the whole step. `ADS_SERVICE_ACCOUNT_KEY` is not needed: the client
falls back to `GSC_SERVICE_ACCOUNT_KEY`, which is the same principal.

### D2. Fallback — OAuth refresh token (only if policy forbids service accounts)

Everything below is optional. It exists because some organizations prohibit
service-account keys, not because Ads requires it.

1. Cloud Console → **Google Auth Platform → Data Access** → **Add or remove
   scopes** → add `https://www.googleapis.com/auth/adwords` → **Update**.
2. **Clients** → your existing web client → add
   `https://developers.google.com/oauthplayground` to **Authorized redirect
   URIs**. A second client is not required.
3. **Audience** → Publishing status **In production**. Refresh tokens minted
   while the app is in "Testing" expire after **7 days** — that is the only
   reason production status matters here.
4. [OAuth Playground](https://developers.google.com/oauthplayground) → ⚙️ →
   **Use your own OAuth credentials** → paste Client ID + Secret → also tick
   **Force approval prompt** (without it you get no refresh token and must start
   over).
5. Scope box: `https://www.googleapis.com/auth/adwords` → **Authorize APIs** →
   sign in as the account that owns Ads → on "Google hasn't verified this app"
   choose **Advanced → Go to … (unsafe)**. Expected for a single-user internal
   tool.
6. **Exchange authorization code for tokens** → copy the refresh token
   (starts with `1//`).

### D2a. What the `adwords` scope actually grants

Worth stating plainly before granting it, because the consent screen asks:

- It is **read-write** over every Ads account the consenting user can reach.
  Google publishes **no read-only Ads scope** — `…/auth/adwords` is the only one.
- Our client only ever issues `SELECT` queries, but the *token* is not limited to
  that. The real control is therefore custody of the refresh token: Vercel env
  only, server-only module, never logged, never in the browser.
- The scope is consumed **once**, when the refresh token is minted. API calls
  send no scope parameter; the access token carries the grant.

If the consent screen asks "How will the scopes be used?":

> Geserin Ops (ops.geserin.com) is an internal operations dashboard for our own
> company, used only by the owner and authorised staff. The app requests access
> to our own Google Ads account to retrieve campaign performance metrics
> (impressions, clicks, cost, conversions) for internal reporting. The Google Ads
> API exposes a single OAuth scope for this purpose and no read-only variant; the
> app only issues read (SELECT) queries, and no campaign, budget or creative is
> created or modified. Retrieved metrics are stored as aggregated daily figures
> in our own database, are never shared with third parties, and are never used to
> advertise on behalf of anyone else.

### D3. Ads account ID

Google Ads UI → top-right account selector → copy the 10-digit ID
(`123-456-7890`) → strip the dashes → `ADS_CUSTOMER_ID`.

## E. Collect all env vars into `.env.local`

```dotenv
# GA4 (PR 2)
GA4_PROPERTY_ID=            # from A5
GA4_SERVICE_ACCOUNT_KEY=    # paste the SAME JSON as GSC_SERVICE_ACCOUNT_KEY

# Google Ads (PR 4) — service account route
ADS_DEVELOPER_TOKEN=        # from API Center (Basic access — approved)
ADS_CUSTOMER_ID=            # from D3 (10 digits, no dashes)
# ADS_SERVICE_ACCOUNT_KEY=  # omit — falls back to GSC_SERVICE_ACCOUNT_KEY
# ADS_LOGIN_CUSTOMER_ID=    # manager id, only for a child account

# Google Ads — OAuth fallback only (D2); omit entirely when D1 is used
# ADS_CLIENT_ID=
# ADS_CLIENT_SECRET=
# ADS_REFRESH_TOKEN=

# Gemini (PR 7)
GEMINI_API_KEY=             # from C2
```

Never commit these. The empty keys get added to `.env.local.example` as part
of the PRs.

## F. Done-ness check

- [ ] Service account appears as Viewer in GA4 Property Access Management
- [ ] `GA4_PROPERTY_ID` copied (numeric property ID)
- [ ] Key event status in GA4 noted (or absent — noted either way)
- [ ] Analytics Data API + Google Ads API enabled in project Geserin
- [ ] `GEMINI_API_KEY` created
- [ ] Service account added as a **Read only** user in the Ads account (D1)
- [ ] `ADS_DEVELOPER_TOKEN` approved to at least **Basic** access
- [ ] `ADS_CUSTOMER_ID` copied
- [ ] All values filled into `.env.local`

## G. What happens after (PR order — no action needed here)

| PR | Content | Blocked by |
|---|---|---|
| 2 | GA4 client + migration `016` + sync + backfill + tests | A, B |
| 3 | `/growth/analytics` tab + cron chains GA4 | A, B |
| 4 | Ads client (service account) + migration `019` + sync + backfill | D |
| 5 | `/growth/ads` tab + `/growth` → `/growth/overview` | D |
| 6 | `/growth/overview` funnel + cross-source signals | A, B |
| 7 | Gemini advisor + `growth_insights` migration | C |

Full details: `docs/growth-dashboard-plan.md`.
