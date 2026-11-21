-- Geserin Ops — website lead intake
--
-- geserin.com is a static landing page. Until now every lead lived only in the
-- WhatsApp thread: the visitor was handed off to wa.me and the operator typed
-- the lead in by hand. This migration adds the two columns the intake endpoint
-- (POST /api/leads/intake) needs to record where a lead came from, so the deal
-- hub can tell a website lead apart from a manual one and keep the ad
-- attribution the landing page already captured.
--
-- Both columns are additive and nullable: every existing row stays valid and
-- every existing insert path (manual lead form) keeps working unchanged.

ALTER TABLE leads ADD COLUMN IF NOT EXISTS intake_source TEXT;

ALTER TABLE leads ADD COLUMN IF NOT EXISTS attribution JSONB;

COMMENT ON COLUMN leads.intake_source IS
  'Where the lead entered the system: ''manual'' (operator entry) or ''website'' (geserin.com intake endpoint). NULL for rows created before this column existed.';

COMMENT ON COLUMN leads.attribution IS
  'Raw acquisition data captured on the landing page (utm_*, gclid, fbclid, session id, CTA section, locale, page URL). Never rendered as-is; the intake endpoint mirrors the readable parts into notes.';

-- The pipeline/today screens filter website leads by source when reviewing
-- inbound traffic, so keep that lookup cheap.
CREATE INDEX IF NOT EXISTS leads_intake_source_created_idx
  ON leads (intake_source, created_at DESC)
  WHERE intake_source IS NOT NULL;
