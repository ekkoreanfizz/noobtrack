/*
# Lock down claim_existing_data()

## Problem
`public.claim_existing_data()` is SECURITY DEFINER and reassigns every row whose
`user_id IS NULL` to the caller. EXECUTE was granted to PUBLIC (`=X/postgres`),
so an earlier `REVOKE ... FROM anon` had no effect: anon and every signed-in user
could still call it via `/rest/v1/rpc/claim_existing_data` and take ownership of
any unowned financial record.

## Change
Revoke EXECUTE from PUBLIC, anon and authenticated. The function is kept (no DROP)
and remains callable by the owner and service_role for one-off maintenance.
*/

REVOKE EXECUTE ON FUNCTION public.claim_existing_data() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.claim_existing_data() FROM anon;
REVOKE EXECUTE ON FUNCTION public.claim_existing_data() FROM authenticated;
