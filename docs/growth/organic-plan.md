# Organic growth plan — geserin.com

**Status:** revised 5 Dec 2026 after owner decisions; review baseline corrected after the GBP audit
**Window:** 8 Dec 2026 – 8 Mar 2027 (90 days), with a 6–12 month horizon
**Scope:** organic search, local pack, answer engines. Ads stay as the bridge; this plan does not touch the Ads account.

**Progress (5 Dec):** the coverage batch is merged as PR #19 — packing page, five area pages, five guides, homepage route grid, and the meta/price fixes. The remaining work is trust, indexing, and links, not more service-page variants.
**Progress (6 Dec):** 14 target keywords are live in `seo_target_keywords` (12 inserted, 2 already present). The execution kits are [trust-kit.md](./trust-kit.md) and [authority-kit.md](./authority-kit.md).

## 0. The one-paragraph version

Geserin.com does not have a content problem. It has 17 pages at 1,430–1,959 words, 11–15 H2s each, FAQ + Service + MovingCompany schema, clean canonicals, and 14 of 17 sitemap URLs indexed. It has a **trust, index, measurement, and authority problem**: the domain is weeks old, the GBP already has 20 reviews at 5.0 and the site renders them, but there is no case-study/job-photo library yet, 27 of 31 leads since 1 Nov have no recorded source, and the old marketing domain `indo-mover.com` stays live under a different owner — there is **no 301**. The new domain must earn its own authority from zero. The fastest levers are GBP/photos, review velocity, fixing index coverage, and building the pages the old site proved demand for (packing, Bali, nearby areas). Do not wait for the old domain; do not mass-produce more “jasa pindah” pag…

## 1. Where it stands (evidence, not vibes)

| Area | Current state | Implication |
|---|---|---|
| Index coverage | 14/17 sitemap URLs indexed. `jasa-pindah-semarang-jogja` and `...-malang` are “Discovered – currently not indexed”. Apex `/en` is **unknown to Google**; `www.geserin.com/en` is indexed but 308-redirects to apex. | Crawl/index work, not a content rewrite. |
| Search visibility | GSC since 1 Nov: 44 brand impressions, 1 click. `jasa pindah semarang` 2 impr at pos 9.5; `jasa pindahan rumah semarang` 3 impr at pos 49.7; `jasa pindah kos` 3 impr at pos 51.3. Most non-brand impressions are English “movers near me” queries — likely outside Indonesia; confirm with the country filter. | Early signal only. No money term has a stable page-one presence yet; the 9.5 is two impressions. |
| Organic traffic | 8 organic sessions in the last 14 days (GA4 `google/organic`), 0 conversions. | Ads are currently the only acquisition channel. Organic is a build, not a switch. |
| Lead attribution | Since 1 Nov: 2 `google_ads`, 27 no source, 1 `website`, 1 unknown. | Organic ROI cannot be measured until the 27 are source-tagged. |
| Content | 17 pages, 1,430–1,959 words, 11–15 H2s, 2 images/page, FAQ + Service + MovingCompany schema, apex canonicals, hreflang on `/` and `/en`. | Strong foundation. Do not rebuild it. |
| Local trust | GBP linked (`cid=1286253831957360803`): **20 reviews, 5.0**, latest this week. The homepage's `ReviewsSection` already renders the live 5.0/20 summary and the three newest Google reviews; Instagram linked. No case-study/job-photo library yet. | The review base is an asset; the gap is review velocity, GBP photos/posts/Q&A, and case studies — not starting from zero. |
| Predecessor | `indo-mover.com` stays live under a different owner; only `im-ops` is decommissioned. **No 301.** Its historical GSC rows are demand evidence (`jasa packing semarang` pos 2.9, `jasa packing kayu semarang` pos 1.1, `jasa pindahan bali` pos 1.5), not equity to transfer. | Build authority from zero. Plan for 6–12 months, not 6–9. |
| English pages | `/en` is 1,863 words; `/en/movers-semarang` is 1,858. Titles and H1s target the same “movers Semarang” intent. | Cannibalization risk. Differentiate; consolidation is optional, not required. |
| Metadata | 3 descriptions exceed 160 chars: `/harga-jasa-pindah-semarang` 230, `/tentang` 197, `/en/movers-semarang` 174. | SERP truncation on the highest-intent price page. |
| Service areas | Schema claims Semarang, Ungaran, Salatiga, Surakarta, Yogyakarta, Jawa Tengah. Owner approved Magelang, Kendal, Demak too. | Add them to `areaServed`; publish pages only with real proof. |

