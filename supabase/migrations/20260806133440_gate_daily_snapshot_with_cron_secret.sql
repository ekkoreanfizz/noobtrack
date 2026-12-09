/*
# Add a private secrets table and gate the daily-snapshot cron with a shared secret

## Problem
The `daily-snapshot` edge function runs with the service role key and rewrites
snapshots for EVERY user, but it is deployed without JWT verification and performs
no caller check, so anyone on the internet can trigger a full all-tenant recompute
and an unbounded number of outbound price requests.

## Change
1. New table `app_secrets` holding server-only shared secrets. RLS is enabled with
   NO policies and all privileges are revoked from `anon` and `authenticated`, so
   the Data API cannot read it; only the service role / owner can.
2. Seed a random `cron_snapshot_secret`.
3. Reschedule the `daily-portfolio-snapshot` cron job to send that secret in an
   `x-cron-secret` header. The edge function compares the header against the stored
   value and rejects everything else.

## Notes
- No data is dropped or altered elsewhere.
- Idempotent: the table and the seed row use IF NOT EXISTS / ON CONFLICT.
*/

CREATE TABLE IF NOT EXISTS app_secrets (
  key text PRIMARY KEY,
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE app_secrets ENABLE ROW LEVEL SECURITY;

-- No policies on purpose: nothing reachable through the Data API may read this.
REVOKE ALL ON TABLE app_secrets FROM anon;
REVOKE ALL ON TABLE app_secrets FROM authenticated;

INSERT INTO app_secrets (key, value)
VALUES ('cron_snapshot_secret', encode(gen_random_bytes(32), 'hex'))
ON CONFLICT (key) DO NOTHING;

DO $$
DECLARE
  cron_secret text;
  anon_key text;
  cmd text;
BEGIN
  SELECT value INTO cron_secret FROM app_secrets WHERE key = 'cron_snapshot_secret';

  BEGIN
    SELECT decrypted_secret INTO anon_key
    FROM vault.decrypted_secrets WHERE name = 'ANON_KEY' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    anon_key := NULL;
  END;

  IF anon_key IS NULL OR cron_secret IS NULL THEN
    RAISE NOTICE 'Missing ANON_KEY or cron secret; leaving cron job unchanged.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'daily-portfolio-snapshot') THEN
    PERFORM cron.unschedule('daily-portfolio-snapshot');
  END IF;

  cmd := format(
    $c$SELECT net.http_post(
      url := 'https://ahggcifuggodfvxedrcv.supabase.co/functions/v1/daily-snapshot',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer %s',
        'x-cron-secret', %L
      ),
      body := '{}'::jsonb
    )$c$, anon_key, cron_secret);

  PERFORM cron.schedule('daily-portfolio-snapshot', '0 16 * * *', cmd);
END $$;
