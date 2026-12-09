/*
# Add broker_id column to broker_envelopes

## Overview
Adds an optional `broker_id` column to `broker_envelopes` so each investment
envelope (PEA, CTO, PER, etc.) can be linked to a broker fee profile.
The fee profile determines how auto-calculated brokerage fees and TTF
(Taxe sur les Transactions Financières) are computed for orders placed
through that envelope.

## 1. Modified Tables
### broker_envelopes
- Added `broker_id` (text, nullable) — identifies which broker fee profile
  to use for auto fee calculation. Nullable so existing envelopes are not
  broken; the frontend defaults to 'boursobank_decouverte' when null.

## 2. Security
- No RLS policy changes — the column is covered by existing per-user
  SELECT/INSERT/UPDATE/DELETE policies on broker_envelopes.

## 3. Important Notes
1. broker_id is nullable for backwards compatibility with existing envelopes.
2. The frontend stores broker fee profiles in localStorage (not in the DB)
   because they are configuration data, not transactional data.
3. The TTF rate is now 0.4% (law of Feb 14, 2025, art. 98). This is
   configurable per broker profile and per envelope kind in the app.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'broker_envelopes' AND column_name = 'broker_id'
  ) THEN
    ALTER TABLE broker_envelopes ADD COLUMN broker_id text;
  END IF;
END $$;