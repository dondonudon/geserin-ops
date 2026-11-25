-- Growth dashboard — Google Ads ingestion (plan PR 4, phase 2).
--
-- Numbered 019: 016–018 were taken after the plan was written (website lead
-- intake, invoice integrity, GA4).
--
-- cost_idr is BIGINT WHOLE RUPIAH, matching jobs.revenue — the plan's "BIGINT
-- minor units" is not what this database does. Ads reports cost_micros
-- (millionths), converted exactly once during normalization.
--
-- conversions is DOUBLE PRECISION for the same reason as ga4_daily: Ads
-- conversions are fractional when the account counts cross-device or
-- value-based conversions.

CREATE TABLE IF NOT EXISTS ads_customers (
  customer_id TEXT PRIMARY KEY,               -- 10-digit account id, no dashes
  label       TEXT NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ads_campaign_daily (
  customer_id   TEXT NOT NULL REFERENCES ads_customers(customer_id) ON DELETE CASCADE,
  metric_date   DATE NOT NULL,
  campaign_id   TEXT NOT NULL,
  campaign_name TEXT NOT NULL DEFAULT '',
  impressions   BIGINT NOT NULL DEFAULT 0,
  clicks        BIGINT NOT NULL DEFAULT 0,
  cost_idr      BIGINT NOT NULL DEFAULT 0,
  conversions   DOUBLE PRECISION NOT NULL DEFAULT 0,
  synced_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, metric_date, campaign_id)
);

CREATE INDEX IF NOT EXISTS ads_campaign_daily_date_idx
  ON ads_campaign_daily (customer_id, metric_date DESC);

CREATE TABLE IF NOT EXISTS ads_sync_runs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id      TEXT NOT NULL REFERENCES ads_customers(customer_id) ON DELETE CASCADE,
  sync_type        TEXT NOT NULL CHECK (sync_type IN ('scheduled','manual','backfill')),
  -- 'skipped' exists so a deployment with no Ads credentials, or an account with
  -- no active campaign, records a *reason* instead of a failure. This is what
  -- lets the platform sit dormant and come alive on its own.
  status           TEXT NOT NULL CHECK (status IN ('running','success','partial','failed','skipped')),
  start_date       DATE NOT NULL,
  end_date         DATE NOT NULL,
  started_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at     TIMESTAMPTZ,
  campaign_rows_synced INTEGER NOT NULL DEFAULT 0,
  error_message    TEXT,
  metadata         JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS ads_sync_runs_started_idx
  ON ads_sync_runs (customer_id, started_at DESC);

ALTER TABLE ads_customers      ENABLE ROW LEVEL SECURITY;
ALTER TABLE ads_campaign_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE ads_sync_runs      ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_all_ads_customers" ON ads_customers;
CREATE POLICY "authenticated_all_ads_customers"
  ON ads_customers FOR ALL TO authenticated
  USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "authenticated_select_ads_campaign_daily" ON ads_campaign_daily;
CREATE POLICY "authenticated_select_ads_campaign_daily"
  ON ads_campaign_daily FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "authenticated_select_ads_sync_runs" ON ads_sync_runs;
CREATE POLICY "authenticated_select_ads_sync_runs"
  ON ads_sync_runs FOR SELECT TO authenticated USING (TRUE);
