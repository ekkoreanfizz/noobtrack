/*
# Simplify snapshot unique constraints to user_id only (drop profile)

## Overview
The app now uses one account = one dataset. RLS already isolates data
per user via auth.uid(). The `profile` column is kept (no data loss)
but unique constraints are updated to (snap_date, user_id) only.

## 1. Modified Constraints
- portfolio_snapshots: drop UNIQUE(snap_date, user_id, profile),
  add UNIQUE(snap_date, user_id)
- net_worth_snapshots: drop UNIQUE(snap_date, user_id, profile),
  add UNIQUE(snap_date, user_id)

## 2. Notes
- The `profile` column remains on all tables (no DROP COLUMN — data safety).
  New rows still get profile='aubin' via the column default, but the app
  no longer filters on it. RLS on user_id is the sole isolation mechanism.
- Idempotent: uses IF EXISTS checks.
*/

DO $$
BEGIN
  -- portfolio_snapshots
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_snap_date_profile') THEN
    ALTER TABLE portfolio_snapshots DROP CONSTRAINT unique_snap_date_profile;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_snap_date_user') THEN
    ALTER TABLE portfolio_snapshots ADD CONSTRAINT unique_snap_date_user UNIQUE (snap_date, user_id);
  END IF;

  -- net_worth_snapshots
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_nw_snap_date_profile') THEN
    ALTER TABLE net_worth_snapshots DROP CONSTRAINT unique_nw_snap_date_profile;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_nw_snap_date_user') THEN
    ALTER TABLE net_worth_snapshots ADD CONSTRAINT unique_nw_snap_date_user UNIQUE (snap_date, user_id);
  END IF;
END $$;