The predecessor numbers above are from a 1,000-row sample of the retired property’s GSC rows; treat them as direction, not a complete ledger. The new property’s numbers are complete for the period.

## 2. Strategy: three moats, in order

1. **Trust** — reviews, photos, GBP, NAP, citations. This is what wins the local pack and converts the click.
2. **Authority** — earn real links, local PR, partnerships. **No 301**; the old domain is not available. This is slower than the original plan, so start it in week 2 and run it continuously.
3. **Coverage** — packing, Bali, nearby areas, guides. This captures the long tail and feeds answer engines.

Content already covers the core service pages. The next content budget goes to gaps with evidence, not more variants of “jasa pindah semarang”.

**Expectation:** 90 days builds the base. Without the old domain’s authority, page-one rankings for the head terms are a **6–12 month** outcome; the local pack and long-tail can move in 3–6 months. Keep the ads running as the bridge until organic produces 5+ leads/month consistently.

## 3. Workstream 1 — trust and authority

### 3.1 No 301 — build authority from zero

- **Leave `indo-mover.com` alone.** It is not decommissioned, and it is not yours. Only `im-ops` is being retired. Do not redirect the marketing domain, do not touch its DNS, do not target its brand (`indomover`).
- **Optional, one ask:** if the new owner is willing, a single “Geserin is the new home for …” mention or link. Treat it as upside, not a dependency. If they decline, drop it.
- **Use the old property only as demand research:** packing (`jasa packing semarang`, `jasa packing kayu semarang`), Bali (`jasa pindahan bali`), house/office terms. The rankings themselves stay with the old domain.
- **Authority plan:** GBP, reviews, citations, local PR, partnerships, and a data study. Target **10–15 quality referring domains** in 90 days. This replaces the 301 as the authority engine.

### 3.2 Google Business Profile

GBP is the fastest organic surface for “jasa pindah semarang” and the local pack.

- **Categories:** primary `Mover`; secondary `Moving company`, `Packing service`, and `Storage` only if actually offered.
- **Services:** house, office, apartment, kos, intercity, packing, Bali. Write a one-line description for each.
- **Areas served:** Semarang, Ungaran, Salatiga, Magelang, Kendal, Demak, Surakarta, Yogyakarta. Owner approved all five Semarang-area additions.
- **Photos:** 20+ real photos (truck, crew, wrapped furniture, before/after, office). Add 2–3/week.
- **Posts:** weekly, one job photo + one useful line + CTA. No keyword dumps.
- **Q&A:** seed the 8 questions customers actually ask (price, packing, insurance, timing, area).
- **NAP must match the site exactly:** Perum Royal D9, Jl. Aryamukti Bar. V, Pedurungan Lor, Semarang 50192; +62 851-5600-9251; halo@geserin.com.

### 3.3 Reviews (the trust flywheel)

Ask after every completed job, same day, via WhatsApp: job done → one question → review link → 3 photos. No incentive, no gating. The owner or staff can send it; the crew should take the photos.

- Target 20–25 new reviews in 90 days (2/week), taking the profile from 20 to 40–45 total; reply to every review within 48 hours.
- Template (id): “Terima kasih sudah pindah bersama Geserin. Kalau puas, boleh bantu kasih ulasan di Google? Ini linknya: <short link>. Boleh kirim 2–3 foto hasil pindahan juga ya.”
- The site already renders the real reviews via `ReviewsSection` but deliberately omits `AggregateRating` in JSON-LD. Keep that omission unless the owner accepts the markup risk; never mark up reviews that are not visible on the page.

### 3.4 Citations and profiles

- Google Maps (done), Bing Places, Apple Business Connect, Waze, Instagram (done), Facebook, LinkedIn company page.
- Local: Kadin Semarang, Semarang business directory, expat community listings, university international offices (Undip/Unnes/Udinus) if they publish mover lists.
- One canonical NAP block; audit quarterly. No paid directory blasts.
- Do not wait for links from the old domain; they are not part of this plan.

