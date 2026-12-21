# Geserin — handoff (2026-11-30)

Read this before touching anything. It records what is live, what was decided and
why, and what is left. The dashboard plan (`docs/growth/dashboard-plan.md`) is
**complete**; this file supersedes it as the entry point.

Companion docs: [`dashboard-plan.md`](./dashboard-plan.md) (the delivered plan),
[`organic-plan.md`](./organic-plan.md) (90-day organic growth plan),
[`../seo-dashboard-plan.md`](../seo-dashboard-plan.md) (prior phase),
[`../website-lead-intake.md`](../website-lead-intake.md) (intake contract),
[`../indo-mover-decommission.md`](../indo-mover-decommission.md) (ops hostname
and historical `/verify` links).

---

## 0. TL;DR

- **Growth dashboard:** complete, deployed at `https://dashboard.geserin.com`.
  All eight plan PRs delivered except the optional weekly-insights cron (parked).
- **Public site:** live, 17 URLs, **14 indexed** on 2026-11-30 (2 discovered, 1
  unknown). It earns brand queries only — 46 impressions / 0 clicks on the target
  property for 20–27 Nov.
- **Google Ads:** live since 2026-11-26. Through 29 Nov: **Rp289,741** spent, 89
  clicks, **one lead** (28 Nov) — and that lead is visible in Ads, so the
  site → GA4 → Ads chain is proven. Volume is budget-limited: 83.5% of impression
  share is lost to budget, 0.1% to rank.
- **GA4 paid funnel:** 31 real sessions / 16 engaged on the search campaign. A
  further 43 "paid" sessions were address-bar URL probing, not spend (§3 update).
- **Remaining work is human or time:** photos, reviews, and ~3 weeks of data.

---

## 1. Objective and non-negotiables

Grow `geserin.com` past `indo-mover.com` for **jasa pindah semarang** (SEO, AEO,
GEO), and make the growth measurable from one dashboard.

Site rules (from the site repo, do not break them):

- Never reuse indo-mover copy, photos or reviews. Reviews come only from new
  Geserin customers. **No `aggregateRating` JSON-LD.**
- Service pages use “jasa **pindah**” in URL, title, H1 and anchors; prose may say
  “pindahan”.
- Purpose-built pages are Indonesian-only → self-canonical, no
  `alternates.languages`.
- Never type a rupiah figure into content: prices derive from `PROPERTY_PRICING`
  via tokens.
- No international moving service; the English page must say so explicitly.
- GBP is the canonical NAP; facts live in `src/config/company.ts`;
  `CONTENT_UPDATED_AT = '2026-11-25'`.

Workflow rules:

- Branch + PR, never commit another agent's files.
- Production env changes require a Vercel redeploy.
- Prefer a one-off script over a code change when a script is enough.
- Build ingestion before spending money, so the data is already alive.

---

## 2. Systems and where they live

| System | Where |
|---|---|
| Public site (repo `geserin`) | `/Users/prasetyo.alvianto/Documents/Dev/geserin`, `https://geserin.com` |
| Ops / dashboard (this repo) | `/Users/prasetyo.alvianto/Documents/Dev/geserin-ops`, `https://dashboard.geserin.com` |
| Supabase | `https://xaoakvihxrxptlejjory.supabase.co` (shared with the indo-mover archive) |
| Search Console | property `sc-domain:geserin.com` (indo-mover property is inactive) |
| GA4 | property `565818964` |
| Google Ads | MCC `3715822207` → `4954180135` “Geserin (Search)”, `6780890500` “Geserin GBP (Smart)” |
| Ads app auth | SA `geserin@geserin.iam.gserviceaccount.com`, **Admin since 2026-11-27** |
| Advisor | Gemini via `GEMINI_API_KEY`, default model `gemini-3-flash-preview` |
| Vercel | team `dondonudons-projects`, projects `geserin` and `geserin-ops` |

