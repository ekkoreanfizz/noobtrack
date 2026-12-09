CREATE TABLE IF NOT EXISTS net_worth_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  snap_date date NOT NULL,
  total_net_worth numeric(14,2) NOT NULL,
  savings numeric(14,2) NOT NULL DEFAULT 0,
  investments numeric(14,2) NOT NULL DEFAULT 0,
  employee_savings numeric(14,2) NOT NULL DEFAULT 0,
  real_estate numeric(14,2) NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT unique_nw_snap_date UNIQUE (snap_date)
);

CREATE INDEX IF NOT EXISTS idx_net_worth_snapshots_date ON net_worth_snapshots (snap_date);

ALTER TABLE net_worth_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_nw_snapshots" ON net_worth_snapshots;
CREATE POLICY "anon_select_nw_snapshots" ON net_worth_snapshots FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_nw_snapshots" ON net_worth_snapshots;
CREATE POLICY "anon_insert_nw_snapshots" ON net_worth_snapshots FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_nw_snapshots" ON net_worth_snapshots;
CREATE POLICY "anon_update_nw_snapshots" ON net_worth_snapshots FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_nw_snapshots" ON net_worth_snapshots;
CREATE POLICY "anon_delete_nw_snapshots" ON net_worth_snapshots FOR DELETE
  TO anon, authenticated USING (true);