## 4. Workstream 2 — indexation and technical (week 1–2, ~10–12 hours)

| Item | Finding | Fix |
|---|---|---|
| Jogja + Malang | Discovered, never crawled | Add a “Rute populer” grid on the homepage linking all six route pages (today the homepage `<main>` links only 7 service pages; routes sit one hop deeper via `/jasa-pindah-antar-kota`). Cross-link from Solo/Surabaya/Bandung/Jakarta. Add 150–250 words of genuinely unique route detail, then request indexing. |
| Apex `/en` | Unknown to Google; `www.geserin.com/en` indexed 22 Nov and 308s to apex | Request indexing for apex `/en`; ensure every internal link uses apex; keep hreflang self-referencing. If still unknown after 2 weeks, decide: `noindex /en` and keep `/en/movers-semarang` as the sole English page. |
| English duplication | `/en` 1,863 words vs `/en/movers-semarang` 1,858; overlapping title/H1 | **Differentiate, don’t consolidate.** Rewrite `/en` as a 400–600 word English overview that links to `/en/movers-semarang` as the commercial page. If you prefer one page, 301 the landing page into `/en` and merge; but the landing page has the stronger English query set, so differentiation is lower risk. |
| Meta descriptions | `/harga` 230, `/tentang` 197, `/en/movers-semarang` 174 | Rewrite to 140–155 chars: primary term + proof + CTA. |
| Internal links | Homepage main links only 7 service pages; only 7 contextual links on `/` | Add a route grid to `/` including Bali and the new area pages; from each service page link to the price page, the route hub, and 2 sibling services. Nav links do not pass the same relevance. |
| Measurement | Dashboard is global; 27/31 leads unsourced | Make GSC decisions with a country = Indonesia filter. Optional: add a `country` dimension to the SEO sync (migration + sync change). Make “how did they find us?” required on manual lead intake; backfill the last 30 days where known. |

## 5. Workstream 3 — keyword map

The 18 active rows in `seo_target_keywords` cover the core and the six routes. The gaps below are backed by the predecessor’s historical queries or the current ads search terms.

| Priority | Cluster | Evidence | Page | Action |
|---|---|---|---|---|
| P1 | `jasa pindah semarang`, `jasa pindahan semarang` | 2 impr at 9.5; old site historical pos 5.3 for the “pindahan” variant | `/` | Keep as the primary; add the “pindahan” variant naturally in H1/intro/FAQ. Goal: top 5 (6–12 months). |
| P1 | `jasa pindah rumah semarang`, `jasa pindahan rumah semarang` | 3 impr at 49.7; old site historical pos 12.8 | `/jasa-pindah-rumah-semarang` | Add the exact “pindahan” variant in an H2/FAQ; deepen move-day detail; internal links from `/` and price page. Goal: top 20. |
| P1 | `harga jasa pindah semarang`, `biaya pindah rumah semarang` | 3 impr at 22.0; high intent | `/harga-jasa-pindah-semarang` | Refresh 2026 date, price table from `PROPERTY_PRICING`, 5 cost drivers, FAQ “berapa biaya”; fix 230-char meta. |
| P1 (new) | `jasa packing semarang`, `jasa packing kayu semarang`, `jasa packing barang` | Old site historical pos 2.9 (39 impr) and pos 1.1 (28 impr); no matching new page | `/jasa-packing-semarang` | Build the page first. Highest-evidence gap. |
| P2 | `jasa pindah kos semarang`, `jasa pindah kos` | 3 impr at 51.3 | `/jasa-pindah-kos-semarang` | Add campus-area detail (Tembalang, Sekaran, Pleburan), student checklist, “pindah kos” phrasing. |
| P2 | `jasa pindah kantor semarang`, `jasa pindahan kantor`, `relokasi kantor` | 3 impr at 25.3; old site historical pos 11.9 for `jasa pindahan kantor` | `/jasa-pindah-kantor-semarang` | Add “pindahan kantor” + “relokasi” FAQ; office timeline; downtime proof. |
| P2 | `jasa pindah apartemen semarang` | Indexed, no query rows yet | `/jasa-pindah-apartemen-semarang` | Add building/lift/permit detail; link from the apartment guide. |
| P2 | `jasa pindah antar kota`, `jasa pindahan rumah antar provinsi` | 12 impr at 10.5 — best-positioned non-brand page | `/jasa-pindah-antar-kota` | Add “antar provinsi”, route table, pricing logic, insurance FAQ. |
| P2 | Six routes: Jakarta, Bandung, Solo, Jogja, Surabaya, Malang | 4 indexed, Jogja/Malang discovered | Existing route pages | Unique route detail (toll/port, timing, price range), homepage links, request indexing. |
| P2 (new) | `jasa pindahan bali`, `jasa pindah semarang bali` | Old site historical pos 1.5 (38 impr); owner confirms Bali is served; no matching new page | `/jasa-pindah-semarang-bali` | Build after packing. Add to the route grid, antar-kota page, and sitemap. |
| P2 (new) | `jasa pindah ungaran`, `jasa pindah salatiga`, `jasa pindah magelang`, `jasa pindah kendal`, `jasa pindah demak` | Ungaran/Salatiga in `areaServed` + ads terms; Magelang ads term; owner approved all five | `/jasa-pindah-ungaran`, `...-salatiga`, `...-magelang`, `...-kendal`, `...-demak` | Publish in evidence order: Ungaran, Salatiga, Magelang, then Kendal/Demak. Only with real job proof. |
| P3 (new) | Guides: biaya pindah, checklist kos, tips packing, pindah kantor, antar kota | Old/ads queries show informational demand | `/panduan/*` | 5 guides, 1 every 2 weeks. Answer-first, link to services. |
| Do not chase | `sewa truk semarang`, `sewa pick up`, generic English “movers near me” | Rental/geo-mismatched intent | — | Unless the business actually rents vehicles. English “near me” traffic is mostly outside Indonesia. |