Env var names (values in Vercel; `.env.local` locally):
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`, `GSC_SERVICE_ACCOUNT_KEY`,
`GSC_SITE_URL`, `GA4_PROPERTY_ID`, `ADS_CUSTOMER_ID`, `ADS_LOGIN_CUSTOMER_ID`,
`CRON_SECRET`, `GEMINI_API_KEY`, `LEAD_INTAKE_ORIGINS`, `NEXT_PUBLIC_DASHBOARD_URL`
(last two in the **site** project).

### Credentials and access (if they ever need re-granting)

- **Service account:** `geserin@geserin.iam.gserviceaccount.com`, Cloud project
  `geserin`. One JSON key, stored as `GSC_SERVICE_ACCOUNT_KEY`; the Ads client
  falls back to it when `ADS_SERVICE_ACCOUNT_KEY` is absent. There is no
  developer token — tokens were sunset 2026-09-09.
- **Search Console:** the SA has access to `sc-domain:geserin.com`; the active
  property row is `a61dbfa7…`. The indo-mover property is inactive.
- **GA4:** property `565818964`. Access is granted in GA4's own **Property
  Access Management** (Admin → Property), not Cloud IAM — add the SA there as
  Viewer.
- **Google Ads:** the SA is **Admin** on MCC `3715822207` (granted 2026-11-27),
  inherited by `4954180135` and `6780890500`. The API access level is **Basic**
  on the Cloud project; do not apply for Standard — Basic is 15,000 ops/day and
  is enough.
- **Gemini:** key created in project `geserin` at aistudio; stored as
  `GEMINI_API_KEY` in Vercel Production + Preview.
- APIs enabled: Search Console, Analytics Data, Google Ads, Calendar.
- The inherited `gsc-869@indo-mover.iam.gserviceaccount.com` is retired; delete
  it from the Cloud project when convenient.

---

## 3. Verified state — updated 2026-12-21

### Update — 2026-12-21 (broad keywords came back; refinement #2)

Google Ads warned about falling performance. Read-only inspection of `4954180135`,
5–21 Dec, found:

- **7 Dec 12:21 — two BROAD keywords were added by a Google recommendation** (change
  event `client_type = GOOGLE_ADS_RECOMMENDATIONS`, owner's account): `mover pindah rumah`
  and `jasa angkat barang pindahan`. They took 143 of 189 clicks (76%) and Rp583k of
  Rp804k (73%). The 5 Dec "0 broad" state was undone. `recommendation_subscription` is
  empty — auto-apply is off; it was a manual Apply click. **Never press Apply on a keyword
  recommendation.**
- **Search terms 5–20 Dec (disclosed spend Rp417k, regex-grouped):** generic `jasa angkut…`
  28%, `angkut barang pindahan` hybrids 24%, truck/pickup rental and Grab 23%, local
  moving 17%, intercity 9%.
- **The Smart GBP campaign (`6780890500`) is `PAUSED`; its last day of data is 10 Dec.**
  It logged 103 all-conversions on 85 clicks in the window — calls, directions and
  engagement, not leads. That is why account-level "conversions" fell.
- **Campaign #1's own early conversions were mostly engagement, not leads:** 26 Nov–1 Dec it
  had 21 `Other engagements`, 6 `Directions`, 4 `Clicks to call`, 1 `Website visits` and
  6 `generate_lead` (28 Nov–3 Dec). The engagement actions are gone from this campaign by
  2 Dec.
- **Real lead volume did fall:** `generate_lead` 6 in 28 Nov–3 Dec (~Rp290k spent) vs 3 in
  5–20 Dec (Rp804k). Ads-attributed; HANDOFF §3 (30 Nov) notes early MP events may include
  tests. The timing fits the 5 Dec impression cut but causation is unproven.
- **Rank-lost climb on 2–4 Dec was a reclassification:** total impression share held at
  ~20–22%; only the budget-lost / rank-lost split moved. The change log for 30 Nov–5 Dec
  has no bid, budget or strategy change (negatives on 30 Nov, one keyword removed on 2 Dec,
  callout/image assets applied from recommendations on 3 and 5 Dec).
- Landing-page experience is `BELOW_AVERAGE` on 11 of the 18 keywords that have a quality
  score. 97% of clicks are mobile. `/harga-jasa-pindah-semarang` took 41 clicks / Rp176k
  with 0 conversions.
- CRM: of 5 ad-tagged leads since 26 Nov, 4 are `closed_lost` (price ×1, a competitor who
  quotes without asking for photos ×1, no response ×1, superseded by a re-entered lead ×1)
  and 1 is converted. 202 click refs since 5 Dec, 1 consumed — attribution is nearly blind
  until operators paste `[Ref: G-…]`.
- **10 Dec API session** (negatives and keyword final URLs) was not recorded at the time.

**Applied 21 Dec (script deleted; read-back verified):**

- Both broad keywords **paused** (not removed): `mover pindah rumah`,
  `jasa angkat barang pindahan`. Read-back: 32 phrase enabled, 2 broad paused.
- 4 phrase negatives: `grab`, `sewa`, `pick up`, `pickup` (90 campaign negatives now). None
  conflicts with an enabled keyword. `jasa angkut` was deliberately **not** added — it would
  also block `angkut barang pindahan` (~24% of disclosed spend).

**Not done:**

- `Clicks to call`, `Local actions - Directions`, `Other engagements`, `Website visits` are
  still `primary_for_goal = true`. They are Google-managed (`MUTATE_NOT_ALLOWED`); set them
  to Secondary in the Ads UI (Goals → Conversions → Summary). On Campaign #1 they are
  already non-biddable, so this only affects reporting and Google's warnings.
- Open recommendations (search-partners opt-in, display expansion, budget increase) are
  not dismissed — UI only.
- `generate_lead` (`SUBMIT_LEAD_FORM~WEBSITE`) is not biddable on Campaign #1. Irrelevant
  under Maximize clicks; enable it before ever moving to conversion bidding.

**Tradeoff recorded:** with broad off the campaign may under-deliver. The only phrase-only
baseline is 5–6 Dec (66–67 impressions/day, 9 and 12 clicks, Rp39.6k and Rp65.3k spend;
5 Dec was a partial day). Run `npm run ads:recheck` — it applies these rules: spend
<70% of budget for 3 days → add exact-match head terms, never re-enable broad; any enabled
broad or recommendation-added keyword → act; no leads in 10+ days → act. Check on **28 Dec**.
If one keyword is to be retried, `mover pindah rumah` is the cleaner test;
`jasa angkat barang pindahan` drew the most generic courier traffic.

### Update — 2026-12-05 (search account refined)

The 5 Dec intent re-check under-read the problem because it did not split by network.
`segments.ad_network_type` on the same 26 Nov–4 Dec window:

| Network | Impressions | Clicks | Spend | CTR |
|---|---|---|---|---|
| Google Search | 1,050 | 118 | Rp433,012 | 11.2% |
| Search partners | 1,592 | 16 | Rp15,402 | 1.0% |

Search partners were **58% of impressions and 0 leads**, and they were the source of the
bare `truck` term (732 impressions / 6 clicks). They also inflated the rank-lost share —
the “rank-lost climbed to 51.6% on 4 Dec” reading was partner auctions, not a bid problem.
On Google Search, disclosed spend was ~Rp175k of Rp433k on courier/rental/cargo intent
(`jasa angkut terdekat` alone 11 clicks / Rp33.6k). Broad match was the mechanism.

Applied to `4954180135` on 5 Dec (read-back verified: **32 enabled keywords, 0 broad,
73 campaign negatives**):

- Search partners **OFF** (`target_search_network = false`).
- Every broad keyword converted to **PHRASE** or removed — 21 converts, 11 removals
  (the `jasa angkut*` family, `pindah rumah`, `jasa pindah`, `pindah barang`,
  `jasa pindah barang`).
- 6 high-intent phrase keywords added: `jasa pindahan rumah semarang`,
  `pindah rumah semarang`, `jasa pindah kos`, `jasa pindahan kos`,
  `jasa pindah apartemen`, `harga jasa pindahan`.
- 39 negatives added (rental/courier spellings, competitor brands,
  primbon/hari-baik/DIY/how-to, `aplikasi`).
- 18 keyword final URLs now point at the matching service page
  (`/jasa-pindah-kantor-semarang`, `/jasa-pindah-apartemen-semarang`,
  `/jasa-pindah-kos-semarang`, `/jasa-pindah-antar-kota`,
  `/harga-jasa-pindah-semarang`, `/jasa-pindah-murah-semarang`).

Budget (Rp50k/day), bidding (Maximize clicks), and the GBP smart campaign are unchanged.
Read the first clean 3–5 days (8–10 Dec) before touching bids; expect impressions to fall
and CTR to rise. If spend sits below ~70% of budget for three days, add exact-match head
terms — do not turn broad back on.

**Measurement is live as of 5 Dec.** Migration 024 is applied and verified end to end: a
touch POST from `https://geserin.com` returned 200, wrote the `click_refs` row, and the
test row was deleted. The site side has been live since PR #16 (2 Dec). The next paid
landing writes a row on arrival, the WhatsApp message carries `[Ref: G-…]`, and the lead
form resolves it. Leads created before 2 Dec (the four on 1 Dec) are not retroactively
attributable — no click row exists for them.

