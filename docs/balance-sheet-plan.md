# Balance Sheet — Design Plan

**Status: deferred.** Nothing in this document is built. It exists so the work can be
sequenced correctly instead of attempted in one go, and so nobody generates a "balance sheet"
from today's schema.

**Trigger to start Phase 1:** the business needs to answer *"how much cash do we actually
have, and where did it go?"* — not *"what is the business worth"*. Phase 1 answers that on its
own and is the only honest route to a balance sheet.

---

## Context

`/reports` today produces a period P&L on an accrual basis (`src/lib/pnl.ts`), plus monthly
and yearly rollups. There is no balance sheet, and it is not a presentation gap — the data
does not exist.

A balance sheet is a **stock** statement: assets = liabilities + equity, *as of a date*. It is
built from the same primitives as a P&L but from a different dimension: not "what happened
during November" but "what do we hold and owe at 30 November".

### What a balance sheet needs, versus what exists

| Line | Needs | Exists? |
|---|---|---|
| Cash & bank | One row per real account; every receipt and payment assigned to one | ❌ `payments.method` is `'cash' \| 'transfer'` — a *kind*, not an account. Several bank accounts collapse into one value |
| Accounts receivable | Live invoice balances | ✅ `invoice_outstanding` (leaf-only since migration `007`) — this is the one line that is already correct |
| Accounts payable | Vendor bills, or expenses with a due date and an unpaid state | ❌ `expenses` has no `paid_at`/`paid` notion; spend is assumed settled on `incurred_at` |
| Fixed assets | Acquisition cost, acquisition date, useful life, accumulated depreciation | ❌ `fleet` is a directory of **vehicle hire vendors** (`contact_person`, `bank_account`, `rate_assumptions`) — not a register of owned vehicles. No cost, no ownership flag, no depreciation |
| Loans / liabilities | Lender, principal, schedule | ❌ Nothing |
| Equity / retained earnings | Contributions, draws, period closes carried forward | ❌ Nothing |
| Tax payable (PPN/PPh) | Tax charged on proposals/invoices, tax paid on expenses | ❌ No tax field anywhere in the schema |

So a balance sheet generated today would have exactly **one** true line (AR) and would have to
invent equity to balance. That is not a report, it is a plausible-looking fiction.

---

## The accounting constraint that decides the sequence

Equity is normally the **residual**: `equity = assets − liabilities`. That is legitimate
arithmetic *only when assets and liabilities are complete*. When they are not, the residual
silently absorbs every omission — missing AP, a leased vehicle, an unpaid supplier — and the
statement still "balances", which is exactly what makes it dangerous.

> Equity as a residual is honest once assets and liabilities are complete. Before that, it is a
> plug. Sequence the work so it is never the second thing built.

The practical consequence: **you cannot ship a balance sheet in one phase.** You ship cash
first, then completeness, then the statement. Partially-built statements must carry an explicit
imbalance figure rather than a balancing plug.

---

## Design decisions

### Confirmed

1. **No balance sheet is produced until Phases 1–3 are done.** No "preview" statement, no
   "estimated cash" derived from `payments` totals alone — a single cash number with no account
   breakdown is not a cash position.
2. **The register is account-based, not method-based.** `method` stays as a coarse attribute
   for legacy rows; it is never mapped onto accounts.
3. **Depreciation never enters `expenses`.** It is a non-cash charge and would corrupt every
   profit figure in the app (see Traps).
4. **The statement surfaces imbalance.** A `difference` field is rendered, not hidden. A
   balance sheet that cannot balance is telling you something is unrecorded — that is
   information, not an error to be smoothed over.

### Proposed, needs sign-off

5. Opening balances are **declared**, not derived. The project's history is a shared Indo Mover
   archive (see `docs/indo-mover-decommission.md`) with no account data; historical cash
   position is unknowable from these tables and must not be back-filled with guesses.
6. Fiscal year = calendar year (matches `revenue_targets`, monthly reporting, and the yearly
   report).
7. One currency (IDR, `BIGINT`), one entity. No multi-entity consolidation.

---

## Phase 1 — Cash accounts register (the prerequisite)

Delivers: **cash position + cash flow statement.** Worth doing even if the balance sheet never
happens, which is why it goes first.

### Schema

