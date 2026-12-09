/*
# Create broker_envelopes and broker_orders tables

## 1. New Tables

### broker_envelopes
Brokerage accounts (PEA, CTO, PEA-PME, Assurance Vie) that track cash balance.
- `id` (uuid, primary key)
- `name` (text, not null — display name, e.g. "PEA", "CTO")
- `kind` (text, not null — 'PEA' | 'CTO' | 'PEA-PME' | 'Assurance Vie')
- `cash` (numeric, not null, default 0 — available cash/liquidity in €)

### broker_orders
Order book / transaction history for the investment module.
- `id` (uuid, primary key)
- `date` (date, not null — order execution date)
- `side` (text, not null — 'buy' | 'sell')
- `ticker` (text, not null — Yahoo Finance ticker, e.g. "EPA:AI")
- `name` (text, not null — display name)
- `qty` (numeric, not null — quantity)
- `price` (numeric, not null — unit price in €)
- `envelope_id` (uuid, not null — FK to broker_envelopes)
- `fees` (numeric, not null, default 0 — brokerage fees in €)

## 2. Modified Tables
### holdings
- Added `envelope_id` (uuid, nullable — FK to broker_envelopes) to associate
  each position with the broker envelope it was bought through.

## 3. Security
- Enable RLS on both new tables.
- Allow anon + authenticated CRUD (single-tenant app, no sign-in screen).
- `USING (true)` / `WITH CHECK (true)` is acceptable because the data is
  intentionally shared/public.

## 4. Important Notes
1. `envelope_id` on holdings is nullable so existing rows are not broken.
2. The daily-snapshot edge function will sum broker_envelopes.cash into
   the investments total.
*/

CREATE TABLE IF NOT EXISTS broker_envelopes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'CTO',
  cash numeric(14,2) NOT NULL DEFAULT 0
);

ALTER TABLE broker_envelopes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_broker_env" ON broker_envelopes;
CREATE POLICY "anon_select_broker_env" ON broker_envelopes FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_broker_env" ON broker_envelopes;
CREATE POLICY "anon_insert_broker_env" ON broker_envelopes FOR INSERT
  TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_broker_env" ON broker_envelopes;
CREATE POLICY "anon_update_broker_env" ON broker_envelopes FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_broker_env" ON broker_envelopes;
CREATE POLICY "anon_delete_broker_env" ON broker_envelopes FOR DELETE
  TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS broker_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  side text NOT NULL CHECK (side IN ('buy', 'sell')),
  ticker text NOT NULL,
  name text NOT NULL,
  qty numeric(14,4) NOT NULL,
  price numeric(14,4) NOT NULL,
  envelope_id uuid NOT NULL REFERENCES broker_envelopes(id) ON DELETE CASCADE,
  fees numeric(14,4) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_broker_orders_date ON broker_orders (date);
CREATE INDEX IF NOT EXISTS idx_broker_orders_envelope ON broker_orders (envelope_id);
CREATE INDEX IF NOT EXISTS idx_broker_orders_ticker ON broker_orders (ticker);

ALTER TABLE broker_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_broker_orders" ON broker_orders;
CREATE POLICY "anon_select_broker_orders" ON broker_orders FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_broker_orders" ON broker_orders;
CREATE POLICY "anon_insert_broker_orders" ON broker_orders FOR INSERT
  TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_broker_orders" ON broker_orders;
CREATE POLICY "anon_update_broker_orders" ON broker_orders FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_broker_orders" ON broker_orders;
CREATE POLICY "anon_delete_broker_orders" ON broker_orders FOR DELETE
  TO anon, authenticated USING (true);

-- Add envelope_id column to holdings (nullable for backwards compatibility)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'holdings' AND column_name = 'envelope_id'
  ) THEN
    ALTER TABLE holdings ADD COLUMN envelope_id uuid REFERENCES broker_envelopes(id) ON DELETE SET NULL;
  END IF;
END $$;