Add new rows to `seo_target_keywords` **after** the page is live, not before (the dashboard shows no data for a missing page). A safe insert is in Appendix B.

## 6. Workstream 4 — content with evidence

**Status (5 Dec): §6.1–§6.5 are executed** — packing, five area pages, Bali, the price refresh, and five guides are live. The briefs below are the build record; use them for refreshes, not for new near-duplicate pages. §6.6 case studies and the ongoing AEO work remain.

### 6.1 `/jasa-packing-semarang` (built — PR #19)

**Why:** the old site historically ranked 2.9 for `jasa packing semarang` and 1.1 for `jasa packing kayu semarang`; the new site now has `/jasa-packing-semarang`, closing the clearest service gap.

**Brief:** H1 “Jasa Packing Semarang — Barang Pecah Belah & Packing Kayu”. 1,200–1,600 words. What is included; materials (bubble wrap, stretch film, double-wall carton, wooden crate); packing-only vs full move; fragile/electronic handling; price logic from `PROPERTY_PRICING` (never hardcode rupiah); 5 FAQs; photos; links to house/office/intercity/price pages. Add it to the footer and to every service page.

### 6.2 Area pages: Ungaran, Salatiga, Magelang, Kendal, Demak

**Why:** Ungaran and Salatiga are already in `areaServed`; ads search terms include “jasa angkut ungaran”, “jasa angkut salatiga”, and “jasa angkut magelang”. The owner approved all five. Publish in evidence order, not all at once: Ungaran, Salatiga, Magelang, then Kendal/Demak.

**Brief per page:** H1 “Jasa Pindah Ungaran” / “Jasa Pindah Salatiga” / etc. 700–1,000 words. Distance and route to Semarang; common housing types; pickup/drop constraints; price range; one real job or proof point; 4 FAQs; links to Semarang, house, office, and intercity pages. No spun template — each page needs details that are false for the others. If the only difference is the city name, do not publish it.

### 6.3 `/jasa-pindah-semarang-bali` (built)

**Why:** the old site historically ranked 1.5 for `jasa pindahan bali` (38 impressions), the owner confirms Bali is served, and the new site now has `/jasa-pindah-semarang-bali` (built), closing the route gap.

