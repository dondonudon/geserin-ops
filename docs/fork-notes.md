# Fork notes — from `im-ops` to `geserin-ops`

This repo is a rebranded fork of [im-ops](https://github.com/dondonudon/im-ops),
the internal ops platform built for Indo Mover. Geserin runs the same business
(jasa pindahan, Semarang), so the domain model transfers almost unchanged.

This file records what was changed mechanically, what was added, and what still
needs a human decision. It exists so nobody has to diff two repos to find out.

## Changed

| Area | Before | After |
|---|---|---|
| App name | IM Ops / IM Operations | Geserin Ops / Geserin Operations |
| Company references | Indo Mover | Geserin |
| Public site measured by Growth › SEO | `sc-domain:indo-mover.com` | `sc-domain:geserin.com` |
| Locale cookie | `imops-locale` | `geserin-locale` |
| Window events (`new-lead`, `open-search`, `nav-start`) | `imops:*` | `geserin:*` |
| Primary colour token | cobalt `#2563eb` | emerald `#047857` (light) / `#10b981` (dark) |
| Brand scale | cobalt ramp | emerald ramp |
| PWA theme colour | `#0ea5e9` | `#047857` |
| Package name | `im-ops-scaffold` | `geserin-ops` |
| Deployment target | `ops.indo-mover.com` | `dashboard.geserin.com` |
| Git history | inherited | fresh, single initial commit |

### The one design-system change

In the fork the brand hue is emerald — which is also the `success` colour. Left
alone, an `info` status ("new lead", "proposal sent") would have rendered in the
brand green and read as `positive` ("converted", "paid"). So `info` was given its
own token (`--info`, sky blue) and `Badge`/`Stat` point at it. Brand green now
means *action*; green in a status pill only ever means *success*.

## Added

- **`POST /api/leads/intake`** — public lead intake from geserin.com, plus
  migration `016` (`leads.intake_source`, `leads.attribution`). See
  [website-lead-intake.md](website-lead-intake.md).
- The landing page grew two optional fields (name + WhatsApp number) and a
  fire-and-forget hand-off to this endpoint; see the `geserin` repo's
  `src/lib/lead-intake.ts`. Without a contact the WhatsApp flow is unchanged.

## Shared database

**Decision (2026-11-21): Indo Mover is being decommissioned and Geserin is its
successor on the same Supabase project.** This is a succession, not two brands
sharing infrastructure: the rows stay, the brand, documents and marketing change.
The table below lists what that means — they are accepted consequences, not defects
to fix.

See [indo-mover-decommission.md](indo-mover-decommission.md) for the runbook,
including the one thing that genuinely loses value if done wrong: the
`ops.indo-mover.com` hostname must keep resolving, because issued PDFs have
`/verify/<token>` links baked into their QR codes.

| Area | Consequence |
|---|---|
| Row access | Every table's RLS policy is `FOR ALL TO authenticated USING (true)`. Any Google account that can sign into either dashboard reads and writes **all** rows. |
| Auth users | Shared `auth.users`. One login works on both dashboards. |
| Pipeline | `customers`, `leads`, `jobs`, `proposals`, `invoices` have **no brand column**. Both dashboards list the same book of business, which is the point. |
| Document identity | `system_settings` holds one value per key, so `company_name`, logo, tagline, signature, `company_city` and the **invoice bank account** are global — one set of documents, stamped identically from either dashboard. Note the split: the *UI* is Geserin-branded, the *documents* are not brand-scoped. |
| Public verification | `verify_document_by_token` (granted to `anon`) resolves the company name from that same global setting, so both brands' verification pages show one name. |
| Numbering | Proposal/invoice/job numbers come from shared sequences and interleave across brands. |
| Growth › SEO | `seo_properties` supports many sites and the cron syncs all active ones. The dashboard picks the property named by `GSC_SITE_URL` (see `pickActiveProperty`); set it per deployment. |
| Google Calendar | `gcal_calendar_id` is a single global setting, so both brands push into one calendar. |
| Pricing | Cost rates, margin tiers and buffers are global — correct, because it is one cost structure. |

If this ever changes — separate books per brand — the path is a `brand` column on
`leads` (jobs/proposals/invoices inherit through it) plus brand-scoped settings read
per deployment. That must happen **before** data accumulates, because rows entered
while both brands shared a pipeline carry no tag to back-fill from.

## Still needs a human

- **Legal pages.** `src/app/privacy/page.tsx` and `src/app/terms/page.tsx` were
  rebranded textually. The substance (data controller, retention obligations,
  tax-record claims) has **not** been reviewed for the Geserin entity — have it
  reviewed before the dashboard goes public.
- **Inherited docs.** `docs/seo-dashboard-plan.md`, `docs/diagrams.md` and
  `docs/rbac-plan.md` were renamed mechanically. They describe Indo Mover's GSC
  property, Ads account and marketing-site repo — treat their checklists as
  history, not as current state. (`docs/growth/dashboard-plan.md` has since been
  delivered and marked complete; the stale `growth-phase0-setup.md` was deleted
  on 2026-11-27 and is superseded by `docs/growth/HANDOFF.md`.)
- **Growth › SEO property switch — done 2026-11-22.** `sc-domain:geserin.com` is
  the active property (row `a61dbfa7`), `sc-domain:indo-mover.com` is inactive, the
  five Semarang target keywords were copied across, and `GSC_SITE_URL` is set on
  the Geserin deployment. The 3,107 historical `seo_query_daily` rows stay attached
  to the inactive Indo Mover property — nothing was moved or deleted.
  Still outstanding: paste `GSC_SERVICE_ACCOUNT_KEY` into this deployment and add
  `gsc-869@indo-mover.iam.gserviceaccount.com` as a **user inside Search Console**
  (read-only is enough) on the new property. Until then the SEO page renders empty
  and the nightly cron records a failed run.
- **Two crons now sync the same property.** Both deployments call
  `runScheduledSync`, which enumerates *all active* properties; with Indo Mover
  inactive, the old im-ops cron now targets the Geserin property too. The sync has a
  conflict guard so the second one records `skipped` rather than double-writing, but
  it is still redundant work — remove im-ops' cron (or its `CRON_SECRET`) at
  decommission.
- **Document identity is a single setting, and it moves once.** Every PDF prints
  `company_name`, `company_logo_url`, the signature block, `company_city` and
  `invoice_bank_account_number`. During the cutover these change from Indo Mover to
  Geserin — see [indo-mover-decommission.md](indo-mover-decommission.md) § 4. The app
  UI brand is independent of it.
- **Pricing is shared by design.** `system_settings` holds the one live set of rates
  (crew day rate, vehicle rates, margin tiers) — correct for a single cost structure.
- **Google Calendar is a single calendar by design.** `gcal_calendar_id` is global,
  so both brands' surveys and jobs land in the same calendar.
- **Maps** needs a new API key bound to a Geserin Cloud project
  (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`), independent of the database.
- **`CLAUDE.md`** — the agent handover was rebranded, but its sections on
  deployment topology and integrations still describe the Indo Mover setup.