### Update — 2026-11-30 (supersedes the 27 Nov numbers where they differ)

**Ads — 26–29 Nov, data through 29 Nov.** (Filtered `status = 'ENABLED'` is not
applied: paused campaigns keep their spend history.)

| Campaign | Impressions | Clicks | Cost | CTR | CPC | Leads |
|---|---|---|---|---|---|---|
| Campaign #1 (Search, `24555040720`) | 1,119 | 66 | Rp204,161 | 5.9% | Rp3,093 | 1 |
| Geserin GBP (Smart, `6780890500`) | 5,057 | 23 | Rp85,580 | 0.45% | Rp3,721 | 0 |
| **Total** | **6,176** | **89** | **Rp289,741** | | | **1** |

- The lead: 28 Nov 13:04, `/jasa-pindah-rumah-semarang#simulasi`,
  `source_section: cost_estimator_cta`, gclid + `gad_campaignid=24555040720`, and
  it reads back in Ads as `Geserin (web) generate_lead` = 1. **The chain is proven
  end to end.** The CRM row is still `new`.
- All conversions (migration 022): 16 search + 27 smart = 43. Search's 16 are the
  lead, 4 calls, 4 directions, 7 "other engagements".
- Impression share **16.4%**, **83.5% lost to budget**, 0.1% to rank. Volume is
  money-limited; never read low impressions as a rank problem.