**Brief:** URL `/jasa-pindah-semarang-bali`. H1 “Jasa Pindah Semarang ke Bali, Terima Beres”. 1,200–1,600 words. Route and timing (Semarang → Surabaya or Jakarta → ferry); box truck vs warehouse transfer; what is included; price range from `PROPERTY_PRICING`; insurance; 5 FAQs (berapa lama, apakah aman, apakah termasuk ferry, bisa door-to-door, bagaimana packing); photos; links to `/jasa-pindah-antar-kota`, `/`, `/jasa-pindah-rumah-semarang`, `/harga-jasa-pindah-semarang`. Add to the homepage route grid, the antar-kota page, and the sitemap.

### 6.4 Price guide refresh

**Why:** `/harga-jasa-pindah-semarang` is the highest-intent page and currently truncates in SERPs. It is also the most linkable asset.

**Add:** 2026 date; table of ranges derived from pricing config; 5 cost drivers; what is included/excluded; FAQ “berapa biaya pindah rumah Semarang”; internal links from every service page. 1,400–1,800 words. Refresh quarterly. Replace the hardcoded prices in the current 230-character meta with a non-numeric or token-derived description; the page must not drift from `PROPERTY_PRICING`.

### 6.5 Guides (5, one every 2 weeks)

1. Biaya pindah rumah Semarang: apa saja yang menentukan harga
2. Checklist pindah kos (dan barang yang sering tertinggal)
3. Cara packing pindahan: dapur, elektronik, furnitur
4. Pindah kantor tanpa downtime: timeline 4 minggu
5. Antar kota dari Semarang: memilih box, asuransi, dan waktu

Each 800–1,200 words, answer-first, FAQ schema, links to the relevant service page. A `/panduan` hub, not a blog for volume.

### 6.6 Case studies and photos

Two real moves (house + office) with permission: photos, route, timeline, what was tricky, price range, client quote. This is E-E-A-T and link bait. Put 20–30 real job photos across the site and GBP; alt text describes the scene and location, not stuffed keywords.

### 6.7 AEO / GEO

- Answer-first blocks for the 10 money questions (price, duration, packing, insurance, area, timing, Bali).
- FAQPage schema is already there; add `areaServed` to route Service schema and `sameAs` for new profiles.
- Optional: `/llms.txt` with canonical facts (services, areas, price ranges, contact) — 30 minutes, low risk.
- Keep NAP and facts identical across the site, GBP, and citations. Inconsistency is what answer engines penalize.

## 7. Workstream 5 — links and local PR

Without a 301, links are the authority engine. Target **10–15 quality referring domains** in 90 days. Not 100 directories.

| Angle | Offer | Target |
|---|---|---|
| Property agents / developers / apartment management | “Preferred mover” listing + co-branded moving checklist | Semarang agencies, apartment managers |
| Expat / community | English moving guide, practical and non-salesy | Expat groups, international schools, university international offices |
| Office / HR / coworking | Office relocation checklist + lunch-and-learn | Coworking spaces, HR communities |
| Local media / property portals | Data study “Biaya pindah rumah di Semarang 2026” from anonymized job data | Local news, property portals |
| Suppliers / partners | Cross-promotion with packing materials, furniture, property portals | Local businesses |
| Community sponsorship | Sponsor an event with a relevant audience | No generic logo buys |
| Old owner (optional) | One successor mention/link | One ask; no dependency |

Cadence: 5 personalized emails/week; track in a sheet; no paid links, PBNs, or link exchanges at scale. The price guide and the data study are the assets to pitch.

## 8. Roadmap

| When | Work | Output |
|---|---|---|
| Week 1 (8–14 Dec) | Meta fixes; homepage route grid; request indexing; GBP audit; review kit; source tagging | Technical base clean; GBP ready |
| Week 2 (15–21 Dec) | Packing page draft; Bali page draft; English differentiation; Bing/Apple/Facebook/LinkedIn; 5 outreach emails | First new pages in review; citations started |
| Month 1 (Dec) | Packing live; Bali live; Ungaran + Salatiga live; price refresh; 5 new reviews (25 total); 10 GBP photos | 4 new pages; trust signals started |
| Month 2 (Jan) | 2 guides; 2 case studies; Magelang + one of Kendal/Demak live; 10 new reviews (35 total); weekly GBP posts; 5 links | Content moat + links |
| Month 3 (Feb) | 2 guides; remaining area page; data study/PR; 10 new reviews (45 total); prune/refresh; next-quarter plan | Measured base for the 6–12 month push |

