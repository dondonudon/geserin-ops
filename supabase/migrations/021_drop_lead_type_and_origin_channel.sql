-- Drop the two lead fields that never carried information.
--
-- `lead_type` and `origin_channel` were constant across the whole CRM: all 125
-- leads (May–Nov 2026) held 'whatsapp' in both, the public intake route hardcoded
-- both to 'whatsapp', and no report, filter or aggregate read either one. Their
-- values also mixed concepts — `lead_type` carried channel names ('whatsapp',
-- 'onsite'), customer history ('returning') and a customer type ('corporate')
-- that already lives on `customers.type`.
--
-- Acquisition is now recorded in `leads.attribution` (JSONB): `source` from the
-- operator's Source field and whatever UTM/gclid the website measured. That is
-- the field the growth dashboard can actually use.
--
-- `leads_with_customer` is `SELECT l.*`, so it materialised both columns at
-- creation and must be dropped and recreated around the ALTER — the same dance
-- migration 010 does for the flat address columns. No CASCADE: if some other
-- object still depends on a column, this migration should fail loudly rather
-- than silently drop the dependency.

DROP VIEW IF EXISTS leads_with_customer;

ALTER TABLE leads
  DROP COLUMN IF EXISTS lead_type,
  DROP COLUMN IF EXISTS origin_channel;

CREATE OR REPLACE VIEW leads_with_customer
WITH (security_invoker = true) AS
SELECT
  l.*,
  c.name  AS customer_name,
  c.phone AS customer_phone
FROM leads l
LEFT JOIN customers c ON c.id = l.customer_id;
