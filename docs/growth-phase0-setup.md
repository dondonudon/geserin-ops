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

## D. OAuth client + refresh token — 15 min → unblocks PR 4 (Ads sync)

> No demo video needed. Full OAuth *app* verification (the one that asks for a
> YouTube demo) is for apps serving many external users. This app authorizes
> exactly one user (the owner). Publishing to **production** while unverified
> shows a one-time "unverified app" warning during consent — click through it
> (Advanced → Go to … (unsafe)). What matters: **production status**, because
> refresh tokens issued while the app is in "Testing" status **expire after 7
> days**.

### D1. Create the OAuth client

1. Cloud Console → **APIs & Services → OAuth consent screen** (Google Auth
   Platform → **Clients**).
2. If asked "How will the scopes be used?" for the `adwords` scope, paste:
   > Geserin Ops (ops.geserin.com) is an internal operations dashboard for Indo
   > Mover, used only by the company owner and authorised staff. The app
   > requests read-only access to the Google Ads account owned by Geserin
   > to retrieve campaign performance data (impressions, clicks, cost,
   > conversions). This data is displayed inside the internal dashboard as
   > advertising performance reports and is used to evaluate marketing spend.
   > The data is stored as aggregated daily metrics in the dashboard's own
   > database, is never shared with third parties, and is never used to modify
   > advertising campaigns (read-only usage).
3. **+ Create OAuth client ID** → type **Web application**, name
   `Geserin Ops Ads Sync`.
4. **Authorized redirect URIs** → add:
   `https://developers.google.com/oauthplayground`
5. Save → copy **Client ID** and **Client Secret**.
6. Google Auth Platform → **Data Access** → **Add or remove scopes** → search
   "adwords" → check `https://www.googleapis.com/auth/adwords` → Update.
7. **Audience** tab → Publishing status: **In production**.

### D2. Mint the refresh token (OAuth Playground)

1. [developers.google.com/oauthplayground](https://developers.google.com/oauthplayground)
2. ⚙️ gear (top-right) → check **"Use your own OAuth credentials"** → paste
   Client ID + Secret.
3. Same gear panel → check **"Force approval prompt"** (else you get no
   refresh token, only an access token, and must redo this step).
4. In the scope box (left panel) type manually:
   `https://www.googleapis.com/auth/adwords`
5. **Authorize APIs** → sign in with the Google account that owns the Ads
   account → if "Google hasn't verified this app" appears → **Advanced →
   Go to Geserin Ops Ads Sync (unsafe)** → **Allow**.
6. **Exchange authorization code for tokens** → copy the **refresh token**
   (starts with `1//`).

### D3. Ads account ID

Google Ads UI → top-right account selector → copy the 10-digit ID
(`123-456-7890` format) → strip the dashes → `ADS_CUSTOMER_ID`.

## E. Collect all env vars into `.env.local`

```dotenv
# GA4 (PR 2)
GA4_PROPERTY_ID=            # from A5
GA4_SERVICE_ACCOUNT_KEY=    # paste the SAME JSON as GSC_SERVICE_ACCOUNT_KEY

# Google Ads (PR 4)
ADS_DEVELOPER_TOKEN=        # from API Center (Basic access — approved)
ADS_CLIENT_ID=              # from D1.5
ADS_CLIENT_SECRET=          # from D1.5
ADS_REFRESH_TOKEN=          # from D2.6
ADS_CUSTOMER_ID=            # from D3 (10 digits, no dashes)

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
- [ ] OAuth client created with `adwords` scope + Playground redirect URI
- [ ] App publishing status = **In production**
- [ ] Refresh token minted with "Force approval prompt" checked
- [ ] `ADS_CUSTOMER_ID` copied
- [ ] All values filled into `.env.local`

## G. What happens after (PR order — no action needed here)

| PR | Content | Blocked by |
|---|---|---|
| 2 | GA4 client + migration `016` + sync + backfill + tests | A, B |
| 3 | `/growth/analytics` tab + cron chains GA4 | A, B |
| 4 | Ads client (OAuth) + migration `017` + sync + backfill | D |
| 5 | `/growth/ads` tab + `/growth` → `/growth/overview` | D |
| 6 | `/growth/overview` funnel + cross-source signals | A, B |
| 7 | Gemini advisor + `growth_insights` migration | C |

Full details: `docs/growth-dashboard-plan.md`.
