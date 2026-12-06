# Trust kit — reviews, GBP, citations, case studies

**Status:** 6 Dec 2026
**Companion to:** [organic-plan.md](./organic-plan.md)
**Current GBP:** Geserin - Jasa Pindah Semarang — **5.0 from 20 reviews** (checked 5 Dec 2026). The homepage already renders the live 5.0/20 summary and the three newest Google reviews through `ReviewsSection`. The baseline is not zero; the job is to keep the flywheel turning and turn reviews into proof.
**Goal in 90 days:** 20–25 new reviews (40–45 total), 20+ GBP photos, 8 seeded Q&A, core citations live, and 2 published case studies.

## 1. Weekly rhythm

| Day | Task | Time |
|---|---|---|
| Monday | GBP insights: calls, direction requests, website clicks, new reviews | 5 min |
| Tuesday | One GBP post (job photo + one useful line + CTA) | 10 min |
| Wednesday | Upload 2–3 job photos; update the review tracker | 10 min |
| Thursday | Send review requests for completed jobs; reply to new reviews | 15 min |
| Friday | Follow up on one non-response; log the week | 10 min |
| Monthly | NAP + citation audit; review the tracker; pick the next case study | 30 min |

## 2. Review flywheel

### Trigger

After every completed job, **same day**, before the crew leaves if possible. The owner or staff sends the message; the crew takes 2–3 photos with permission. Never offer a discount, cash, gift, or entry into a draw. Never filter customers by expected rating.

### Flow

1. Confirm the move is complete and the customer has the keys/placement.
2. Send the first WhatsApp message (below) from the number the customer already knows.
3. Log the request in the review tracker.
4. Reply to the review within 48 hours.
5. If the review is negative, reply briefly and move the detail to a private call. Do not argue or expose customer data.

### Templates

**First request (Indonesian)**

> Halo {nama}, terima kasih sudah pindah bersama Geserin. Kami ingin memastikan barang sudah sampai dan penataan sesuai. Kalau puas, boleh bantu kasih ulasan di Google? Ini linknya: https://geserin.com/review. Boleh kirim 2–3 foto hasil pindahan juga ya. Terima kasih.

**One follow-up, 4–5 days later, only if there is no review**

> Halo {nama}, hanya mengingatkan link ulasan Geserin kalau sempat: https://geserin.com/review. Tidak apa-apa kalau belum sempat—terima kasih sudah memakai Geserin.

**First request (English, for expat customers)**

> Hi {name}, thank you for moving with Geserin. If everything arrived safely, would you mind leaving a quick Google review? Here is the link: https://geserin.com/review. You can also send 2–3 photos of the move if you are happy for us to use them. Thank you.

**Reply — 5 stars**

> Terima kasih banyak, {nama}. Senang mendengar tim dan prosesnya membantu. Kami akan sampaikan apresiasi ini ke kru yang menangani pindahan Anda.

**Reply — 4 stars**

> Terima kasih, {nama}. Masukannya membantu kami memperbaiki hal yang kurang. Kalau ada bagian yang bisa kami tindak lanjuti, silakan hubungi kami langsung.

**Reply — 1–3 stars**

> Mohon maaf atas pengalaman ini, {nama}. Kami ingin memahami apa yang terjadi dan menindaklanjutinya. Silakan hubungi kami di {nomor/email} agar bisa kami cek langsung.

**Reply — rating only, no text**

> Terima kasih sudah menilai Geserin, {nama}. Kami senang bisa membantu pindahan Anda.

### Review tracker

Copy this table into a sheet and keep one row per completed job:

| Date | Job / route | Customer | Request sent | Review received | Rating | Replied | Notes |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

### Guardrails

- No incentives, no gating, no fake reviews, no asking staff or family.
- The site deliberately does **not** emit `AggregateRating` in JSON-LD. Do not add review markup just because reviews exist; get owner sign-off and keep the reviews visible on the page.
- Never paste a customer's address, phone number, or job value into a public reply.

## 3. Google Business Profile

### Profile checklist

