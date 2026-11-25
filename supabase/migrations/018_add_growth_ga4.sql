-- Growth dashboard — GA4 ingestion (plan PR 2, phase 1).
--
-- Numbered 018, not the 016 the plan asked for: 016 and 017 were taken after the
-- plan was written (016_website_lead_intake, 017_invoice_integrity).
--
-- Grain mirrors the GSC tables: one row per (property, day, key). `conversions`
-- is DOUBLE PRECISION rather than INTEGER because the GA4 `conversions` metric is
-- fractional (event counts are integers, but conversion-valued goals are not),
-- and truncating it would silently under-report the funnel's Leads stage.

CREATE TABLE IF NOT EXISTS ga4_properties (
  property_id TEXT PRIMARY KEY,                 -- numeric GA4 property id, e.g. '565818964'
  label       TEXT NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Dataset A: date + sessionDefaultChannelGroup.
CREATE TABLE IF NOT EXISTS ga4_daily (
  property_id     TEXT NOT NULL REFERENCES ga4_properties(property_id) ON DELETE CASCADE,
  metric_date     DATE NOT NULL,
  channel_group   TEXT NOT NULL,
  sessions        INTEGER NOT NULL DEFAULT 0,
  active_users    INTEGER NOT NULL DEFAULT 0,
  conversions     DOUBLE PRECISION NOT NULL DEFAULT 0,
  engagement_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
  synced_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (property_id, metric_date, channel_group)
);

CREATE INDEX IF NOT EXISTS ga4_daily_date_idx ON ga4_daily (property_id, metric_date DESC);

-- Dataset B: date + source + medium (the table GA4's free UI makes painful).
CREATE TABLE IF NOT EXISTS ga4_source_daily (
  property_id     TEXT NOT NULL REFERENCES ga4_properties(property_id) ON DELETE CASCADE,
  metric_date     DATE NOT NULL,
  source          TEXT NOT NULL,
  medium          TEXT NOT NULL,
  sessions        INTEGER NOT NULL DEFAULT 0,
  active_users    INTEGER NOT NULL DEFAULT 0,
  conversions     DOUBLE PRECISION NOT NULL DEFAULT 0,
  engagement_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
  synced_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (property_id, metric_date, source, medium)
);

CREATE INDEX IF NOT EXISTS ga4_source_daily_date_idx
  ON ga4_source_daily (property_id, metric_date DESC);

-- Run log, same lifecycle shape as seo_sync_runs so the status card is reusable.
CREATE TABLE IF NOT EXISTS ga4_sync_runs (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id    TEXT NOT NULL REFERENCES ga4_properties(property_id) ON DELETE CASCADE,
  sync_type      TEXT NOT NULL CHECK (sync_type IN ('scheduled','manual','backfill')),
  status         TEXT NOT NULL CHECK (status IN ('running','success','partial','failed')),
  start_date     DATE NOT NULL,
  end_date       DATE NOT NULL,
  started_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at   TIMESTAMPTZ,
  channel_rows_synced INTEGER NOT NULL DEFAULT 0,
  source_rows_synced  INTEGER NOT NULL DEFAULT 0,
  error_message  TEXT,
  metadata       JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS ga4_sync_runs_started_idx
  ON ga4_sync_runs (property_id, started_at DESC);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
-- Config: operators manage it from the UI. Metrics + run log are machine-written
-- by the service role (which bypasses RLS); authenticated may only read them.

ALTER TABLE ga4_properties    ENABLE ROW LEVEL SECURITY;
ALTER TABLE ga4_daily         ENABLE ROW LEVEL SECURITY;
ALTER TABLE ga4_source_daily  ENABLE ROW LEVEL SECURITY;
ALTER TABLE ga4_sync_runs     ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_all_ga4_properties" ON ga4_properties;
CREATE POLICY "authenticated_all_ga4_properties"
  ON ga4_properties FOR ALL TO authenticated
  USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "authenticated_select_ga4_daily" ON ga4_daily;
CREATE POLICY "authenticated_select_ga4_daily"
  ON ga4_daily FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "authenticated_select_ga4_source_daily" ON ga4_source_daily;
CREATE POLICY "authenticated_select_ga4_source_daily"
  ON ga4_source_daily FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "authenticated_select_ga4_sync_runs" ON ga4_sync_runs;
CREATE POLICY "authenticated_select_ga4_sync_runs"
  ON ga4_sync_runs FOR SELECT TO authenticated USING (TRUE);