```sql
-- Real places money sits. Opening balance is declared at a go-live date; it is not derived.
CREATE TABLE accounts (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name             TEXT NOT NULL UNIQUE,          -- "BCA Ops", "Cash box", "GoPay"
  kind             TEXT NOT NULL CHECK (kind IN ('cash','bank','ewallet')),
  opening_balance  BIGINT NOT NULL DEFAULT 0,     -- IDR, signed
  opening_date     DATE NOT NULL,                 -- go-live for this account
  is_active        BOOLEAN NOT NULL DEFAULT true,
  notes            TEXT,
  created_at       TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE payments ADD COLUMN account_id UUID REFERENCES accounts(id);
ALTER TABLE expenses ADD COLUMN account_id UUID REFERENCES accounts(id);

-- Moving money between own accounts must not read as income or as spend.
CREATE TABLE account_transfers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  to_account_id   UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  amount          BIGINT NOT NULL CHECK (amount > 0),
  transferred_at  DATE NOT NULL DEFAULT CURRENT_DATE,
  notes           TEXT,
  logged_by       UUID REFERENCES auth.users(id),
  created_at      TIMESTAMPTZ DEFAULT now(),
  CHECK (from_account_id <> to_account_id)
);
```

**Deliberately nullable at first.** Rows before `accounts.opening_date` have no knowable
account. Those rows are excluded from cash reporting and the exclusion is visible in the UI
("N pre-register payments, excluded"), rather than silently assumed into an account. Enforcing
`NOT NULL` immediately would force a fabricated backfill.

### Cash position, per account

```
balance(account) = opening_balance
                 + Σ CASE WHEN p.payment_type='refund' THEN -p.amount ELSE p.amount END
                   over payments on that account
                 + Σ transfers in
                 − Σ transfers out
                 − Σ expenses on that account     (only rows that moved money)
```

This is derivable entirely in SQL as a view (`account_balances`), so the UI never re-implements
it. It must stay a view — the same rule as `invoice_outstanding`: one definition, read
everywhere.

### App surfaces

- `src/lib/cash.ts` — pure `summarizeCash(accounts, movements)` mirroring `src/lib/pnl.ts`
  (single source of truth, unit-tested, no I/O).
- `/money` gains a **Cash** section: per-account balances + month cash-in/cash-out, net.
- A **cash flow statement** (operating / investing / financing is probably more structure than
  this business needs — start with in/out by category, which `expenses.category` already gives).

### Acceptance

- For every account: view balance == opening + movements, to the rupiah, for any date.
- A transfer changes no total; it only moves balance between accounts.
- Pre-register rows are excluded and counted, never assumed.

---

## Phase 2 — Completeness of liabilities

Delivers: a trustworthy "what do we owe" figure. Two candidate scopes:

**Scope A — unpaid expenses (cheap).** Add `paid_at DATE` and `paid_account_id` to `expenses`.
An expense is a liability between `incurred_at` and `paid_at`; cash moves only at `paid_at`.
This turns the expense table into a mini AP ledger with no new table.

**Scope B — real vendor bills (correct, more work).** `vendors` + `vendor_bills` +
`bill_payments`, because a supplier invoice often settles several expense lines at once.

Recommendation: **Scope A.** The business has no procurement workflow to justify Scope B, and
Scope A is the difference between "assumed paid" and "actually tracked", which is the whole
gap. Scope B is the upgrade path if supplier-invoice reconciliation becomes a real problem.

**Warning:** this phase changes the meaning of "settled" used by the job-expense lock
(`is_job_expenses_locked()`, `expense_grace_days`). See Traps 2.

---

## Phase 3 — Fixed assets & depreciation

Only if the business owns vehicles or other equipment. Currently there is no evidence it does
(`fleet` is a hire-vendor directory), so **verify before building**. If everything is hired per
job, skip this phase entirely and say so in the doc — that is a legitimate answer, and it keeps
`fleet` untouched.

If owned assets exist:

```sql
CREATE TABLE fixed_assets (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name             TEXT NOT NULL,
  category         TEXT NOT NULL,                  -- 'vehicle','equipment','other'
  acquisition_cost BIGINT NOT NULL CHECK (acquisition_cost > 0),
  acquired_at      DATE NOT NULL,
  useful_life_months INT NOT NULL CHECK (useful_life_months > 0),
  salvage_value    BIGINT NOT NULL DEFAULT 0,
  disposed_at      DATE,
  notes            TEXT
);

-- One row per asset per closed month. GENERATED, never hand-entered twice.
CREATE TABLE asset_depreciation (
  asset_id  UUID NOT NULL REFERENCES fixed_assets(id) ON DELETE RESTRICT,
  period    TEXT NOT NULL,                         -- 'YYYY-MM', same key as reporting
  amount    BIGINT NOT NULL CHECK (amount > 0),
  PRIMARY KEY (asset_id, period)
);
```

Depreciation is **not** an `expenses` row. It reduces the asset's book value and flows to the
P&L as a non-cash charge — a separate line the P&L would need to grow *without* touching
`job_profit_summary` (which must keep meaning "cash spend attributable to a job").

---

## Phase 4 — Equity, period close, carry-forward

