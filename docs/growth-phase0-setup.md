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

## D. Google Ads API access — 5 min → unblocks PR 4 (Ads sync)

> **The API Center is gone, and so are developer tokens.** Tokens were sunset on
> **2026-09-09**. Access is now granted to the **Google Cloud project that owns
> your credentials**, and API Center no longer accepts applications at all (it
> is being removed; only historical details remain). Any instruction that says
> "get a developer token from API Center" predates the sunset — including the
> earlier revision of this page, and most blog posts still indexed today.
>
> This also means the manager account I said was mandatory is **not** required
> for API access any more. It is still useful for access hierarchy, nothing more.

| before 2026-09-09 | now |
|---|---|
| API Center, inside a manager account | Google Ads API Overview, inside the Cloud project |
| the developer token carries the access level | the Cloud project carries it |
| an MCC is required to obtain a token | not required |
| a token string is a credential to store | no such credential exists |

### D1. Apply for Explorer access on the Cloud project

1. Open the **Google Ads API Overview** page for the project that owns the
   service account:
   https://console.cloud.google.com/google/ads-apis/overview?project=geserin
2. Apply for **Explorer** access. Review is automated and usually finishes in
   minutes.

What each level means for this sync:

| level | quota | production accounts | how you get it |
| --- | --- | --- | --- |
| **Test** *(current)* | 15,000 ops/day | ❌ test accounts only | granted automatically by enabling the API |
| **Explorer** *(target)* | 2,880 ops/day | ✅ | self-serve on the page above, automated review |
| Basic | higher | ✅ | requires brand verification; meant for write-heavy apps |

`2,880 operations/day` is far more than a daily campaign sync needs, so Explorer
is the correct target — Basic buys nothing here and adds brand verification.

> **Do not apply from API Center.** Those applications are explicitly not
> processed since the transition.
>
> **Known pitfall:** projects on **Cloud Free Trial** billing, or with suspended
> billing, get rejected for Explorer/Basic even when the application is correct.
> If the rejection email mentions eligibility, upgrade the project to a paid tier
> (or remove billing entirely if nothing else runs in it) and re-apply — it
> usually clears within minutes.

### D2. Grant the service account access inside Google Ads

Access to the *data* is still granted in the Ads UI, and nothing about that
changed:

1. Google Ads → **Admin → Access and security → Users** → **+**
2. Email: `geserin@geserin.iam.gserviceaccount.com`
3. Access level: **Read only** — the sync only issues `SELECT` queries. Google
   enforces this by **user role**, not by OAuth scope, so this is a real control.
   (Service accounts cannot be granted the "Email only" level.)
4. **Add account**

Adding it at a manager account works too — the role is inherited by every
advertiser account beneath it — but then `ADS_LOGIN_CUSTOMER_ID` becomes
required, see D3.

### D3. Which customer id goes where

| variable | what it is | when required |
| --- | --- | --- |
| `ADS_CUSTOMER_ID` | the **advertiser** account that holds the campaigns | always |
| `ADS_LOGIN_CUSTOMER_ID` | the **manager** account the service account was added to | only when access is indirect |

Getting these backwards produces a silent zero rather than an error: a manager
account cannot run campaigns, so pointing the report at it returns **no rows,
successfully** — indistinguishable from "no campaign has started yet".

## E. Collect all env vars into `.env.local`

```dotenv
# GA4 (PR 2)
GA4_PROPERTY_ID=            # from A5
GA4_SERVICE_ACCOUNT_KEY=    # paste the SAME JSON as GSC_SERVICE_ACCOUNT_KEY

# Google Ads (PR 4) — service account route
ADS_CUSTOMER_ID=            # from D3 (10 digits, no dashes)
# ADS_SERVICE_ACCOUNT_KEY=  # omit — falls back to GSC_SERVICE_ACCOUNT_KEY
# ADS_LOGIN_CUSTOMER_ID=    # manager id, only when access is indirect
# ADS_DEVELOPER_TOKEN=      # optional: tokens were sunset 2026-09-09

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
- [ ] Service account added as a **Read only** user in the Ads account (D2)
- [ ] Cloud project granted **Explorer** access on the Google Ads API Overview page (D1)
- [ ] `ADS_CUSTOMER_ID` copied (D3)
- [ ] All values filled into `.env.local`

## G. What happens after (PR order — no action needed here)

| PR | Content | Blocked by |
|---|---|---|
| 2 | GA4 client + migration `016` + sync + backfill + tests | A, B |
| 3 | `/growth/analytics` tab + cron chains GA4 | A, B |
| 4 | Ads client (service account) + migration `019` + sync + backfill | D1, D2 |
| 5 | `/growth/ads` tab + `/growth` → `/growth/overview` | D |
| 6 | `/growth/overview` funnel + cross-source signals | A, B |
| 7 | Gemini advisor + `growth_insights` migration | C |

Full details: `docs/growth-dashboard-plan.md`.