- Search-term intent, 53% of spend disclosed: 50% courier/rental brands, 40%
  generic `jasa angkut` transport, **9% moving**. `jasa angkut barang` broad alone
  took 34 of 66 clicks and Rp102,686 with no lead — removed 30 Nov and re-added as
  phrase.
- **34 campaign negatives**, in two batches: 16 on 26 Nov (job seekers, DIY,
  rental, admin moves), 18 on 30 Nov (lalamove, jnt, jne, sicepat, anteraja, ninja
  xpress, paxel, gobox, baraka, indah cargo, qmove, `rental`, `sewa mobil`,
  `sewa pick up`, `pick up`, `delivery`, `kirim paket`, `jasa kirim`).
- **40 keywords**: 32 broad enabled, 6 phrase enabled, 2 broad removed. **All 66
  clicks came from broad.** `jasa pindah kantor`, `jasa pindahan kantor` and
  `jasa pindahan apartemen` have **never served an impression** — office and
  apartment are not demand yet, so splitting the ad group by them would create
  empty rooms.
- One ad group (`204859667240`), one RSA (`832759365557`), EXCELLENT, final URL
  always `/jasa-pindah-rumah-semarang`. Geo: Jakarta (province), Yogyakarta
  (province), Semarang (city), Surakarta (city).

**GA4 paid funnel, 25–29 Nov.** This is the part that was misread before 30 Nov.

| Step | Count |
|---|---|
| Clicks (Ads, search) | 66 |
| Sessions (`google / cpc`, `Campaign #1`) | 31 |
| Engaged sessions | 16 (52%) |
| `calculator_interact` | 6 events, 5 users |
| `form_start` | 5 |
| Leads | 1 |

- **43 further "paid" sessions were not paid traffic.** All 43 sit inside 13
  minutes: 25 Nov 23:07–23:40 and 26 Nov 00:01–00:03, one minute carrying 21 of
  them. 43/43 desktop Chrome, OS and city `(not set)`, 0 engaged, and the landing
  paths are prefixes — `/`, `/j`, `/ja`, `/jas`, `/jasa-p`, …, `/jasa-pindah-se`.
  That is someone typing `/jasa-pindah-rumah-semarang` into the address bar while a
  stale `_gcl_aw` was attached, so GA4 stamped each hit `google / cpc` with no
  campaign. It inflated "paid traffic" by 57% and produced the 404 landing-page
  rows.