- [ ] Primary category **Mover**; secondary **Moving company**, **Packing service**; add **Storage** only if actually offered.
- [ ] Services: house, office, apartment, kos, intercity, packing, Bali — one line each.
- [ ] Areas served: Semarang, Ungaran, Salatiga, Magelang, Kendal, Demak, Surakarta, Yogyakarta.
- [ ] Hours: open 24 hours (as currently listed).
- [ ] Website: `https://geserin.com`; review link: `https://geserin.com/review`.
- [ ] Description: use the site's positioning — PT Pindah Tanpa Drama, fixed price after survey, box trucks, crew 2–6, packing and intercity.
- [ ] 20+ real photos; add 2–3/week.
- [ ] One post per week.
- [ ] Seed 8 Q&A answers (below).
- [ ] Turn on messaging and respond within one business day.
- [ ] NAP matches the site exactly.

**Suggested description (under 750 characters):**

> Geserin adalah jasa pindah Semarang oleh PT Pindah Tanpa Drama. Kami menangani rumah, kos, apartemen, kantor, packing, dan rute antar kota termasuk Bali. Kru 2–6 orang, armada box tertutup, dan harga dikunci setelah survei. Survei gratis untuk Semarang dan sekitarnya.

### Exact NAP block

> Geserin — Jasa Pindah Semarang
> Perum Royal D9, Jl. Aryamukti Bar. V, Pedurungan Lor, Kec. Pedurungan, Kota Semarang, Jawa Tengah 50192
> +62 851-5600-9251
> halo@geserin.com
> https://geserin.com
> Open 24 hours

### Seeded Q&A

| Question | Answer |
|---|---|
| Apakah Geserin melayani pindah rumah di Semarang? | Ya. Kami melayani rumah, kos, apartemen, kantor, dan antar kota. Survei gratis untuk Semarang dan sekitarnya; harga dikunci setelah survei. |
| Berapa biaya pindah di Semarang? | Biaya ditentukan oleh volume, akses lokasi, jarak, waktu, dan layanan tambahan. Kami beri penawaran setelah survei; rentang harga ada di geserin.com/harga-jasa-pindah-semarang. |
| Apakah bisa packing saja tanpa angkut? | Bisa. Kru datang ke lokasi, mengemas barang, dan menyerahkan siap dimuat. Anda bisa memakai armada sendiri atau melanjutkan dengan jasa pindah Geserin. |
| Apakah menyediakan packing kayu? | Ya, untuk barang rapuh atau bernilai. Ukuran dan jumlah peti disepakati setelah pemeriksaan barang. |
| Apakah melayani antar kota dan Bali? | Ya. Rute mencakup Jawa Tengah–DIY, Jakarta, Bandung, Surabaya, Malang, dan Bali. Penawaran dihitung per tujuan. |
| Bagaimana kalau ada barang rusak? | Laporkan sebelum kru meninggalkan lokasi. Klaim diajukan ke PT Pindah Tanpa Drama sesuai ketentuan perlindungan yang tertulis di penawaran. |
| Berapa lama proses pindahannya? | Satu kamar biasanya setengah hari; rumah atau kantor tergantung volume dan akses. Jadwal ditentukan setelah survei. |
| Apakah bisa invoice atas nama perusahaan? | Bisa. Invoice diterbitkan atas nama PT Pindah Tanpa Drama; nama dan NPWP perusahaan bisa dicantumkan. |

### Four-week post calendar

| Week | Theme | Photo to use | Caption angle | Link |
|---|---|---|---|---|
| 1 | Packing barang pecah belah | Wrapped glasses/plates or labelled FRAGILE box | One damaged glass can spoil the week; this is how the crew packs it | `/jasa-packing-semarang` |
| 2 | Pindah kantor tanpa downtime | Desks, crates, or office partitions | The move is a schedule problem, not just a truck problem | `/panduan/checklist-pindah-kantor-semarang` |
| 3 | Pindah kos | Boxes in a room, labelled per room | What students forget in the last week of a lease | `/panduan/checklist-pindah-kos-semarang` |
| 4 | Semarang–Bali | Truck or packed load (only real job photos) | How an inter-island move is planned | `/jasa-pindah-semarang-bali` |