**Effort:** week 1–2 is ~10–12 hours of one-time setup (site edits, GBP, review kit, tracking). After that, **4–6 hours/week total** for the growth work, split roughly: content 2–3h, GBP/reviews 1h, outreach 1h, measurement 30 min. If staff handles review requests and photos, the owner’s time drops to ~2–3h/week.

## 9. KPIs

| Metric | Today | 90-day target | 6–9 month ambition |
|---|---|---|---|
| Indexed published URLs | 14/17 | 100% of published pages; 0 “discovered – not indexed” | 100% |
| `jasa pindah semarang` | pos 9.5 (2 impr) | top 5 | top 3 |
| `jasa pindahan semarang` | no data | top 5 | top 3 |
| `jasa pindah rumah semarang` | pos ~50 | top 20 | top 10 |
| `jasa packing semarang` | page live (PR #19); no ranking data yet | top 10 | top 5 |
| `jasa pindahan bali` | page live; no ranking data yet | top 10 | top 5 |
| Area pages (Ungaran, Salatiga, Magelang, Kendal, Demak) | 5 pages live (PR #19); no ranking data yet | top 10 local | top 5 local |
| `jasa pindah antar kota` | pos 10.5 | top 5 | top 3 |
| Organic sessions | 8 / 14 days | 20–30/week | 80–120/week |
| Organic leads | 0 | 3–5/month, 100% sourced | 10+/month |
| Reviews | 20 (5.0) | 40–45, rating ≥4.8 | 60+ |
| Quality referring domains | unmeasured | 10–15 | 25+ |
| GBP actions (calls/directions/website) | baseline | +50% | +150% |

Rankings are outcomes, not promises. The leading indicators you control are index coverage, reviews, links, and published pages. Watch those weekly; do not panic over a single position fluctuation.

## 10. Weekly operating cadence (60–90 minutes)

| Day | Task |
|---|---|
| Monday | GSC (Indonesia filter) + GBP insights; note 3 numbers: impressions, clicks, best/worst query movement |
| Tuesday | Publish or refresh one page, or one GBP post |
| Wednesday | 5 personalized link/partner emails |
| Thursday | Review requests for completed jobs; reply to new reviews |
| Friday | 15-minute lead-source reconciliation; update keyword notes |
| Monthly | `npm run seo:inspect`; refresh the price page; prune/refresh one underperformer |

## 11. Guardrails

- No 301, DNS change, or content change on `indo-mover.com`; it is not yours. Only `im-ops` is decommissioned.
- No fake, incentivized, or gated reviews.
- No doorway area pages; only areas served, each with unique local content and proof.
- No hardcoded rupiah in content; use `PROPERTY_PRICING` tokens.
- No bought links, PBNs, or mass directory blasts.
- No mass AI content; every page needs a real proof point or local detail.
- No SERP scraping; use GSC, GBP, and the 5 Dec ads search-term log.
- Keep `ops.indo-mover.com/verify/*` alive; do not touch the ops host.
- Do not change the Ads account as part of organic work.

## 12. Decisions

**Answered:**
1. **301 `indo-mover.com`:** no — leave it alone. It is not decommissioned and not yours; only `im-ops` is.
2. **Bali:** yes — build `/jasa-pindah-semarang-bali`.
3. **Areas:** yes — Ungaran, Salatiga, Magelang, Kendal, Demak; publish in evidence order with real proof.
4. **Reviews/photos:** owner or staff.
5. **English:** differentiate (short `/en` overview + the existing `/en/movers-semarang` commercial page). Consolidation is optional; it is not required.

**Still needed:**
6. Which area has a real job/proof point first? Ungaran/Salatiga are the obvious first two; Magelang is next if there is a job.
7. Who writes the new pages: you, staff, or an agent?
8. Do you want to ask the old owner once for a successor link/mention? Optional; the plan does not depend on it.
9. Confirm the owner time: ~2–3h/week if staff handles reviews/photos, otherwise 4–6h/week.

## Appendix A — page briefs

### `/jasa-packing-semarang`

- **Title:** Jasa Packing Semarang — Barang Pecah Belah & Packing Kayu
- **H1:** Jasa Packing Semarang, Rapi Sampai Tujuan
- **Sections:** what is packed; materials; packing-only vs full move; fragile/electronics; wooden crate; price logic; 5 FAQs; photos; CTA.
- **Internal links:** `/`, `/jasa-pindah-rumah-semarang`, `/jasa-pindah-kantor-semarang`, `/jasa-pindah-antar-kota`, `/harga-jasa-pindah-semarang`.
- **Schema:** `Service` + `FAQPage`; `areaServed` Semarang and nearby.

### `/jasa-pindah-semarang-bali`

- **Title:** Jasa Pindah Semarang–Bali — Box Tertutup & Antar Pulau
- **H1:** Jasa Pindah Semarang ke Bali, Terima Beres
- **Sections:** route/timing; box truck vs warehouse; what is included; price range; insurance; 5 FAQs; photos; CTA.
- **Internal links:** `/jasa-pindah-antar-kota`, `/`, `/jasa-pindah-rumah-semarang`, `/harga-jasa-pindah-semarang`.
- **Schema:** `Service` + `FAQPage`; `areaServed` Bali.

### Area pages: `/jasa-pindah-ungaran`, `...-salatiga`, `...-magelang`, `...-kendal`, `...-demak`

- **Title/H1:** Jasa Pindah [Area]
- **Unique sections:** route and distance to Semarang; housing types; access constraints; price range; one proof point; 4 FAQs.
- **Internal links:** `/`, `/jasa-pindah-rumah-semarang`, `/jasa-pindah-kantor-semarang`, `/jasa-pindah-antar-kota`.
- **Rule:** if the only difference from the Semarang page is the city name, do not publish it.

### Price page refresh

- Add “2026”, a range table from pricing config, 5 cost drivers, inclusions/exclusions, and the “berapa biaya” FAQ.
- Fix the 230-character meta; do not hardcode prices in it.
- Link to it from every service page’s first screen.

## Appendix B — adding target keywords safely

Run only after the pages exist. This avoids duplicate rows and does not touch the retired Indo Mover property.

```sql
INSERT INTO seo_target_keywords (property_id, keyword, target_page, priority)
SELECT p.id, v.keyword, v.target_page, v.priority
FROM seo_properties p
CROSS JOIN (VALUES
  ('jasa packing semarang',       '/jasa-packing-semarang',        2),
  ('jasa packing kayu semarang',  '/jasa-packing-semarang',        2),
  ('jasa packing barang',         '/jasa-packing-semarang',        3),
  ('jasa pindahan bali',          '/jasa-pindah-semarang-bali',    2),
  ('jasa pindah semarang bali',   '/jasa-pindah-semarang-bali',    2),
  ('jasa pindah ungaran',         '/jasa-pindah-ungaran',          2),
  ('jasa pindah salatiga',        '/jasa-pindah-salatiga',         2),
  ('jasa pindah magelang',        '/jasa-pindah-magelang',         2),
  ('jasa pindah kendal',          '/jasa-pindah-kendal',           3),
  ('jasa pindah demak',           '/jasa-pindah-demak',            3),
  ('biaya pindah rumah semarang', '/harga-jasa-pindah-semarang',   2),
  ('jasa pindahan rumah antar provinsi', '/jasa-pindah-antar-kota', 3),
  ('jasa pindahan kantor',        '/jasa-pindah-kantor-semarang',  3),
  ('pindah kos semarang',         '/jasa-pindah-kos-semarang',     3)
) AS v(keyword, target_page, priority)
WHERE p.site_url = 'sc-domain:geserin.com'
  AND NOT EXISTS (
    SELECT 1 FROM seo_target_keywords t
    WHERE t.property_id = p.id AND t.keyword = v.keyword
  );
```

## Appendix C — files and commands

- Index check: `npm run seo:inspect` (ops repo; URL Inspection API).
- URL-level check: `npm run seo:inspect -- --url=https://geserin.com/en`.
- Ads search terms that seeded the gaps: `~/Library/Logs/geserin-ads-intent-re-check.log` (5 Dec run).
- Site repo: `~/Documents/Dev/geserin` (Next.js pages, metadata, redirects).
- Ops dashboard: `src/lib/search-console/` and `seo_*` tables in this repo.
- Decommission constraints: `docs/indo-mover-decommission.md` covers the **ops** hostname only. The marketing domain `indo-mover.com` is out of scope and stays live.
