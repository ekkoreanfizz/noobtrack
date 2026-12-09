/*
# Multi-user auth with profile isolation (Aubin / Iris)

## Overview
Transforms the app from single-tenant (anon access) to multi-user with
profile separation. After login, the user picks "Aubin" or "Iris".
Each profile has completely separate financial data.

## 1. New Columns
Every data table gets two new columns:
- `user_id` (uuid, nullable, DEFAULT auth.uid(), FK to auth.users ON DELETE CASCADE)
  Nullable so existing anon rows survive the migration; the claim function
  assigns them to the first authenticated user.
- `profile` (text, DEFAULT 'aubin', CHECK IN ('aubin','iris'))
  Existing rows default to 'aubin'.

Tables affected (9):
- savings_accounts, envelopes, real_estate_assets
- holdings, broker_envelopes, broker_orders, dca_schedules
- portfolio_snapshots, net_worth_snapshots

## 2. Security — RLS overhaul
All existing `anon_*` policies (TO anon, authenticated USING (true)) are
DROPPED and replaced with authenticated-only policies:
- SELECT:  USING (auth.uid() = user_id)
- INSERT:  WITH CHECK (auth.uid() = user_id)
- UPDATE:  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)
- DELETE:  USING (auth.uid() = user_id)

This means only the logged-in user can see/modify their own rows.

## 3. Snapshot unique constraints
- portfolio_snapshots: drop UNIQUE(snap_date), add UNIQUE(snap_date, user_id, profile)
- net_worth_snapshots: drop UNIQUE(snap_date), add UNIQUE(snap_date, user_id, profile)

## 4. claim_existing_data() function
SECURITY DEFINER function callable by authenticated users. Assigns all
orphaned rows (user_id IS NULL) to the calling user with profile='aubin'.
Called once on first login to preserve existing data.

## 5. Important Notes
1. user_id is nullable because existing rows have no owner. New rows get
   auth.uid() via the column DEFAULT.
2. The frontend must include `profile` in all queries/upserts to filter
   and partition data correctly.
3. The daily-snapshot edge function must be updated to snapshot per
   (user_id, profile) pair.
*/

-- ── Helper: add columns to a table if they don't exist ──
DO $$
BEGIN
  -- savings_accounts
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'savings_accounts' AND column_name = 'user_id') THEN
    ALTER TABLE savings_accounts ADD COLUMN user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'savings_accounts' AND column_name = 'profile') THEN
    ALTER TABLE savings_accounts ADD COLUMN profile text NOT NULL DEFAULT 'aubin' CHECK (profile IN ('aubin','iris'));
  END IF;

  -- envelopes
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'envelopes' AND column_name = 'user_id') THEN
    ALTER TABLE envelopes ADD COLUMN user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'envelopes' AND column_name = 'profile') THEN
    ALTER TABLE envelopes ADD COLUMN profile text NOT NULL DEFAULT 'aubin' CHECK (profile IN ('aubin','iris'));
  END IF;

  -- real_estate_assets
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'user_id') THEN
    ALTER TABLE real_estate_assets ADD COLUMN user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'profile') THEN
    ALTER TABLE real_estate_assets ADD COLUMN profile text NOT NULL DEFAULT 'aubin' CHECK (profile IN ('aubin','iris'));
  END IF;

  -- holdings
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'holdings' AND column_name = 'user_id') THEN
    ALTER TABLE holdings ADD COLUMN user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'holdings' AND column_name = 'profile') THEN
    ALTER TABLE holdings ADD COLUMN profile text NOT NULL DEFAULT 'aubin' CHECK (profile IN ('aubin','iris'));
  END IF;

  -- broker_envelopes
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'broker_envelopes' AND column_name = 'user_id') THEN
    ALTER TABLE broker_envelopes ADD COLUMN user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'broker_envelopes' AND column_name = 'profile') THEN
    ALTER TABLE broker_envelopes ADD COLUMN profile text NOT NULL DEFAULT 'aubin' CHECK (profile IN ('aubin','iris'));
  END IF;

  -- broker_orders
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'broker_orders' AND column_name = 'user_id') THEN
    ALTER TABLE broker_orders ADD COLUMN user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'broker_orders' AND column_name = 'profile') THEN
    ALTER TABLE broker_orders ADD COLUMN profile text NOT NULL DEFAULT 'aubin' CHECK (profile IN ('aubin','iris'));
  END IF;

  -- dca_schedules
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'dca_schedules' AND column_name = 'user_id') THEN
    ALTER TABLE dca_schedules ADD COLUMN user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'dca_schedules' AND column_name = 'profile') THEN
    ALTER TABLE dca_schedules ADD COLUMN profile text NOT NULL DEFAULT 'aubin' CHECK (profile IN ('aubin','iris'));
  END IF;

  -- portfolio_snapshots
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'portfolio_snapshots' AND column_name = 'user_id') THEN
    ALTER TABLE portfolio_snapshots ADD COLUMN user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'portfolio_snapshots' AND column_name = 'profile') THEN
    ALTER TABLE portfolio_snapshots ADD COLUMN profile text NOT NULL DEFAULT 'aubin' CHECK (profile IN ('aubin','iris'));
  END IF;

  -- net_worth_snapshots
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'net_worth_snapshots' AND column_name = 'user_id') THEN
    ALTER TABLE net_worth_snapshots ADD COLUMN user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'net_worth_snapshots' AND column_name = 'profile') THEN
    ALTER TABLE net_worth_snapshots ADD COLUMN profile text NOT NULL DEFAULT 'aubin' CHECK (profile IN ('aubin','iris'));
  END IF;