- `generate_lead` fired 9 times and **every one landed in `Unassigned`**: the
  Measurement Protocol payload carried `client_id` but no `session_id`, so the
  conversion counted while no campaign, page or query owned it. Fixed 30 Nov (site
  PR #14, deployed) — see decision 3.

**Snapshot below: 2026-11-27.** Where the subsections that follow disagree with
the update above, the update wins.

### Site / search

- Sitemap: 17 URLs. Index status: **9 indexed** (homepage + all core service
  pages, crawled 25–26 Nov), 7 “Discovered – not indexed” (newest route pages),
  1 unknown (`/jasa-pindah-semarang-jakarta`).
- Homepage targets the head term: title “Jasa Pindah Semarang — …”, H1 “Jasa
  Pindah Semarang, Beres Tanpa Stres.”
- GSC data exists only from 21 Nov: 4 query-days, **32 impressions, 0 clicks**,
  all for the brand “geserin”. No target-term impressions yet.
- **The homepage contains no photographs** — only logo SVGs and `og-image.png`.
  Photos are being collected by the owner.

### Ads — launched 2026-11-26

| Campaign | Impressions | Clicks | Cost | Conversions |
|---|---|---|---|---|
| Campaign #1 (Search) | 88 | 10 | Rp53,483 | 0 |
| Geserin GBP (Smart) | 1,254 | 5 | Rp20,449 | 0 |
| **Total** | **1,342** | **15** | **Rp73,932** | **0** |

- Search campaign `24555040720` → ad group `204859667240` → final URL
  `/jasa-pindah-rumah-semarang`. Budget Rp50,000/day. Bidding **Maximize clicks**
  (`TARGET_SPEND`), campaign primary status `LEARNING` (normal in week one).
- 38 active keywords: **33 broad + 5 phrase**. Phrase: `jasa pindah semarang`,
  `jasa pindahan semarang`, `jasa pindah rumah semarang`, `jasa pindah rumah`,
  `jasa pindah kantor semarang`.
- 16 campaign negatives (job seekers, DIY, rental, courier, admin moves).
- **One keyword is `NOT_ELIGIBLE`:** `jasa pindah kantor semarang`, reason
  `AD_GROUP_CRITERION_RARELY_SERVED`. That is low search volume, not a defect;
  it was added minutes earlier. Re-check after 48 h before changing anything.
- Conversion actions in `4954180135`:
  - `Geserin (web) generate_lead` (7918856586) — primary, the real one.
  - `Lead form - Submit` (7917580241) — primary but **system-managed**. The API
    refuses to mutate it (`MUTATE_NOT_ALLOWED`); it is dormant with no lead-form
    asset. Leave it.
  - `manual_event_SUBMIT_LEAD_FORM` — secondary.
  - `purchase`, `qualify_lead`, `convert_lead` — hidden.

### Analytics

- 26 Nov sessions: Paid Search 32, Direct 22, Organic 5, Social 2, Referral 2,
  Cross-network 1, Unassigned 1.
- `generate_lead` is a GA4 key event and is imported into Ads.

### CRM

- 125 leads total, created 11 May – 25 Nov 2026.
- 42 in the 28-day window (30 Oct – 26 Nov). **0 created since the campaign
  started; 0 attributed.** No lead has carried a `[Ref: …]` source yet because
  the field shipped after the last lead.
- `lead_type` and `origin_channel` were dropped (migration 021): every row held
  `whatsapp`, intake hardcoded them, and nothing read them. `leads_with_customer`
  was recreated around the ALTER.

---

## 4. Decisions — do not re-litigate without new evidence

1. **Reviews come from the Places API (New)**, 7-day `revalidate`, `null` on
   failure. GBP is the canonical NAP. No `aggregateRating` JSON-LD.
2. **One English page**, `/en/movers-semarang`. It states the service is domestic
   only. No hreflang on Indonesian-only pages.
3. **`generate_lead` is sent server-side** to `/api/analytics/lead` via the
   Measurement Protocol. Client-side gtag batches and loses the event on the
   300 ms WhatsApp hand-off. Since 2026-11-30 (site PR #14) the payload also
   carries **`session_id`**, read with `gtag('get', …, 'session_id')` and cached:
   primed at init and again on the first `pointerdown` (once, capture, passive),
   never awaited. Without it, MP attaches the event to a client but to no session,
   and every lead lands in `Unassigned` — the conversion counts, the campaign does
   not. A missing id is omitted rather than guessed.
4. **Ads auth is a service account** (`ADS_SERVICE_ACCOUNT_KEY` falls back to
   `GSC_SERVICE_ACCOUNT_KEY`). It was read-only until 2026-11-27, when the owner
   granted Admin. The API customer id is a property of the **call**, not the
   process (`ADS_CUSTOMER_ID` is only a script default).
5. **Paused campaigns are still ingested** — the `campaign.status = 'ENABLED'`
   filter was deliberately dropped so spend history survives a pause.
6. **GA4 lags one day; GSC three.** Rates are sessions-weighted; days with no
   row are never plotted as zero.
7. **The funnel is coverage-gated at 90 %**, measured from each source's first
   date. Ratios return `null` + a reason instead of a number.
8. **Conversions are computed only inside a chain** (`search`, `site`,
   `business`). Chain boundaries are stated breaks, never arrows.
9. **Leads stage = CRM leads; `site_leads` = GA4 `generate_lead`**, shown as
   separate stages. They count different populations and are never joined.
10. **The advisor does not analyse.** It prioritises and phrases findings the
    dashboard computed; the response schema is pinned to the supplied signal
    types. It only advises on `spend_without_return` and `unattributed_leads`;
    `missing_data` is context.
11. **Business figures are never campaign results.** `campaignEra` prints the
    Ads start date under the KPI cards, and the advisor is told not to divide
    leads/jobs/revenue by spend. This exists because all 125 leads predate the
    campaign.
12. **Lead source is operator-entered** into `leads.attribution.source`
    (`google_ads`, `organic`, `meta`, `tiktok`, `referral`, `repeat`, `walkin`,
    `unknown`), merged into the blob the website wrote. An empty selection is a
    no-op, never a delete. Lead duplication deliberately does not copy it.
13. **The GBP smart campaign stays** (`6780890500`). The owner calls it an
    experiment to promote the Business Profile.
14. **Site prices are tokens** (`PROPERTY_PRICING`), never literals. This is a
    legal/accuracy constraint, not a style preference.
15. **Migration numbers shifted**: 018 GA4, 019 Ads, 020 `growth_insights`,
    021 drop lead fields. The plan’s 016/017 refer to an earlier draft.
16. **A hand-entered WhatsApp lead is attributed by a click ref.** The site writes
    one `click_refs` row per paid session (`POST /api/leads/touch`, on arrival and
    again on the CTA with the estimator phone), prints `[Ref: G-8FQ2XK9]` on the
    first line of the message, and the operator pastes it into the lead form. A
    site-created lead claims its own token from the intake payload. `consumed_by`
    makes a click claimable exactly once, so **unclaimed means "no lead of any
    kind"** — not "the operator forgot to paste".

---

## 5. Open work

### Owner (in progress)

- **Photographs.** The site has none. Highest conversion/trust impact.
- **Reviews.** No new Geserin reviews yet. Needed for the local pack and proof.

### Time-gated — nothing to build

- **Ads coverage** reaches 28 days around **2026-12-24**; before that the funnel’s
  search/site chains stay gated and Ads conclusions are unsupported.
- **GSC** needs 2–4 weeks of crawl before target terms show impressions.
- **First lead** was the end-to-end conversion test (site → Measurement Protocol →
  GA4 → Ads, 24–48 h lag). It passed on 28 Nov. What is still unproven is GA4-side
  attribution: the first lead *after* the 30 Nov `session_id` fix should carry a
  channel and landing page instead of `Unassigned`.

### Optional / parked

- **Unclaimed-clicks panel** (click → lead ratio, on the Ads tab). The data exists
  in `click_refs` from day one; the UI waits until there is more than a trickle.
  The manual lead form already exposes the underlying lookup by phone.
- **Weekly insights cron + insight history UI** (plan PR 8). Only worth doing
  once there is data to summarise. `growth_insights` already stores every
  generation, so history is partly solved.
- **Ads refinement** after 3–5 days of search terms: tighten broad
  `pindah rumah` / `jasa pindah` if they leak past the negatives.
- **indo-mover.com** left alone by the owner’s decision. It is still live and
  still the domain Google has history for. If it is later retired, a path-mapped
  301 to geserin.com consolidates authority — but that is the owner’s call.
- **Console hygiene** (owner, browser only): delete the old OAuth client in
  project `264092734246`; retire SA `gsc-869@indo-mover.iam.gserviceaccount.com`;
  delete the old leaked Places key; revoke the Supabase session token that was
  pasted into chat.

---

## 6. Runbook

```bash
# Daily sync (Vercel cron, 01:00 UTC = 08:00 Jakarta)
#   GET /api/cron/seo-sync   — chains GSC → GA4 → Ads, bearer CRON_SECRET
#   vercel.json; 60 s cap; emits skipped_budget instead of dying mid-run.

# Backfills (local, service-role key in .env.local)
npm run seo:backfill
npm run ga4:backfill
npm run ads:backfill

# Read-only Ads inspection: search terms, keywords, impression share
npm run ads:inspect -- --from=2026-12-05 --to=2026-12-21

# Post-change recheck vs the 7–20 Dec baseline; exit 1 if any rule says "act"
npm run ads:recheck

# Index status for every sitemap URL (URL Inspection API)
npm run seo:inspect
npm run seo:inspect -- --json

# Totals check against the Google UIs
npm run analytics:report

# Deploy: merge to main → Vercel. Env changes need an explicit redeploy.
vercel ls geserin-ops --yes
vercel logs <deployment-url>
```

Migrations are applied **by hand** in the Supabase SQL editor — there is no
`DATABASE_URL` and `supabase migration list` targets local Docker only. Apply new
files in order; never re-run 001–015.

---

## 7. Traps

- **Ads v26 refuses `ConversionAction.status` mutations** (400, “error code is
  not in this version”). Use `primary_for_goal` with
  `updateMask: "primary_for_goal"`. `LEAD_FORM_SUBMIT` actions are system-managed
  and cannot be mutated at all.
- **`metrics.conversions` is 0 on this account, by configuration.**
  `conversion_action.include_in_conversions_metric` is `false` for every action
  and the API rejects mutating it (“field attempted to be mutated is immutable”),
  so the Conversions column can only be changed in the Ads UI. The dashboard
  therefore stores and reports `metrics.all_conversions` (migration 022); the
  primary figure stays in its own column so neither definition is redefined.
  The advisor and `spendWithoutReturn` read all conversions for the same
  reason — otherwise the signal fires on every period.
- **`sessionDefaultChannelGroup = 'Paid Search'` does not mean paid sessions.**
  Any hit with a stale `_gcl_aw` cookie is stamped `google / cpc`, including
  address-bar typing: 43 of the 74 "paid" sessions on 25–29 Nov were one person
  prefix-typing `/jasa-pindah-rumah-semarang` on 25–26 Nov — all desktop Chrome,
  city `(not set)`, 0 engaged, 21 hits in one minute. Always read paid traffic by
  `sessionCampaignName`, and treat `(not set)` as suspect before concluding
  anything about a campaign or a landing page.
- **A Measurement Protocol event without `session_id` is unattributable.** It is
  counted, key-event-imported into Ads via the gclid, and filed under
  `Unassigned` — which is why the GA4 funnel was unreadable until site PR #14.
  When a lead looks missing from a campaign report, check the payload before
  checking the sync.
- **`[Ref: GADS]` proves a paid click, not a campaign.** It is generated only when
  `gclid` exists or `utm_source` contains google, and it never names the click
  behind the conversation. Never infer a campaign from geography or timing, and
  leave the source `unknown` rather than `organic` when the tag is missing —
  customers edit the message before sending, so a deleted tag is not evidence of
  organic traffic.
- **`AD_GROUP_CRITERION_RARELY_SERVED` is not an error.** It means low volume.
  Do not “fix” it by raising bids under Maximize clicks.
- **`leads_with_customer` is `SELECT l.*`.** Any column change on `leads` must
  drop and recreate the view, or the ALTER fails. No `CASCADE`.
- **`vercel env pull` returns redacted placeholders** for Secret-type vars; read
  the real value from the dashboard or use `vercel env update -y` with stdin.
- **`gh pr merge` intermittently fails via GraphQL**; use
  `gh api -X PUT …/pulls/N/merge`.
- **CI catches duplicate i18n keys** that a targeted `biome check` misses. Run
  `biome check .` before pushing.
- **`todayInJakarta()`** (`src/lib/utils.ts`) is the only “today”. Server time is
  not the business day.
- **`ops.indo-mover.com` must keep resolving** for `/verify/<token>` links baked
  into issued PDFs and calendar events. Do not delete that project until the
  hostname moves and verification is proven.
- **The dashboard is served at `dashboard.geserin.com`.** `ops.geserin.com` does
  not resolve and is not needed; `ops.indo-mover.com` is the only legacy hostname
  that must stay alive (for `/verify`).
- **The cron route is still named `seo-sync`** even though it chains three
  sources. Renaming is deferred until runtime approaches the 60 s cap.
- **The site repo is a different checkout.** Site copy/pricing rules live there;
  do not edit its files from the ops session.

---

## 8. Next actions, in order

| When | Action |
|---|---|
| Now | Owner: photos + review requests |
| Now | Apply migration 024 (`click_refs`), then paste the `[Ref: G-…]` token for every ad chat; no token → look up by phone, else `unknown` |
| 2026-11-30 → 12-01 | Check Ads search terms; re-check `jasa pindah kantor semarang` eligibility; confirm the first lead appears in GA4 and then Ads |
| 2026-12-01 | `npm run seo:inspect` again — the 7 discovered pages should index |
| ~2026-12-24 | Ads coverage reaches 28 days; read the funnel for the first time |
| 2026-12-28 | `npm run ads:recheck`; set the four local-action goals to Secondary and dismiss open recommendations in the Ads UI |
| When data justifies it | Weekly insights cron (plan PR 8) |
| Anytime | Console hygiene + indo-mover decision |

---

## 9. File map

| Concern | File |
|---|---|
| Coverage gate, chains, ratios | `src/lib/growth/funnel.ts` |
| Overview assembly, `campaignEra`, advisor context | `src/lib/growth/overview.ts` |
| Signal rules + `ADVISORY_SIGNAL_TYPES` | `src/lib/growth/signals.ts` |
| Snapshot (GSC/GA4/Ads/leads/jobs) | `src/lib/growth/queries.ts` |
| Advisor (grounded, schema-pinned) | `src/lib/ai/advisor.ts` |
| Overview page + action + components | `src/app/(dashboard)/growth/overview/` |
| Stored insights | `src/lib/growth/insights.ts`, migration 020 |
| Ads client/sync/normalize | `src/lib/google-ads/` |
| GA4 client/sync/normalize | `src/lib/ga4/` |
| GSC client/sync/normalize | `src/lib/search-console/` |
| Lead source helpers | `src/lib/leadSource.ts` |
| Intake contract | `src/lib/lead-intake.ts`, `src/app/api/leads/intake/route.ts` |
| Migrations | `supabase/migrations/018…021` |
| Site tracking + WhatsApp ref | site repo `src/lib/tracking.ts`, `src/lib/lead-intake.ts` |

---

## 10. Session log (this round)

| Repo PR | What |
|---|---|
| ops #22 | Lead Source field on all three capture forms; `leads.attribution.source` |
| ops #23 | Campaign-era note + advisor guard (pre-campaign figures ≠ campaign results) |
| ops #24 | Kit `Select` draws its own chevron; focus ring no longer touches it |
| ops #25 | Drop `lead_type` / `origin_channel` + migration 021, recreate the view |
| ops (data) | 13 keywords added to `seo_target_keywords`, all 18 mapped to pages |
| ads (account) | 5 phrase keywords, 3 broad twins removed, 16 negatives, dead conversion demoted |
| ops #27 | Shared refresh button + `RefreshResult` contract on SEO / Analytics / Ads |
| ops #28 | `metrics.all_conversions` (migration 022) + `npm run ads:inspect` |
| ops #29 | Ad-sourced text no longer overflows the lead/job move-detail cards |
| site #14 | `generate_lead` MP payload carries `session_id`; leads stop landing in `Unassigned` |
| ops #33 | Click refs: `click_refs` (migration 024) + `/api/leads/touch`, lead-form resolver and phone lookup, intake claims the token |
| site #16 | WhatsApp message carries `[Ref: G-…]` on the first line; the click record is posted on arrival and again on the CTA |
| ads (account, 30 Nov) | 18 more negatives (courier brands, rental, delivery); `jasa angkut barang` broad → phrase |
| ads (account, 30 Nov) | Smart campaign kept; verdict deferred to 10 Dec (owner's GBP experiment) |
| ads (account, 5 Dec) | Search partners off; all broads → phrase; 11 waste keywords removed; 39 negatives; 6 high-intent terms; 18 keyword final URLs |
| ads (account, 21 Dec) | Both broad keywords paused (they came from a 7 Dec Google recommendation); phrase negatives `grab`/`sewa`/`pick up`/`pickup` added |
| ops (21 Dec) | `npm run ads:recheck` (`scripts/recheck-ads.ts`, rules in `src/lib/google-ads/recheck.ts`) |
| site (main, PR #16, merged 2 Dec) | Click-ref code is live and deployed. Migration 024 applied and verified with a real touch POST; the prepared cherry-pick branch was redundant and was closed (#17). |