- `equity_movements(id, kind 'contribution'|'draw', amount, occurred_at, notes)`.
- Retained earnings per closed year = that year's P&L result, carried forward. This requires a
  **period close** concept — currently reports recompute from live rows, so a closed year's
  profit would still change when a late expense lands (this is the same gap the P&L notes at
  `/reports/pl`). Minimum viable close: a `period_closes(year)` row that snapshots the yearly
  aggregate; reports for closed years read the snapshot.

---

## Phase 5 — The statement

`src/lib/balanceSheet.ts` — pure, `asOf: string`, same discipline as `pnl.ts`:

- Totals derive from views/functions, never recomputed in the UI.
- Emits `{ assets, liabilities, equity, difference }` where `difference = assets − liabilities −
  equity` **as computed**, rendered in the UI when non-zero. No plug.
- `/reports/balance-sheet` with an as-of date picker, plus a comparative column (prior year end).
- Prints via the existing `PrintButton` + `ReportPrintHeader` path (see the print conventions in
  `CLAUDE.md`) — no react-pdf twin.

### Acceptance criteria (definition of done)

1. `assets − liabilities − equity == 0` in integer rupiah at every as-of date, **or** the
   non-zero `difference` is displayed prominently with an explanation.
2. Per-account cash agrees with the movement ledger for any date.
3. AR equals `Σ invoice_outstanding.outstanding` on live leaves at the as-of date.
4. Every line on the statement is traceable to a table and a filter. No derived-by-estimate
   line, no "other" bucket standing in for an unknown.
5. The statement for a closed year is reproducible — the same inputs yield the same output.

---

## Traps that will break existing reporting

These are the reasons this cannot be done as one migration. Each one corrupts a number that
users already trust.

| # | Trap | Why it breaks | Mitigation |
|---|---|---|---|
| 1 | Adding depreciation as an `expenses` row | `job_profit_summary.actual_spend` sums **all** `expense_type='job'` rows, so depreciation would land inside job gross profit and make jobs look unprofitable | Keep depreciation in its own table; add it to the P&L as a separate non-cash line only |
| 2 | Introducing `paid_at` on `expenses` (Phase 2) | `is_job_expenses_locked()` and `expense_grace_days` currently treat `incurred_at` as the moment money moved; the lock fires on "fully paid" | Rework the lock against `paid_at`, and re-test the grace window (migration `015`) before shipping |
| 3 | Assuming `method='transfer'` maps to a bank account | Multiple bank accounts share one enum value; the mapping is unrecoverable | Never map. Only rows created after go-live carry `account_id` |
| 4 | Backfilling `account_id` on historical rows | The Indo Mover archive has no account data; any fill is invented | Leave NULL, exclude from cash reporting, show the excluded count |
| 5 | Treating a transfer between own accounts as income/expense | Doubles revenue and inflates spend | `account_transfers` table; cash flow nets it to zero |
| 6 | Forgetting refunds are signed | `payments.payment_type='refund'` is negative in `job_profit_summary`'s LATERAL; cash views must mirror that sign convention | Sum `CASE WHEN payment_type='refund' THEN -amount ELSE amount END` everywhere |
| 7 | Reading >1000 rows without pagination | PostgREST truncates silently; the statement would understate | Follow `src/lib/reporting-data.ts`: paginate every read |
| 8 | Double-counting AR via master + children invoices | A split invoice has a master and N children | Use `invoice_outstanding` (already leaf-only since `007`), never `invoices` directly |
| 9 | Summing `equity + assets` to force a balance | Hides missing liabilities forever | Never plug; display `difference` |

---

## Open questions

1. **Does the business own any vehicles/equipment?** If everything is hired per job, Phase 3 is
   deleted from the plan rather than deferred. (Blocking for Phase 3.)
2. **Is the business PKP / does it charge PPN?** No tax exists in the schema today. If it does
   charge PPN, that is a compliance problem independent of reporting, and "tax payable" becomes
   a Phase 2 line.
3. **Are there loans or leases?** A vehicle lease is a liability with a schedule — worth knowing
   before Phase 2 is scoped.
4. **What is the go-live date for opening balances?** Everything before it is unmodelled history.
5. **Does anyone need a *true accrual* balance sheet, or is "cash + receivables + payables" the
   actual decision-support need?** The latter is much cheaper and probably answers the same
   question.

---

## Explicitly out of scope

- Multi-entity / consolidated statements.
- Foreign currency and revaluation.
- Inventory (the business holds none — packing materials are consumed per job).
- Prepayments, accruals, deferred revenue beyond `paid_at` tracking.
- Bank feed / open-banking import. Accounts are registered manually and reconciled by hand.
- A chart of accounts. This is a **management** statement built from domain tables, not a
  general ledger. If a real chart of accounts is ever needed, that is a different project and
  this plan should be superseded, not extended.
