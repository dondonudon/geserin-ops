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

## Still needs a human

- **Legal pages.** `src/app/privacy/page.tsx` and `src/app/terms/page.tsx` were
  rebranded textually. The substance (data controller, retention obligations,
  tax-record claims) has **not** been reviewed for the Geserin entity — have it
  reviewed before the dashboard goes public.
- **Inherited docs.** `docs/seo-dashboard-plan.md`, `docs/growth-dashboard-plan.md`,
  `docs/growth-phase0-setup.md`, `docs/diagrams.md` and `docs/rbac-plan.md` were
  renamed mechanically. They describe Indo Mover's GSC property, Ads account and
  marketing-site repo — treat their checklists as history, not as current state.
  Nothing in them has been re-verified against Geserin's accounts.
- **GSC still says "verified".** `docs/seo-dashboard-plan.md` §16 was written
  against Indo Mover's property. Geserin needs its own read-only service account
  granted access to `sc-domain:geserin.com` before Growth › SEO will return data.
- **Pricing defaults.** `system_settings` seeds Indo Mover's rates (crew day rate,
  vehicle rates, margin tiers). Review them under Settings against Geserin's real
  cost structure before quoting.
- **Google Calendar + Maps.** Both need new service accounts / API keys bound to
  the Geserin projects.
- **`CLAUDE.md`** — the agent handover was rebranded, but its sections on
  deployment topology and integrations still describe the Indo Mover setup.
