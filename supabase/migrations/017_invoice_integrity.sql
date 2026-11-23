-- ============================================================
-- 017 — Invoice integrity: payment targeting, termin allocation, container total
-- ============================================================
-- Two invariants, and nothing else. Real-world shapes that are LEGAL and must
-- never be flagged or blocked:
--   * a job with no invoice at all;
--   * an invoice that is never split (standalone, its own leaf);
--   * any split ratio / any number of termins (not just 30/70, not just two);
--   * termins that sum to LESS than the master (DP issued, the rest not billed yet);
--   * partial payments, cancelled termins, payments taken before a split happened,
--     refunds, and an overpayment on the last open termin.
--
--   Invariant A — cash lands on the termin that owes it:
--     a settled leaf must not absorb a payment while another leaf of the same job
--     still owes money. (Refunds are money leaving → exempt. When nothing owes,
--     any leaf stays valid, so late/rounding payments still have a home.)
--
--   Invariant B — termin allocation never exceeds the master:
--     Σ live (non-cancelled) child totals ≤ master total. Under is legal.
--
-- Plus: a master that HAS children is a container whose total is derived from
-- `jobs.revenue` (a job adjustment must not leave it stale), and every payment
-- reassignment is written to `job_timeline`.
--
-- Run order: apply this AFTER the existing data is clean — Invariant B is a hard
-- error, and a half-repaired over-allocation would block the next termin edit.
-- Preview the container backfill (step 0) before running it.

-- ============================================================
-- 0. PREVIEW ONLY — what the container backfill (step 3's DO block) would rewrite.
--    Nothing to change → the DO block is a no-op for you.
-- ============================================================
-- SELECT i.job_id, i.invoice_number, i.total_amount AS current_total,
--        j.revenue AS job_revenue, i.paid_amount
-- FROM invoices i
-- JOIN jobs j ON j.id = i.job_id
-- WHERE i.parent_invoice_id IS NULL
--   AND i.status <> 'cancelled'
--   AND EXISTS (SELECT 1 FROM invoices c WHERE c.parent_invoice_id = i.id AND c.status <> 'cancelled')
--   AND i.total_amount <> GREATEST(j.revenue, i.paid_amount);

-- ============================================================
-- 1. Invariant A — replace the leaf-only payment guard (007) with the fuller rule
-- ============================================================
CREATE OR REPLACE FUNCTION assert_payment_on_leaf_invoice()
RETURNS TRIGGER AS $$
DECLARE
  target_invoice invoices%ROWTYPE;
  owes_elsewhere BOOLEAN;
BEGIN
  IF NEW.invoice_id IS NULL THEN
    RETURN NEW;                              -- job-level payment (no invoice yet)
  END IF;

  SELECT * INTO target_invoice FROM invoices WHERE id = NEW.invoice_id;
  IF NOT FOUND THEN
    RETURN NEW;                              -- FK will raise if it truly does not exist
  END IF;

  -- Leaves only: never a master that has children (unchanged from 007).
  IF EXISTS (SELECT 1 FROM invoices c WHERE c.parent_invoice_id = NEW.invoice_id) THEN
    RAISE EXCEPTION 'Payment cannot attach to master invoice % (it has children). Attach to a child termin.',
      target_invoice.invoice_number;
  END IF;

  -- Invariant A: don't let a settled termin absorb cash while another termin of
  -- the same job still owes it. This is the mis-target that leaves a real termin
  -- looking unpaid and the settled one over-applied.
  IF NEW.payment_type <> 'refund'
     AND target_invoice.status NOT IN ('cancelled', 'overdue')
     AND target_invoice.paid_amount >= target_invoice.total_amount THEN
    SELECT EXISTS (
      SELECT 1
      FROM invoices o
      WHERE o.job_id = target_invoice.job_id
        AND o.id <> target_invoice.id
        AND o.status NOT IN ('cancelled', 'overdue')
        AND NOT EXISTS (SELECT 1 FROM invoices ch WHERE ch.parent_invoice_id = o.id)  -- leaves only
        AND o.paid_amount < o.total_amount
    ) INTO owes_elsewhere;

    IF owes_elsewhere THEN
      RAISE EXCEPTION 'Invoice % is already settled and another termin on this job still owes money. Target that termin instead.',
        target_invoice.invoice_number;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public, pg_catalog;
-- The before_payment_leaf_check trigger (007) is unchanged and now calls this body.

-- ============================================================
-- 2. Invariant B — termin allocation cannot exceed the master total
-- ============================================================
-- Fires on INSERT and on total_amount / parent_invoice_id writes only. Deliberately
-- NOT on `status` writes: recompute_invoice_paid() updates status, and a job whose
-- revenue was just cut (master < termins, a legal resting state until the operator
-- edits a termin) must not fail an unrelated payment recompute.
CREATE OR REPLACE FUNCTION assert_termin_within_master()
RETURNS TRIGGER AS $$
DECLARE
  master_total  BIGINT;
  live_siblings BIGINT;
BEGIN
  IF NEW.parent_invoice_id IS NULL OR NEW.status = 'cancelled' THEN
    RETURN NEW;                              -- standalone invoice / cancelled termin
  END IF;

  SELECT total_amount INTO master_total FROM invoices WHERE id = NEW.parent_invoice_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM(total_amount), 0) INTO live_siblings
  FROM invoices
  WHERE parent_invoice_id = NEW.parent_invoice_id
    AND id <> NEW.id
    AND status <> 'cancelled';

  IF live_siblings + NEW.total_amount > master_total THEN
    RAISE EXCEPTION 'Termin totals (%) would exceed the master total (%). Raise the job revenue (adjustment) first, or lower another termin.',
      live_siblings + NEW.total_amount, master_total;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public, pg_catalog;

