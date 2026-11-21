# Geserin Ops

Internal operational platform for Geserin's moving/logistics business. Captures leads from first contact, runs them through estimation and proposal negotiation, converts approved proposals into scheduled jobs, tracks expenses + live profit during execution, and closes the loop with invoicing and payments.

Built around workflows, not modules.

> **Fork note.** This repo started as a copy of `im-ops` (Indo Mover's ops platform)
> and became the successor deployment when Indo Mover is decommissioned: same
> Supabase project, same rows, Geserin brand. See
> [docs/fork-notes.md](docs/fork-notes.md) for what changed and
> [docs/indo-mover-decommission.md](docs/indo-mover-decommission.md) for the
> cutover runbook — **read the runbook before deleting the old domain or project**.

## Stack

| Layer        | Choice |
|--------------|--------|
| Framework    | Next.js 14 (App Router) + React 18 + TypeScript |
| Styling      | Tailwind CSS + custom brand tokens, dark mode via `class` strategy |
| Backend / DB | Supabase (PostgreSQL, Auth, Storage, Realtime) |
| Auth         | Supabase Auth — Google OAuth only |
| PDF          | `@react-pdf/renderer` (client-side proposal + invoice PDFs) |
| Calendar     | Google Calendar API push (one-way sync) |
| State        | Zustand + React Server Components |
| i18n         | `next-intl` — Indonesian (default) + English, locale toggled from TopBar |
| PWA          | `next-pwa` (configured in `package.json`; runtime wiring pending) |

## Quick start

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create `.env.local` from the example and fill in the values:
   ```bash
   cp .env.local.example .env.local
   ```

   Required:
   - `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase anon key

   Optional (Google Calendar push sync):
   - `GCAL_SERVICE_ACCOUNT_KEY` — full contents of the service account JSON key file (single line)
   - Plus `gcal_calendar_id` in the `system_settings` table; the calendar must be shared with the service account email

   Optional (Google Maps location input on lead forms):
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` — Maps JavaScript API key; input degrades gracefully without it

   Optional (Growth › SEO — Google Search Console dashboard):
   - `GSC_SERVICE_ACCOUNT_KEY` — read-only GSC service account JSON (single line)
   - `GSC_SITE_URL` — the property this deployment reports on, e.g.
     `sc-domain:geserin.com`. The database holds one row per measured site, so on a
     shared database this is what selects **your** property instead of whichever
     was created first.
   - `SUPABASE_SERVICE_ROLE_KEY` — **server-only**; the SEO sync **and the website lead-intake route** use it to bypass RLS. Never expose to the client.
   - `CRON_SECRET` — bearer secret for the daily Vercel cron (`/api/cron/seo-sync`)

   Optional (website lead intake from geserin.com):
   - `LEAD_INTAKE_ORIGINS` — comma-separated origins allowed to POST to
     `/api/leads/intake`. Defaults to `https://geserin.com,https://www.geserin.com`;
     `http://localhost:3000` is added automatically outside production.

3. Apply the schema. **Geserin Ops and IM Ops share one Supabase project**, so the
   live database already has migrations `001`–`015` applied. Only `016`
   (`website lead intake`) is new — apply that one file. Re-running `001`–`015`
   against the live database is unnecessary and will rewrite the SEO property
   seed. See [docs/fork-notes.md](docs/fork-notes.md#shared-database) for what a
   shared database means for two brands.

4. In Supabase Auth, enable the **Google** provider and add `http://localhost:3001/auth/callback` and `https://dashboard.geserin.com/auth/callback` as redirect URLs.

5. Run the dev server:
   ```bash
   npm run dev
   ```

   Open [http://localhost:3001](http://localhost:3001).

## Scripts

| Command              | What it does |
|----------------------|--------------|
| `npm run dev`        | Next.js dev server on :3001 |
| `npm run build`      | Production build |
| `npm run start`      | Run the production build |
| `npm run lint`       | ESLint via `next lint` (Next.js-specific rules) |
| `npm run format`     | Biome — format all files in-place |
| `npm run check`      | Biome — report format + lint issues (read-only) |
| `npm run check:fix`  | Biome — fix all auto-fixable issues in-place |
| `npm test`           | Vitest — run unit tests |
| `npm run test:watch` | Vitest — watch mode |
| `npm run test:coverage` | Vitest — run with coverage report |
| `npm run seo:backfill -- --start=YYYY-MM-DD --end=YYYY-MM-DD` | Backfill historical Search Console data (needs `tsx` + SEO env; `--force` to redo months) |
| `npm run storage:reencode [-- --apply] [--limit=N] [--sample=N]` | Re-encode mislabelled PNGs in storage to real WebP (dry-run by default; backs up originals locally) |

Biome (`biome.json`) owns formatting and general linting. `next lint` is kept alongside it for Next.js-specific rules (Image, Link, a11y helpers) that Biome doesn't cover.

## Routes

> UI/UX is organized around a workflow nav split into two tiers — an **Operations** group (Today · Pipeline · Jobs · Calendar · Money · Directory) and, below a divider, the low-frequency Growth · Settings — with sub-tabs grouping the underlying routes. Routes stay backward-compatible (the URLs below still resolve).

```
/login                          Google OAuth entry
/verify/[token]                 Public eSign verification (no auth required)
/today                          Operator triage cockpit (replaces /dashboard, which redirects here)

/pipeline                       Deal funnel board (drag-to-advance) — groups Leads + Proposals

/leads                          List of all leads
/leads/new                      Create lead  (also: global Quick-Lead modal via the "+ New lead" button)
/leads/[id]                     Deal hub — lifecycle timeline + status-driven action panel
/leads/[id]/edit

/surveys/[id]                   Survey detail + media upload

/estimations/new?proposal_id=…  Estimation form + live breakdown

/proposals                      Proposal list
/proposals/[id]                 Detail + negotiation history + actions

/jobs                           Job list / Board view toggle (?view=board)
/jobs/[id]                      Job hub (overview, assignments, expenses, timeline, invoice)
/jobs/[id]/edit
/jobs/[id]/assignments          Crew + fleet assignment
/jobs/[id]/expenses             Mobile-optimized quick expense entry

/calendar                       FullCalendar — surveys + jobs

/money                          "Where's the cash" hub — AR aging, payments, invoice breakdown

/customers                      Customer list   (Directory tab)
/customers/[id]                 Customer history (leads, jobs)
/customers/[id]/edit
/customers/new

/fleet  /fleet/[id]  /fleet/[id]/edit  /fleet/new   (Directory tab — formerly "vendors")
/crew   /crew/[id]   /crew/[id]/edit   /crew/new     (Directory tab)

/invoices                       Invoice list   (Money tab)
/invoices/[id]                  Detail + payment recording + PDF download

/reports                        Sales / operational / financial summary   (Money tab)

/growth                         Redirects to /growth/seo   (Growth tab)
/growth/seo                     Search Console SEO dashboard (KPIs, keywords, trends, opportunities)

/settings                       system_settings editor (pricing, margins, etc.)
```

## Repo layout

```
src/
├── app/
│   ├── (dashboard)/            All authenticated routes
│   ├── auth/callback/          Supabase OAuth callback handler
│   ├── login/                  Public login page
│   ├── layout.tsx              Root layout + dark-mode bootstrap
│   └── globals.css             Tailwind layers + brand tokens
├── components/
│   ├── calendar/               FullCalendar + mobile variant
│   ├── crew/  customers/  fleet/
│   ├── dashboard/
│   ├── estimation/             EstimationForm
│   ├── invoices/               InvoicePDF, PaymentsPanel, GenerateInvoiceButton
│   ├── jobs/                   ExpensePanel, AssignmentsPanel
│   ├── layout/                 Sidebar, TopBar, ThemeToggle, BottomNav (mobile), DashboardShell
│   ├── leads/                  LeadActionPanel, LeadPhotoGallery
│   ├── proposals/              ProposalPDF, NegotiationHistory, ProposalActionPanel
│   ├── settings/
│   ├── shared/                 StatusChip, WhatsAppButton, PhotoLightbox, LocationInput, GCalRetryButton
│   ├── surveys/                SurveyDetailClient
│   └── ui/                     Design system kit — Button, Card, Badge, Table, Form, Field,
│                               EmptyState, Money, Stat, PageHeader, Pagination, MonthPicker…
├── lib/
│   ├── estimation/engine.ts    Cost + suggested price calculation
│   ├── gcal/sync.ts            Google Calendar push (never blocks core ops)
│   ├── pdfSettings.ts          PDF document defaults
│   ├── supabase/               client.ts, server.ts, types.ts
│   └── utils.ts                formatRupiah, formatDate, resizeImage…
└── middleware.ts               Auth gate

supabase/migrations/            numbered SQL migrations (run in numeric order)
```

## Workflow overview

```
Lead Intake  →  Survey (optional)  →  Estimation  →  Proposal
                                                       │
                          ┌────── Negotiate ──────────┘
                          │
                      Approved
                          │
                          ▼
                  Convert to Job
                          │
            ┌─────────────┼─────────────┐
            ▼             ▼             ▼
        Schedule     Assign Crew    Push to
        (move_date)  + Fleet         Google Calendar
                          │
                          ▼
                   Execute the move
                   - Log expenses (mobile)
                   - Live profit panel
                   - Timeline events
                          │
                          ▼
                  Complete → Generate Invoice → Record Payments → Close
```

## Data model — key invariants

- **Lead status mirrors reality.** `converted` ⇔ a job exists; `proposal_sent` ⇔ at least one non-terminal proposal.
- **Proposal locks on approval.** `final_price`, `proposal_number`, and the estimation snapshot become immutable.
- **Job revenue is locked at conversion.** Copied from `proposal.final_price` — subsequent proposal edits don't move it.
- **One job per proposal** (unique constraint on `jobs.proposal_id`).
- **Estimations store a `settings_snapshot`** so historical pricing stays explainable even after `system_settings` changes.
- **Invoice status starts at `sent`.** Invoices are generated and sent externally (PDF download → email), so there is no `draft` state. Lifecycle: `sent` → `partially_paid` / `paid` / `overdue` / `cancelled`. Status is auto-updated by the `update_invoice_status` trigger when payments are recorded.
- **Calendar failures never block core ops.** `lib/gcal/sync.ts` returns `null` on failure; the record is created without a `gcal_event_id`.

## Integrations

- **geserin.com lead intake** — `POST /api/leads/intake` receives the estimator snapshot from the public landing page when a visitor leaves a name + WhatsApp number, creates (or matches) the customer and opens a `new` lead with `intake_source = 'website'`. The landing page sends it with `fetch(keepalive: true)` immediately before the WhatsApp hand-off, so the lead survives the app switch. The route is public, so it enforces its own origin allow-list (`LEAD_INTAKE_ORIGINS`), a per-instance rate limit and a 2-minute phone de-dupe. Because both dashboards share one database, `NEXT_PUBLIC_DASHBOARD_URL` may point at either deployment and the lead lands in the same book. Design notes: [docs/website-lead-intake.md](docs/website-lead-intake.md).
- **Google Calendar** — one-way push for surveys + jobs (color-coded). Auth via a service account key (`GCAL_SERVICE_ACCOUNT_KEY`) — no token expiry. Editing or deleting in GCal does not sync back; Geserin Ops is the operational truth.
- **Google Search Console** — internal SEO analytics at `/growth/seo`: KPI cards, target-keyword tracking, position trend chart, top queries/pages, and opportunity signals. Read-only service account; a daily Vercel cron (`vercel.json`) plus a local backfill (`npm run seo:backfill`) populate the `seo_*` tables. Requires migrations `003`/`004`. Design + as-built notes: `docs/seo-dashboard-plan.md`.
- **WhatsApp** — deeplinks only (`wa.me/…?text=…`). No WhatsApp Business API. The operator taps a button, the OS opens WhatsApp with a pre-filled message, and the operator sends it from their own account.
- **PDF** — `@react-pdf/renderer` for both proposals and invoices. Generated client-side, uploaded to Supabase Storage, URL persisted on the record.
- **Storage buckets** — `lead-photos`, `survey-media`, `proposals`, `invoices`, `job-media`, `receipts` (all behind RLS; `invoices` and `proposals` are private).

## Conventions

- Server Components by default; `"use client"` only where interaction or browser APIs are needed.
- Currency stored as `BIGINT` (IDR, no decimals). Formatted via `formatRupiah` in `lib/utils.ts`.
- Images resized client-side to ≤1600px before upload via `resizeImage` in `lib/utils.ts` — returns `{ blob, ext, contentType }` (WebP when supported, JPEG fallback, PNG last resort). Never hardcode `.webp` from its output.
- Status badges go through the `toneFor(entity, status)` helper in `components/ui/status.ts` — single source of truth mapping every domain status to a semantic `Tone`.
- All tables have RLS enabled; the single-org policy grants full access to any authenticated user.

## Known gaps vs. spec

These are tracked but not yet implemented:

- Payments attach to leaf invoices only (termin children, or the master when no termin split exists); down payments before any invoice is issued aren't supported.
- `/estimations/[id]` (edit existing estimation) — only the `new` route exists.
- `next-pwa` is installed but the service worker + offline expense queue aren't wired.
- Reports are minimal — missing avg discount, lost-reason breakdown, AR aging, fleet/crew utilization.
