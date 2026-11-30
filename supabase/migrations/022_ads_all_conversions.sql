-- Growth dashboard — store Ads "all conversions" alongside primary conversions.
--
-- Why: `metrics.conversions` only counts conversion actions that are included in
-- the Conversions column. On this account every action has
-- `include_in_conversions_metric = false` (and the Google Ads API refuses to
-- mutate that field — it is read-only), so `conversions` is 0 for every row while
-- `metrics.all_conversions` reports the real activity: website leads, clicks to
-- call, directions and Google-hosted engagements.
--
-- Keeping both columns preserves the distinction instead of redefining one:
--   conversions      = the primary metric the account is configured to count
--   all_conversions  = everything Ads recorded, whatever the configuration
-- The dashboard reads all_conversions and labels it as such; a later account fix
-- (include the lead action in the Conversions column) makes `conversions` agree.

ALTER TABLE ads_campaign_daily
  ADD COLUMN IF NOT EXISTS all_conversions DOUBLE PRECISION NOT NULL DEFAULT 0;

COMMENT ON COLUMN ads_campaign_daily.conversions IS
  'Ads metrics.conversions — only counts actions configured in the Conversions column.';
COMMENT ON COLUMN ads_campaign_daily.all_conversions IS
  'Ads metrics.all_conversions — every recorded conversion, including actions excluded from the Conversions column.';
