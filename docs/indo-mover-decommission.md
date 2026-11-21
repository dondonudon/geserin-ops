# Retiring `ops.indo-mover.com` without losing the archive

Indo Mover is being decommissioned; Geserin Ops takes over the same Supabase project.
Because the rows never move, the data itself is safe. **What breaks on decommission is
the links**, not the tables — and some of those links are printed on documents that
have already been handed to customers.

Work top to bottom. Nothing here deletes data.

## 0. Back up first

```bash
# Supabase dashboard → Database → Backups, or:
pg_dump "$DATABASE_URL" --no-owner --no-acl -Fc -f indomover-pre-geserin.dump
```

Take the dump even though only migration `016` is being applied: a restore point
before a brand change is cheaper than reconstructing anything later.

## 1. Keep the old hostname alive — do **not** delete the domain

Every proposal, invoice and receipt PDF already issued embeds a QR code and a link
built as `${NEXT_PUBLIC_APP_URL}/verify/<token>` (see
`src/app/actions/getPdfAssets.ts`). Those files are immutable objects in Storage, so
that URL is baked in permanently. The same is true of every Google Calendar event
pushed by the old deployment, whose description deep-links to
`ops.indo-mover.com/jobs/<id>`.

If `ops.indo-mover.com` stops resolving, **historical documents lose their public
verification** — the token still exists in `proposals`/`invoices`/`payments`, but no
page will serve it.

Do this instead:

1. Attach `ops.indo-mover.com` to the **new** Vercel project as a second domain
   (Project → Settings → Domains).
2. Optionally add a permanent redirect `ops.indo-mover.com/* → dashboard.geserin.com/*`
   **except** `/verify/*`, which must keep being served (Vercel redirect rules support
   this).

Either way the domain must keep resolving for as long as any issued document might be
verified. There is no cost to keeping it indefinitely.

## 2. Apply migration `016`

```sql
-- additive, safe on the live database
\i supabase/migrations/016_website_lead_intake.sql
```

Do **not** re-run `001`–`015`. They are already applied; `001` in particular is a full
consolidated schema whose seeds assume a fresh database.

## 3. Point the new deployment at the shared project

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | the existing project URL (unchanged) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the existing anon key (unchanged) |
| `SUPABASE_SERVICE_ROLE_KEY` | the existing service-role key |
| `NEXT_PUBLIC_APP_URL` | `https://dashboard.geserin.com` — **new** PDFs and calendar links use this |
| `GSC_SITE_URL` | `sc-domain:geserin.com` |
| `LEAD_INTAKE_ORIGINS` | `https://geserin.com,https://www.geserin.com` |

## 4. Move the document identity to Geserin

This is the only real content change, and it is a `system_settings` edit — no code.
Inspect first:

```sql
SELECT key, value FROM system_settings
WHERE category IN ('company','documents','invoice')
ORDER BY key;
```

Then set the values for the entity that will now issue documents:

```sql
BEGIN;

UPDATE system_settings SET value = 'Geserin',              updated_at = now() WHERE key = 'company_name';
UPDATE system_settings SET value = 'Jasa Pindahan Semarang', updated_at = now() WHERE key = 'company_tagline';
UPDATE system_settings SET value = 'https://geserin.com',   updated_at = now() WHERE key = 'company_website';
UPDATE system_settings SET value = 'Semarang',              updated_at = now() WHERE key = 'company_city';

COMMIT;
```

Set the remaining keys (`company_address`, `company_phone`, `company_logo_url`,
`proposal_included_services`, `proposal_signature_*`, `invoice_signature_*`,
`invoice_bank_*`) through **Settings in the UI** rather than by hand, so the change is
attributed via `updated_by`.

The logo must be a public URL (`company_logo_url`) the PDF renderer can fetch —
uploading the Geserin SVG/PNG and using its Supabase Storage URL is the shortest path
(`pdfSettings` runs the URL through the SSRF guard, so use https).

**Known, unavoidable mismatch:** `/verify/<token>` reads the *current* company name,
so a 2024 Indo Mover document will verify under the Geserin name. The stored PDF is
still Indo Mover's original artwork — only the verification page changes. Fixing this
properly would mean snapshotting the company name on each document at issue time,
which cannot be back-filled for existing rows.

## 5. Retire the old SEO property, add the new one

Historical `seo_*` rows are the record of Indo Mover's organic performance — keep them.
Just stop syncing a dead property and start syncing the live one:

```sql
-- stop the daily cron from querying a property that no longer exists
UPDATE seo_properties SET is_active = false WHERE site_url = 'sc-domain:indo-mover.com';

-- add Geserin; the dashboard picks it because GSC_SITE_URL names it
INSERT INTO seo_properties (site_url, display_name)
VALUES ('sc-domain:geserin.com', 'Geserin')
ON CONFLICT (site_url) DO NOTHING;

-- move the target keywords to the new property (they are already Semarang keywords)
INSERT INTO seo_target_keywords (property_id, keyword, target_page, priority)
SELECT g.id, k.keyword, k.target_page, k.priority
FROM seo_properties g
CROSS JOIN seo_target_keywords k
JOIN seo_properties o ON o.id = k.property_id
WHERE g.site_url = 'sc-domain:geserin.com'
  AND o.site_url = 'sc-domain:indo-mover.com'
ON CONFLICT (property_id, keyword) DO NOTHING;
```

The Geserin Cloud project's read-only service account must be granted access to
`sc-domain:geserin.com` in Search Console before the sync returns anything.

## 6. Auth and OAuth

- Users live in the shared project — existing operators keep working, no migration.
- Add `https://dashboard.geserin.com/auth/callback` to the Supabase **Redirect URLs**
  and to the Google OAuth client. Keep the old callback URL until the old deployment
  is switched off.
- Anyone who should no longer have access must be deleted from `auth.users`
  explicitly; decommissioning a brand does not revoke accounts.

## 7. Google Calendar

`gcal_calendar_id` is a single global setting. Keep the existing calendar to preserve
the historical event trail, or switch to a new one — either way the service account
must be shared on the calendar, and events already created stay where they are (their
deep links keep working because of step 1).

## 8. Only after all of the above

- Remove the old Vercel **project**, but keep `ops.indo-mover.com` attached to the new
  one (step 1).
- Keep the DNS zone: MX records, and the domain alias above.
- Do not drop any `seo_*` rows, buckets, or tables from the retired deployment.

## Checklist

- [ ] Backup taken
- [ ] `ops.indo-mover.com` attached to the new project (or redirecting, with `/verify/*` preserved)
- [ ] Migration `016` applied (and only `016`)
- [ ] `NEXT_PUBLIC_APP_URL=https://dashboard.geserin.com`
- [ ] Document identity set in Settings, with logo reachable over https
- [ ] `sc-domain:geserin.com` added, old property deactivated, keywords copied
- [ ] OAuth redirect URLs include the new domain
- [ ] Verified: an **old** token resolves at `https://ops.indo-mover.com/verify/<token>`
- [ ] Verified: a **new** proposal renders the Geserin identity and a working QR
- [ ] Verified: a geserin.com lead appears in the pipeline