Post formula: one useful line + one proof point (photo/job detail) + one CTA. No keyword dumps, no more than 2–3 hashtags.

Example caption:

> Gelas pecah paling sering retak bukan karena truk, tapi karena tidak diberi sekat. Di pindahan minggu ini, setiap piring dibungkus sendiri sebelum masuk kardus. Butuh packing saja tanpa angkut? Cek caranya di geserin.com/jasa-packing-semarang.

### Photo shot list

1. Truck exterior with Geserin branding.
2. Crew loading a box or sofa.
3. Sofa/wardrobe wrapped in moving blanket.
4. Box labelled FRAGILE with bubble wrap visible.
5. Wardrobe disassembly/reassembly.
6. Lift or loading-dock protection.
7. Office desks/partitions ready to move.
8. Before/after of one room.
9. Kitchen items packed in boxes.
10. Key handover or final walkthrough (with consent).
11. Crew portrait in uniform.
12. Customer with crew (written consent).
13. Packing materials laid out.
14. Wooden crate for a fragile item.
15. Inventory list and labels.
16. Boxes labelled by destination room.
17. Corridor/lift protection in an apartment.
18. Strapped load inside the truck.
19. Route/ferry documentation (only if from a real job).
20. Review QR/link card at handover.

Rules: written consent for faces and customer homes; no documents, addresses, or house numbers; blur other companies' logos; never stage a photo as a real job.

## 4. Citations and profiles

| Channel | URL | Status | Notes |
|---|---|---|---|
| Google Business Profile | `https://maps.app.goo.gl/KGa1eoHZhVTCEmMNA` | Live | 20 reviews, 5.0 |
| Bing Places | `https://www.bingplaces.com/` | To do | Same NAP |
| Apple Business Connect | `https://businessconnect.apple.com/` | To do | Same NAP |
| Waze | `https://www.waze.com/business/` | To do | Same NAP |
| Facebook | | To do | Business page, same NAP |
| LinkedIn | | To do | Company page, same NAP |
| Kadin PC Semarang | `https://kadinpcsemarang.org/` | To do | Ask about member directory |
| Kadin Jawa Tengah | `https://kadinjateng.com/` | To do | Ask about member directory |
| Kadin Semarang (Kabupaten) | `https://kadin-semarang.org/` | To do | Ask about member directory |
| Semarang business directory | | To do | One local directory, not a blast |
| University international offices | Undip / Unnes | To do | See authority kit; resource listing, not a citation |

Audit quarterly: name, address, phone, website, hours must match exactly. No paid directory blasts.

## 5. Case-study template

Publish only with written permission. A case study without a real client, quote, and photos is a fabricated trust signal; do not publish it.

**Title:** `Pindah {rumah/kantor} {area} — {one specific challenge}`

**Fields**

- Client type: house / apartment / office / kos (anonymous unless approved).
- Route: origin → destination, distance/zone.
- Volume: rooms, boxes, large items.
- Crew and fleet: number of crew, truck class.
- Timeline: survey, move day, completion.
- Challenge: lift booking, narrow alley, fragile item, tight deadline, rain.
- How it was solved: specific decisions, not marketing.
- Price band: use the published range; never invent an exact figure.
- Client quote: approved wording.
- Photos: 5–8 with permission.
- Links: relevant service page, price page, guide.

**Publishing checklist**

- [ ] Written permission for the story and photos.
- [ ] No address, phone, or full name without approval.
- [ ] Quote is the client's words, not a rewritten testimonial.
- [ ] Price shown as a published band, not a made-up exact number.
- [ ] Photos are from that job, not stock.
- [ ] Links back to the relevant service/price page.

Start with one house move and one office move. Use the same material for a GBP post and a future `/studi-kasus` page; do not publish the same content twice on the site.

## 6. Monthly trust review

- Review count and rating vs. the 40–45 target.
- Number of review requests sent vs. reviews received.
- GBP calls/directions/website clicks.
- Photos added; posts published; Q&A answered.
- Citations live; NAP mismatches.
- One case study moved forward, or one blocker named.
