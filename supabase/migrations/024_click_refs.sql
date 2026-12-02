-- 024 — click refs: tie a WhatsApp conversation back to the ad click
--
-- The landing page knows the click (gclid, campaign id, landing page, GA4 session)
-- and then throws it away: the customer is handed to WhatsApp, and the only thing
-- that survives is a coarse `[Ref: GADS]` tag typed by nobody in particular. When
-- an operator creates the lead by hand an hour later, the campaign, the ad group
-- and the landing page are already unrecoverable.
--
-- This table keeps the click. The landing page writes one row per paid session and
-- prints a short token in the WhatsApp message; the operator pastes the token into
-- the lead form and the dashboard resolves campaign, page, time and gclid from the
-- row. The token is a join key, never a claim: a row is authoritative only if it
-- carries a gclid.
--
-- Why a token and not the gclid itself: the message text is editable. A 40-character
-- gclid would never survive; `G-8FQ2XK` does, more often than not. The row exists on
-- our side either way, so a deleted token costs the join and nothing else.
--
-- Retention: the cron prunes rows older than 90 days. `phone` is stored only when
-- the visitor typed one into the estimator, and exists solely to let an operator
-- recover a click whose token was deleted.

CREATE TABLE IF NOT EXISTS click_refs (
  token           TEXT PRIMARY KEY
                  CHECK (token ~ '^G-[0-9A-HJKMNP-TV-Z]{7}$'),
  -- Identity of the click. `gclid` is what Ads itself counts; the rest are the
  -- auto-tagging companions that survive on the landing URL.
  gclid           TEXT,
  gbraid          TEXT,
  wbraid          TEXT,
  gad_campaign_id TEXT,
  gad_source      TEXT,
  -- Manual UTM tagging, if a future ad ever sends any.
  utm_source      TEXT,
  utm_medium      TEXT,
  utm_campaign    TEXT,
  utm_content     TEXT,
  utm_term        TEXT,
  -- Context the operator recognises in the form preview.
  landing_page    TEXT,
  session_id      TEXT,
  client_id       TEXT,
  source_section  TEXT,
  -- Recovery key when the message was edited. Normalised `08…` form, same as
  -- leads/customers, so a lookup matches regardless of how it was typed.
  phone           TEXT,
  -- Set once a lead claims the click: by the site's own intake (session id match)
  -- or by an operator pasting the token. A second lead must not claim it again.
  consumed_by     UUID REFERENCES leads(id) ON DELETE SET NULL,
  consumed_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE click_refs IS
  'One row per paid landing session: the click identity behind the short [Ref: G-…] token printed in WhatsApp messages. Written by /api/leads/touch, read by the manual lead form, pruned after 90 days.';
COMMENT ON COLUMN click_refs.consumed_by IS
  'Lead that claimed this click. NULL means no lead has been linked — which is a click that produced no conversation, or one whose token was never pasted.';
COMMENT ON COLUMN click_refs.phone IS
  'Estimator phone captured at the click, when the visitor typed one. Recovery key for leads whose token was edited out of the message.';

-- Operator lookup by phone ("recent clicks") — only rows that can still be claimed.
CREATE INDEX IF NOT EXISTS click_refs_phone_idx
  ON click_refs (phone, created_at DESC)
  WHERE phone IS NOT NULL;

-- Kept for the join back to GA4; consumption itself is keyed on the token.
CREATE INDEX IF NOT EXISTS click_refs_session_idx
  ON click_refs (session_id)
  WHERE session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS click_refs_created_idx
  ON click_refs (created_at DESC);

-- "Did any lead come from this click?" — the honest click-to-lead denominator.
CREATE INDEX IF NOT EXISTS click_refs_unconsumed_idx
  ON click_refs (created_at DESC)
  WHERE consumed_by IS NULL;

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
-- Writes come from the public touch endpoint and the intake route through the
-- service role, which bypasses RLS. Operators may read the table and stamp
-- consumption from the lead form; they may never insert or delete.

ALTER TABLE click_refs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_click_refs" ON click_refs;
CREATE POLICY "authenticated_select_click_refs"
  ON click_refs FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "authenticated_update_click_refs" ON click_refs;
CREATE POLICY "authenticated_update_click_refs"
  ON click_refs FOR UPDATE TO authenticated USING (TRUE) WITH CHECK (TRUE);
