/*
# Create dca_schedules table for recurring investment deposits (DCA)

## 1. New Tables

### dca_schedules
Stores recurring deposit plans (Dollar-Cost Averaging) that automatically
credit cash to a broker envelope on a schedule.
- `id` (uuid, primary key)
- `envelope_id` (uuid, not null — FK to broker_envelopes, which account receives the deposit)
- `amount` (numeric, not null — deposit amount in € per occurrence)
- `frequency` (text, not null — 'monthly' or 'weekly')
- `day_of_month` (int, not null, default 1 — day of month for monthly schedules, 1–28)
- `active` (boolean, not null, default true — can be paused without deleting)
- `last_run` (date, nullable — last date a deposit was auto-processed)
- `created_at` (timestamptz, default now())

## 2. Security
- Enable RLS on dca_schedules.
- Allow anon + authenticated CRUD (single-tenant app, no sign-in screen).
- USING (true) / WITH CHECK (true) is acceptable because the data is
  intentionally shared/public.

## 3. Important Notes
1. When a DCA schedule fires, the app credits the envelope's cash and
   creates a broker_orders row with side='buy', ticker='DCA', representing
   the automated deposit (no actual stock purchase).
2. The CHECK constraint on broker_orders.side only allows 'buy'|'sell',
   so DCA deposits use side='buy' with a special ticker to distinguish them.
3. day_of_month is capped at 28 to avoid invalid dates (e.g. Feb 30).
*/

CREATE TABLE IF NOT EXISTS dca_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  envelope_id uuid NOT NULL REFERENCES broker_envelopes(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  frequency text NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('monthly', 'weekly')),
  day_of_month int NOT NULL DEFAULT 1 CHECK (day_of_month >= 1 AND day_of_month <= 28),
  active boolean NOT NULL DEFAULT true,
  last_run date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dca_schedules_envelope ON dca_schedules (envelope_id);
CREATE INDEX IF NOT EXISTS idx_dca_schedules_active ON dca_schedules (active);

ALTER TABLE dca_schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_dca" ON dca_schedules;
CREATE POLICY "anon_select_dca" ON dca_schedules FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_dca" ON dca_schedules;
CREATE POLICY "anon_insert_dca" ON dca_schedules FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_dca" ON dca_schedules;
CREATE POLICY "anon_update_dca" ON dca_schedules FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_dca" ON dca_schedules;
CREATE POLICY "anon_delete_dca" ON dca_schedules FOR DELETE
  TO anon, authenticated USING (true);
