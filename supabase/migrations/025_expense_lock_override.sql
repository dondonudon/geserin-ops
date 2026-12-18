-- ============================================================
-- 025 — Per-job override of the job-expense lock
-- ============================================================
-- Once a job is settled and the grace window (migration 015) has passed, its
-- expenses lock. An operator may need to log a late cost anyway, so a job can
-- carry an explicit override that keeps its expense ledger open.
--
-- jobs.expense_lock_override = TRUE  -> is_job_expenses_locked() returns FALSE
--                                      for the settled-job lock (conditions 2/3).
-- A CANCELLED job stays locked regardless: the override never reopens it.
-- The switch is deliberately off by default and flipped only through a
-- confirmation dialog in the UI, which also writes a job_timeline audit row.
-- Re-creates is_job_expenses_locked() in place; the trigger needs no change.

ALTER TABLE jobs
  ADD COLUMN IF NOT EXISTS expense_lock_override BOOLEAN NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION is_job_expenses_locked(p_job_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  j            jobs%ROWTYPE;
  master       invoices%ROWTYPE;
  has_master   BOOLEAN;
  total_paid   BIGINT;
  settled_date DATE;
  today_jkt    DATE;
  grace_days   INT;
BEGIN
  IF p_job_id IS NULL THEN RETURN FALSE; END IF;

  SELECT * INTO j FROM jobs WHERE id = p_job_id;
  IF NOT FOUND THEN RETURN FALSE; END IF;

  -- (1) Cancelled job — lock immediately, no grace period, not overridable.
  IF j.status = 'cancelled' THEN RETURN TRUE; END IF;

  -- (1b) Operator explicitly kept this job's expenses open.
  IF j.expense_lock_override THEN RETURN FALSE; END IF;

  today_jkt := (NOW() AT TIME ZONE 'Asia/Jakarta')::date;

  -- Read grace window from settings; fall back to 3 days if missing or non-numeric.
  BEGIN
    SELECT value::int INTO grace_days FROM system_settings WHERE key = 'expense_grace_days';
  EXCEPTION WHEN others THEN
    grace_days := 3;
  END;
  IF grace_days IS NULL THEN grace_days := 3; END IF;

  -- at most one active top-level invoice per job (idx_invoices_one_toplevel_per_job)
  SELECT * INTO master
  FROM invoices
  WHERE job_id = p_job_id AND parent_invoice_id IS NULL AND status <> 'cancelled'
  LIMIT 1;
  has_master := FOUND;

  -- (2) Invoice fully paid — invoice total is source of truth when one exists.
  IF has_master THEN
    IF NOT (master.total_amount > 0 AND master.paid_amount >= master.total_amount) THEN
      RETURN FALSE; -- not yet settled
    END IF;
    SELECT MAX((paid_at AT TIME ZONE 'Asia/Jakarta')::date) INTO settled_date
    FROM payments WHERE job_id = p_job_id;
    IF settled_date IS NULL THEN RETURN TRUE; END IF; -- no timestamp to anchor grace: lock now
    RETURN (today_jkt - settled_date) > grace_days;
  END IF;

  -- (3) No active invoice, but payments already cover contracted revenue.
  SELECT COALESCE(SUM(CASE WHEN payment_type = 'refund' THEN -amount ELSE amount END), 0)
  INTO total_paid
  FROM payments WHERE job_id = p_job_id;

  IF NOT (COALESCE(j.revenue, 0) > 0 AND total_paid >= j.revenue) THEN
    RETURN FALSE; -- not yet settled
  END IF;
  SELECT MAX((paid_at AT TIME ZONE 'Asia/Jakarta')::date) INTO settled_date
  FROM payments WHERE job_id = p_job_id;
  IF settled_date IS NULL THEN RETURN TRUE; END IF;
  RETURN (today_jkt - settled_date) > grace_days;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_catalog;
