-- Legacy rows retain their request fingerprint and full-payload replay contract.
-- The second MAC on new rows binds receipt recovery to the HttpOnly checkout
-- session, store, public page and request ID. The existing insert is atomic.
alter table public.store_checkout_receipts
  drop constraint store_checkout_receipts_request_digest_check,
  add constraint store_checkout_receipts_request_digest_check
    check (request_digest ~ '^[a-f0-9]{64}([.][a-f0-9]{64})?$');
