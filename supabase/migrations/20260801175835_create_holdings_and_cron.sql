/*
# Create holdings table + enable pg_cron and pg_net for daily snapshots

## 1. New Tables

### holdings
Stores the user's portfolio holdings so the server-side daily snapshot
function can read them without the app being open.

- `id` (uuid, primary key)
- `name` (text, not null — display name, e.g. "EssilorLuxottica")
- `ticker` (text, not null — Yahoo Finance ticker, e.g. "EPA:EL")
- `sectors` (text[], default '{}' — sectors this holding belongs to)
- `type` (text, not null — 'Action' | 'ETF' | 'Obligation')
- `qty` (numeric, not null — quantity held)
- `pru` (numeric, not null — average purchase price per share in €)
- `price` (numeric, not null — last known price per share in €)
- `dividend` (numeric, default 0 — annual dividend per share in €)
- `updated_at` (timestamptz, default now())

## 2. Security
- Enable RLS on `holdings`.
- Allow anon + authenticated CRUD (single-tenant app, no sign-in screen).
- `USING (true)` / `WITH CHECK (true)` is acceptable because the data is
  intentionally shared/public.

## 3. Extensions
- Enable `pg_cron` (in the `extensions` schema) for scheduling.
- Enable `pg_net` for making HTTP requests from Postgres.
- Schedule a daily job at 18:00 UTC (20:00 CET / 19:00 CET summer) that
  calls the `daily-snapshot` edge function. The edge function fetches
  current prices for all holdings, computes the portfolio value, and
  upserts a row into `portfolio_snapshots`.

## 4. Important Notes
1. pg_cron uses UTC. 18:00 UTC = 20:00 CET (winter) / 19:00 CEST (summer).
2. The cron job calls the edge function via `net.http_post`.
3. The edge function is idempotent — it upserts by `snap_date` so re-runs
   on the same day just update the existing row.
*/

CREATE TABLE IF NOT EXISTS holdings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  ticker text NOT NULL,
  sectors text[] NOT NULL DEFAULT '{}',
  type text NOT NULL DEFAULT 'Action',
  qty numeric(14,4) NOT NULL,
  pru numeric(14,4) NOT NULL,
  price numeric(14,4) NOT NULL,
  dividend numeric(14,4) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE holdings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_holdings" ON holdings;
CREATE POLICY "anon_select_holdings" ON holdings FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_holdings" ON holdings;
CREATE POLICY "anon_insert_holdings" ON holdings FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_holdings" ON holdings;
CREATE POLICY "anon_update_holdings" ON holdings FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_holdings" ON holdings;
CREATE POLICY "anon_delete_holdings" ON holdings FOR DELETE
TO anon, authenticated USING (true);

-- Enable pg_cron and pg_net extensions
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Schedule the daily snapshot job at 18:00 UTC (20:00 CET winter / 19:00 CEST summer)
-- The job calls the daily-snapshot edge function which fetches current prices,
-- computes the portfolio value, and saves a snapshot row.
DO $$
DECLARE
  project_url text;
  anon_key text;
  job_id bigint;
BEGIN
  -- Read the anon key from vault (set by Supabase) — fall back to current_setting
  BEGIN
    SELECT decrypted_secret INTO anon_key
    FROM vault.decrypted_secrets
    WHERE name = 'ANON_KEY'
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    anon_key := NULL;
  END;

  -- If we can't get the key from vault, we can't schedule the job.
  -- The user can set it up manually or we handle it differently.
  IF anon_key IS NULL THEN
    RAISE NOTICE 'ANON_KEY not found in vault; skipping cron job creation. The edge function will still work when called manually.';
    RETURN;
  END IF;

  -- Construct the edge function URL
  project_url := current_setting('app.project_url', true);
  IF project_url = '' OR project_url IS NULL THEN
    -- Fall back: construct from the database URL if possible
    project_url := 'https://ahggcifuggodfvxedrcv.supabase.co';
  END IF;

  -- Remove existing job if any, then create a new one
  -- pg_cron jobs run in the PostgreSQL timezone (UTC by default in Supabase)
  PERFORM cron.unschedule('daily-portfolio-snapshot');
  
  -- Schedule: every day at 18:00 UTC
  -- The SELECT passes the result of net.http_post to cron
  SELECT cron.schedule(
    'daily-portfolio-snapshot',
    '0 18 * * *',
    $format$
      SELECT net.http_post(
        url := '%s/functions/v1/daily-snapshot',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer %s'
        ),
        body := '{}'::jsonb
      )
    $format$
  ) INTO job_id;
  
  RAISE NOTICE 'Scheduled daily-portfolio-snapshot job with ID %', job_id;
END $$;
