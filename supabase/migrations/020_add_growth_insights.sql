-- Growth advisor — generated insights (plan PR 7, phase 4).
--
-- Numbered 020: 018 and 019 went to GA4 and Google Ads.
--
-- Deliberately a *log*, not a cache. Every generation is a row: what was asked,
-- what came back, how long it took, and which model. An advisor whose output
-- cannot be traced to a run is an advisor nobody can debug when its advice turns
-- out to be wrong.
--
-- `signal_snapshot` stores the numbers the model was shown. The UI renders *those*
-- numbers next to the model's wording, so a stale insight cannot silently
-- misreport today's figures, and a past insight stays reproducible.
--
-- `status = 'failed'` is a first-class outcome: a timeout or a rate limit is
-- recorded with a code, so the panel can say "the last run failed" instead of
-- pretending nothing happened.

CREATE TABLE IF NOT EXISTS growth_insights (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_start    DATE NOT NULL,
  period_end      DATE NOT NULL,
  model           TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('completed', 'failed')),
  headline        TEXT,
  -- [{"signal_type": "...", "priority": "...", "why": "...", "action": "..."}]
  items           JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- The signals (type + metrics) the model was given for this run.
  signal_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Machine-readable failure reason; never the provider's raw message.
  error_code      TEXT,
  latency_ms      INTEGER,
  total_tokens    INTEGER,
  created_by      UUID REFERENCES auth.users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS growth_insights_period_idx
  ON growth_insights (period_start DESC, period_end DESC, created_at DESC);

ALTER TABLE growth_insights ENABLE ROW LEVEL SECURITY;

-- Same policy shape as the other growth tables: any authenticated operator may
-- read and write insights. There is no per-tenant boundary in this deployment —
-- this is a single-business dataset — and the alternative (service-role writes
-- from a server action) would be strictly worse.
DROP POLICY IF EXISTS "authenticated_all_growth_insights" ON growth_insights;
CREATE POLICY "authenticated_all_growth_insights"
  ON growth_insights FOR ALL TO authenticated
  USING (TRUE) WITH CHECK (TRUE);
