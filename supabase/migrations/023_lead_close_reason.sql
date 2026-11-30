-- 023 — close reasons on leads
--
-- Until now a lead could only reach `closed_lost` by marking one of its proposals
-- lost (ProposalActionPanel). A lead that died at `new` — customer never replied,
-- no survey, no proposal — had no close path in the UI, and the lost-reason report
-- (built from proposals.closed_at) could not see it at all: the lead just sat in
-- the funnel forever.
--
-- This gives the lead its own loss record, so a deal closed at ANY non-terminal
-- stage is a first-class loss with a reason. Proposals remain the authority for a
-- proposal-level loss; the lead row is the authority for the deal.

ALTER TABLE leads ADD COLUMN IF NOT EXISTS closed_at     TIMESTAMPTZ;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS closed_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_leads_closed_at
  ON leads (closed_at)
  WHERE closed_at IS NOT NULL;

-- Backfill existing closed_lost leads from their most recent lost/expired proposal,
-- so history reports exactly as it did before this migration (a lead closed via the
-- proposal panel keeps that proposal's timestamp and reason). Rows with no lost
-- proposal have no knowable close date and are left NULL on purpose — inventing one
-- would misattribute a loss to the wrong month.
UPDATE leads l
SET closed_at     = src.closed_at,
    closed_reason = src.closed_reason
FROM (
  SELECT DISTINCT ON (lead_id)
         lead_id,
         COALESCE(closed_at, created_at) AS closed_at,
         closed_reason
  FROM proposals
  WHERE status IN ('lost', 'expired')
  ORDER BY lead_id, COALESCE(closed_at, created_at) DESC
) src
WHERE l.id = src.lead_id
  AND l.status = 'closed_lost'
  AND l.closed_at IS NULL;

-- ── Stamp the lead's own loss metadata ───────────────────────────────────────
-- BEFORE the existing trigger so close_draft_proposals_on_lead_lost() sees the
-- stamped value and copies the operator's reason onto the proposals it closes.
CREATE OR REPLACE FUNCTION stamp_lead_closed_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'closed_lost' AND OLD.status IS DISTINCT FROM 'closed_lost' THEN
    NEW.closed_at := COALESCE(NEW.closed_at, NOW());
  ELSIF NEW.status IS DISTINCT FROM 'closed_lost' THEN
    -- Re-opened: stale loss metadata must not follow the lead back into the funnel.
    NEW.closed_at     := NULL;
    NEW.closed_reason := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_stamp_lead_closed_at ON leads;
CREATE TRIGGER trg_stamp_lead_closed_at
  BEFORE UPDATE OF status ON leads
  FOR EACH ROW EXECUTE FUNCTION stamp_lead_closed_at();

-- ── Proposals inherit the lead's reason instead of a synthetic one ───────────
-- Previously every auto-closed proposal was stamped 'Lead closed as lost', which
-- made a lead closed at `estimating` lose the reason the operator actually picked.
-- A proposal-level loss still writes its own reason first (see ProposalActionPanel):
-- those rows are already 'lost' by the time this runs, so they are not overwritten.
CREATE OR REPLACE FUNCTION close_draft_proposals_on_lead_lost()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'closed_lost' AND OLD.status IS DISTINCT FROM 'closed_lost' THEN
    UPDATE proposals
    SET
      status        = 'lost',
      closed_at     = COALESCE(NEW.closed_at, NOW()),
      closed_reason = COALESCE(NEW.closed_reason, 'Lead closed as lost')
    WHERE lead_id = NEW.id
      AND status IN ('draft', 'sent', 'negotiating');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