DROP TRIGGER IF EXISTS before_termin_within_master ON invoices;
CREATE TRIGGER before_termin_within_master
  BEFORE INSERT OR UPDATE OF total_amount, parent_invoice_id ON invoices
  FOR EACH ROW EXECUTE FUNCTION assert_termin_within_master();

-- ============================================================
-- 3. A master WITH children is a container: total = jobs.revenue
-- ============================================================
-- Job adjustments change jobs.revenue but never touch invoices, so a grand total
-- edited by hand (or simply left behind) drifts below the termins it totals.
-- GREATEST(..., paid_amount) keeps the 013 floor (total >= paid) intact when a
-- discount lands after cash was collected; the integrity view flags the remainder.
CREATE OR REPLACE FUNCTION sync_split_master_total(p_job_id UUID)
RETURNS VOID AS $$
DECLARE
  rev BIGINT;
BEGIN
  SELECT revenue INTO rev FROM jobs WHERE id = p_job_id;
  IF rev IS NULL OR rev <= 0 THEN
    RETURN;                                  -- 013 forbids total <= 0; leave it to the view
  END IF;

  UPDATE invoices m
  SET total_amount = GREATEST(rev, m.paid_amount)
  WHERE m.job_id = p_job_id
    AND m.parent_invoice_id IS NULL
    AND m.status NOT IN ('cancelled', 'overdue')
    AND EXISTS (                               -- only containers; a standalone keeps its own total
      SELECT 1 FROM invoices c
      WHERE c.parent_invoice_id = m.id AND c.status <> 'cancelled'
    )
    AND m.total_amount IS DISTINCT FROM GREATEST(rev, m.paid_amount);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog;

CREATE OR REPLACE FUNCTION sync_master_on_job_revenue()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.revenue IS DISTINCT FROM OLD.revenue THEN
    PERFORM sync_split_master_total(NEW.id);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog;

-- No column list on purpose: jobs.revenue is written both by the AFTER trigger on
-- job_adjustments (006) and by the BEFORE trigger that mirrors base_revenue, and
-- only the latter path would be missed by `UPDATE OF revenue`.
DROP TRIGGER IF EXISTS after_job_revenue_sync_master ON jobs;
CREATE TRIGGER after_job_revenue_sync_master
  AFTER UPDATE ON jobs
  FOR EACH ROW EXECUTE FUNCTION sync_master_on_job_revenue();

-- Backfill existing containers (see step 0 for the preview).
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT id FROM jobs LOOP
    PERFORM sync_split_master_total(r.id);
  END LOOP;