END $$;

-- ── Update snapshot unique constraints ──
DO $$
BEGIN
  -- portfolio_snapshots: drop old unique, add new composite unique
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_snap_date') THEN
    ALTER TABLE portfolio_snapshots DROP CONSTRAINT unique_snap_date;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_snap_date_profile') THEN
    ALTER TABLE portfolio_snapshots ADD CONSTRAINT unique_snap_date_profile UNIQUE (snap_date, user_id, profile);
  END IF;

  -- net_worth_snapshots: drop old unique, add new composite unique
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_nw_snap_date') THEN
    ALTER TABLE net_worth_snapshots DROP CONSTRAINT unique_nw_snap_date;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_nw_snap_date_profile') THEN
    ALTER TABLE net_worth_snapshots ADD CONSTRAINT unique_nw_snap_date_profile UNIQUE (snap_date, user_id, profile);
  END IF;
END $$;

-- ── Claim existing data function ──
CREATE OR REPLACE FUNCTION claim_existing_data()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE savings_accounts     SET user_id = auth.uid() WHERE user_id IS NULL;
  UPDATE envelopes            SET user_id = auth.uid() WHERE user_id IS NULL;
  UPDATE real_estate_assets   SET user_id = auth.uid() WHERE user_id IS NULL;
  UPDATE holdings             SET user_id = auth.uid() WHERE user_id IS NULL;
  UPDATE broker_envelopes     SET user_id = auth.uid() WHERE user_id IS NULL;
  UPDATE broker_orders        SET user_id = auth.uid() WHERE user_id IS NULL;
  UPDATE dca_schedules        SET user_id = auth.uid() WHERE user_id IS NULL;
  UPDATE portfolio_snapshots  SET user_id = auth.uid() WHERE user_id IS NULL;
  UPDATE net_worth_snapshots  SET user_id = auth.uid() WHERE user_id IS NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION claim_existing_data() TO authenticated;

-- ── RLS: Drop all old anon policies and create authenticated-only policies ──

