-- Tables for savings accounts, envelopes, and real estate assets
-- so the daily-snapshot edge function can compute net worth server-side.

CREATE TABLE IF NOT EXISTS savings_accounts (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  rate numeric(6,2) NOT NULL DEFAULT 0,
  ceiling numeric(14,2) NOT NULL DEFAULT 0,
  balance numeric(14,2) NOT NULL DEFAULT 0
);

ALTER TABLE savings_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_savings_accounts" ON savings_accounts;
CREATE POLICY "anon_select_savings_accounts" ON savings_accounts FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_savings_accounts" ON savings_accounts;
CREATE POLICY "anon_insert_savings_accounts" ON savings_accounts FOR INSERT
  TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_savings_accounts" ON savings_accounts;
CREATE POLICY "anon_update_savings_accounts" ON savings_accounts FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_savings_accounts" ON savings_accounts;
CREATE POLICY "anon_delete_savings_accounts" ON savings_accounts FOR DELETE
  TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS envelopes (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'investissement',
  balance numeric(14,2) NOT NULL DEFAULT 0
);

ALTER TABLE envelopes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_envelopes" ON envelopes;
CREATE POLICY "anon_select_envelopes" ON envelopes FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_envelopes" ON envelopes;
CREATE POLICY "anon_insert_envelopes" ON envelopes FOR INSERT
  TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_envelopes" ON envelopes;
CREATE POLICY "anon_update_envelopes" ON envelopes FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_envelopes" ON envelopes;
CREATE POLICY "anon_delete_envelopes" ON envelopes FOR DELETE
  TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS real_estate_assets (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  estimated_value numeric(14,2) NOT NULL DEFAULT 0,
  remaining_credit numeric(14,2) NOT NULL DEFAULT 0
);

ALTER TABLE real_estate_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_real_estate" ON real_estate_assets;
CREATE POLICY "anon_select_real_estate" ON real_estate_assets FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_real_estate" ON real_estate_assets;
CREATE POLICY "anon_insert_real_estate" ON real_estate_assets FOR INSERT
  TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_real_estate" ON real_estate_assets;
CREATE POLICY "anon_update_real_estate" ON real_estate_assets FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_real_estate" ON real_estate_assets;
CREATE POLICY "anon_delete_real_estate" ON real_estate_assets FOR DELETE
  TO anon, authenticated USING (true);
