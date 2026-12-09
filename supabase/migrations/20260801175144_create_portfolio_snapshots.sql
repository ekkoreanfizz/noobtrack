/*
# Create portfolio_snapshots table (single-tenant, no auth)

1. New Tables
- `portfolio_snapshots`
  - `id` (uuid, primary key)
  - `snap_date` (date, not null — the calendar day this snapshot was recorded)
  - `total_value` (numeric, not null — total portfolio value in € on that day)
  - `total_cost` (numeric, not null — total cost basis in € on that day)
  - `dividends_annual` (numeric, default 0 — annual dividends in € on that day)
  - `created_at` (timestamptz, default now())
- Unique constraint on `snap_date` so only one snapshot per day.

2. Security
- Enable RLS on `portfolio_snapshots`.
- Allow anon + authenticated CRUD (single-tenant app, no sign-in screen).
- `USING (true)` / `WITH CHECK (true)` is acceptable because the data is intentionally shared/public.

3. Indexes
- Index on `snap_date` for fast date-range queries.
*/

CREATE TABLE IF NOT EXISTS portfolio_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  snap_date date NOT NULL,
  total_value numeric(14,2) NOT NULL,
  total_cost numeric(14,2) NOT NULL,
  dividends_annual numeric(14,2) NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT unique_snap_date UNIQUE (snap_date)
);

CREATE INDEX IF NOT EXISTS idx_portfolio_snapshots_date ON portfolio_snapshots (snap_date);

ALTER TABLE portfolio_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_snapshots" ON portfolio_snapshots;
CREATE POLICY "anon_select_snapshots" ON portfolio_snapshots FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_snapshots" ON portfolio_snapshots;
CREATE POLICY "anon_insert_snapshots" ON portfolio_snapshots FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_snapshots" ON portfolio_snapshots;
CREATE POLICY "anon_update_snapshots" ON portfolio_snapshots FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_snapshots" ON portfolio_snapshots;
CREATE POLICY "anon_delete_snapshots" ON portfolio_snapshots FOR DELETE
TO anon, authenticated USING (true);
