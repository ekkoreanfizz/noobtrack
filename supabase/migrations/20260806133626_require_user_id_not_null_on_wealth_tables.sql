/*
# Require an owner on every wealth row

## Problem
`user_id` was nullable on all nine wealth tables. Every RLS predicate is
`auth.uid() = user_id`, which is never true for NULL, so a row with a NULL owner
is invisible to and unwritable by every signed-in user, and it was exactly the row
`claim_existing_data()` handed to whoever signed up next.

## Change
Set `user_id` NOT NULL on all nine tables. All nine currently contain zero NULL
`user_id` rows, the column already defaults to `auth.uid()`, and every writer
(client upserts and the service-role snapshot job) already supplies or defaults it,
so no existing behaviour changes.

## Notes
- No data is dropped or modified; only the constraint is added.
- Guarded so it is safe to re-run and cannot fail on unexpected NULLs.
*/

DO $$
DECLARE
  t text;
  null_count bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'savings_accounts', 'envelopes', 'real_estate_assets', 'holdings',
    'broker_envelopes', 'broker_orders', 'dca_schedules',
    'portfolio_snapshots', 'net_worth_snapshots'
  ]
  LOOP
    EXECUTE format('SELECT count(*) FROM %I WHERE user_id IS NULL', t) INTO null_count;
    IF null_count = 0 THEN
      EXECUTE format('ALTER TABLE %I ALTER COLUMN user_id SET NOT NULL', t);
    ELSE
      RAISE NOTICE 'Skipping % : % rows still have a NULL user_id', t, null_count;
    END IF;
  END LOOP;
END $$;
