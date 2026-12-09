/*
# Restrict claim_existing_data to authenticated only

Revokes EXECUTE from anon so unauthenticated callers cannot trigger
the data-claim function. Keeps GRANT EXECUTE TO authenticated.
*/

REVOKE EXECUTE ON FUNCTION claim_existing_data() FROM anon;