END $$;

-- ============================================================
-- 4. Audit: every payment reassignment lands on the job timeline
-- ============================================================
CREATE OR REPLACE FUNCTION log_payment_invoice_reassignment()
RETURNS TRIGGER AS $$
DECLARE
  old_no TEXT;
  new_no TEXT;
BEGIN
  IF NEW.invoice_id IS NOT DISTINCT FROM OLD.invoice_id THEN
    RETURN NULL;
  END IF;

  SELECT invoice_number INTO old_no FROM invoices WHERE id = OLD.invoice_id;
  SELECT invoice_number INTO new_no FROM invoices WHERE id = NEW.invoice_id;

  INSERT INTO job_timeline (job_id, event_type, notes, logged_by)
  VALUES (
    NEW.job_id,
    'payment_reassigned',
    format('%s → %s (%s)', COALESCE(old_no, 'job-level'), COALESCE(new_no, 'job-level'),
           to_char(NEW.amount, 'FM999G999G999G999')),
    auth.uid()
  );
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog;

DROP TRIGGER IF EXISTS after_payment_reassignment_audit ON payments;
CREATE TRIGGER after_payment_reassignment_audit
  AFTER UPDATE OF invoice_id ON payments
  FOR EACH ROW EXECUTE FUNCTION log_payment_invoice_reassignment();

-- ============================================================
-- 5. Drift detector — Invariants A and B only, plus trigger-gap checks.
--    Deliberately silent about: jobs without invoices, unsplit invoices, splits
--    that under-allocate, and any particular ratio.
-- ============================================================
CREATE OR REPLACE VIEW invoice_integrity_issues
WITH (security_invoker = true) AS
SELECT 'overpaid_leaf'::TEXT AS issue,
       i.job_id,
       i.id AS invoice_id,
       i.invoice_number,
       format('paid %s > total %s', i.paid_amount, i.total_amount) AS detail
FROM invoices i
WHERE i.status NOT IN ('cancelled', 'overdue')
  AND NOT EXISTS (SELECT 1 FROM invoices c WHERE c.parent_invoice_id = i.id)
  AND i.paid_amount > i.total_amount

UNION ALL

SELECT 'termin_over_allocation',
       m.job_id,
       m.id,
       m.invoice_number,
       format('termins %s > master %s', s.live_total, m.total_amount)
FROM invoices m
JOIN LATERAL (
  SELECT COALESCE(SUM(c.total_amount), 0) AS live_total, COUNT(*) AS live_count
  FROM invoices c
  WHERE c.parent_invoice_id = m.id AND c.status <> 'cancelled'
) s ON s.live_count > 0
WHERE m.parent_invoice_id IS NULL
  AND m.status NOT IN ('cancelled', 'overdue')
  AND s.live_total > m.total_amount

UNION ALL

-- Should be impossible: recompute_invoice_paid() derives status on every write.
SELECT 'stale_status',
       i.job_id,
       i.id,
       i.invoice_number,
       format('status %s but paid %s / total %s', i.status, i.paid_amount, i.total_amount)
FROM invoices i
WHERE i.status NOT IN ('cancelled', 'overdue')
  AND i.status IS DISTINCT FROM CASE
        WHEN i.paid_amount >= i.total_amount THEN 'paid'
        WHEN i.paid_amount > 0 THEN 'partially_paid'
        ELSE 'sent'
      END

UNION ALL

-- Money attached to another job's invoice.
SELECT 'payment_invoice_job_mismatch',
       p.job_id,
       i.id,
       i.invoice_number,
       format('payment job %s ≠ invoice job %s (%s)', p.job_id, i.job_id, p.id)
FROM payments p
JOIN invoices i ON i.id = p.invoice_id
WHERE i.job_id <> p.job_id;

-- ============================================================
-- Verify after applying
-- ============================================================
-- SELECT * FROM invoice_integrity_issues ORDER BY issue, job_id;
-- SELECT job_id, invoice_number, total_amount, paid_amount, status
-- FROM invoices WHERE parent_invoice_id IS NULL AND status <> 'cancelled'
-- ORDER BY job_id;