-- savings_accounts
DROP POLICY IF EXISTS "anon_select_savings_accounts" ON savings_accounts;
DROP POLICY IF EXISTS "anon_insert_savings_accounts" ON savings_accounts;
DROP POLICY IF EXISTS "anon_update_savings_accounts" ON savings_accounts;
DROP POLICY IF EXISTS "anon_delete_savings_accounts" ON savings_accounts;
DROP POLICY IF EXISTS "auth_select_savings_accounts" ON savings_accounts;
DROP POLICY IF EXISTS "auth_insert_savings_accounts" ON savings_accounts;
DROP POLICY IF EXISTS "auth_update_savings_accounts" ON savings_accounts;
DROP POLICY IF EXISTS "auth_delete_savings_accounts" ON savings_accounts;
CREATE POLICY "auth_select_savings_accounts" ON savings_accounts FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "auth_insert_savings_accounts" ON savings_accounts FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_update_savings_accounts" ON savings_accounts FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_delete_savings_accounts" ON savings_accounts FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- envelopes
DROP POLICY IF EXISTS "anon_select_envelopes" ON envelopes;
DROP POLICY IF EXISTS "anon_insert_envelopes" ON envelopes;
DROP POLICY IF EXISTS "anon_update_envelopes" ON envelopes;
DROP POLICY IF EXISTS "anon_delete_envelopes" ON envelopes;
DROP POLICY IF EXISTS "auth_select_envelopes" ON envelopes;
DROP POLICY IF EXISTS "auth_insert_envelopes" ON envelopes;
DROP POLICY IF EXISTS "auth_update_envelopes" ON envelopes;
DROP POLICY IF EXISTS "auth_delete_envelopes" ON envelopes;
CREATE POLICY "auth_select_envelopes" ON envelopes FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "auth_insert_envelopes" ON envelopes FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_update_envelopes" ON envelopes FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_delete_envelopes" ON envelopes FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- real_estate_assets
DROP POLICY IF EXISTS "anon_select_real_estate" ON real_estate_assets;
DROP POLICY IF EXISTS "anon_insert_real_estate" ON real_estate_assets;
DROP POLICY IF EXISTS "anon_update_real_estate" ON real_estate_assets;
DROP POLICY IF EXISTS "anon_delete_real_estate" ON real_estate_assets;
DROP POLICY IF EXISTS "auth_select_real_estate" ON real_estate_assets;
DROP POLICY IF EXISTS "auth_insert_real_estate" ON real_estate_assets;
DROP POLICY IF EXISTS "auth_update_real_estate" ON real_estate_assets;
DROP POLICY IF EXISTS "auth_delete_real_estate" ON real_estate_assets;
CREATE POLICY "auth_select_real_estate" ON real_estate_assets FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "auth_insert_real_estate" ON real_estate_assets FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_update_real_estate" ON real_estate_assets FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_delete_real_estate" ON real_estate_assets FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- holdings
DROP POLICY IF EXISTS "anon_select_holdings" ON holdings;
DROP POLICY IF EXISTS "anon_insert_holdings" ON holdings;
DROP POLICY IF EXISTS "anon_update_holdings" ON holdings;
DROP POLICY IF EXISTS "anon_delete_holdings" ON holdings;
DROP POLICY IF EXISTS "auth_select_holdings" ON holdings;
DROP POLICY IF EXISTS "auth_insert_holdings" ON holdings;
DROP POLICY IF EXISTS "auth_update_holdings" ON holdings;
DROP POLICY IF EXISTS "auth_delete_holdings" ON holdings;
CREATE POLICY "auth_select_holdings" ON holdings FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "auth_insert_holdings" ON holdings FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_update_holdings" ON holdings FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_delete_holdings" ON holdings FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- broker_envelopes
DROP POLICY IF EXISTS "anon_select_broker_env" ON broker_envelopes;
DROP POLICY IF EXISTS "anon_insert_broker_env" ON broker_envelopes;
DROP POLICY IF EXISTS "anon_update_broker_env" ON broker_envelopes;
DROP POLICY IF EXISTS "anon_delete_broker_env" ON broker_envelopes;
DROP POLICY IF EXISTS "auth_select_broker_env" ON broker_envelopes;
DROP POLICY IF EXISTS "auth_insert_broker_env" ON broker_envelopes;
DROP POLICY IF EXISTS "auth_update_broker_env" ON broker_envelopes;
DROP POLICY IF EXISTS "auth_delete_broker_env" ON broker_envelopes;
CREATE POLICY "auth_select_broker_env" ON broker_envelopes FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "auth_insert_broker_env" ON broker_envelopes FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_update_broker_env" ON broker_envelopes FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_delete_broker_env" ON broker_envelopes FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- broker_orders
DROP POLICY IF EXISTS "anon_select_broker_orders" ON broker_orders;
DROP POLICY IF EXISTS "anon_insert_broker_orders" ON broker_orders;
DROP POLICY IF EXISTS "anon_update_broker_orders" ON broker_orders;
DROP POLICY IF EXISTS "anon_delete_broker_orders" ON broker_orders;
DROP POLICY IF EXISTS "auth_select_broker_orders" ON broker_orders;
DROP POLICY IF EXISTS "auth_insert_broker_orders" ON broker_orders;
DROP POLICY IF EXISTS "auth_update_broker_orders" ON broker_orders;
DROP POLICY IF EXISTS "auth_delete_broker_orders" ON broker_orders;
CREATE POLICY "auth_select_broker_orders" ON broker_orders FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "auth_insert_broker_orders" ON broker_orders FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_update_broker_orders" ON broker_orders FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_delete_broker_orders" ON broker_orders FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- dca_schedules
DROP POLICY IF EXISTS "anon_select_dca" ON dca_schedules;
DROP POLICY IF EXISTS "anon_insert_dca" ON dca_schedules;
DROP POLICY IF EXISTS "anon_update_dca" ON dca_schedules;
DROP POLICY IF EXISTS "anon_delete_dca" ON dca_schedules;
DROP POLICY IF EXISTS "auth_select_dca" ON dca_schedules;
DROP POLICY IF EXISTS "auth_insert_dca" ON dca_schedules;
DROP POLICY IF EXISTS "auth_update_dca" ON dca_schedules;
DROP POLICY IF EXISTS "auth_delete_dca" ON dca_schedules;
CREATE POLICY "auth_select_dca" ON dca_schedules FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "auth_insert_dca" ON dca_schedules FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_update_dca" ON dca_schedules FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_delete_dca" ON dca_schedules FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- portfolio_snapshots
DROP POLICY IF EXISTS "anon_select_snapshots" ON portfolio_snapshots;
DROP POLICY IF EXISTS "anon_insert_snapshots" ON portfolio_snapshots;
DROP POLICY IF EXISTS "anon_update_snapshots" ON portfolio_snapshots;
DROP POLICY IF EXISTS "anon_delete_snapshots" ON portfolio_snapshots;
DROP POLICY IF EXISTS "auth_select_snapshots" ON portfolio_snapshots;
DROP POLICY IF EXISTS "auth_insert_snapshots" ON portfolio_snapshots;
DROP POLICY IF EXISTS "auth_update_snapshots" ON portfolio_snapshots;
DROP POLICY IF EXISTS "auth_delete_snapshots" ON portfolio_snapshots;
CREATE POLICY "auth_select_snapshots" ON portfolio_snapshots FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "auth_insert_snapshots" ON portfolio_snapshots FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_update_snapshots" ON portfolio_snapshots FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_delete_snapshots" ON portfolio_snapshots FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- net_worth_snapshots
DROP POLICY IF EXISTS "anon_select_nw_snapshots" ON net_worth_snapshots;
DROP POLICY IF EXISTS "anon_insert_nw_snapshots" ON net_worth_snapshots;
DROP POLICY IF EXISTS "anon_update_nw_snapshots" ON net_worth_snapshots;
DROP POLICY IF EXISTS "anon_delete_nw_snapshots" ON net_worth_snapshots;
DROP POLICY IF EXISTS "auth_select_nw_snapshots" ON net_worth_snapshots;
DROP POLICY IF EXISTS "auth_insert_nw_snapshots" ON net_worth_snapshots;
DROP POLICY IF EXISTS "auth_update_nw_snapshots" ON net_worth_snapshots;
DROP POLICY IF EXISTS "auth_delete_nw_snapshots" ON net_worth_snapshots;
CREATE POLICY "auth_select_nw_snapshots" ON net_worth_snapshots FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "auth_insert_nw_snapshots" ON net_worth_snapshots FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_update_nw_snapshots" ON net_worth_snapshots FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "auth_delete_nw_snapshots" ON net_worth_snapshots FOR DELETE
  TO authenticated USING (auth.uid() = user_id);