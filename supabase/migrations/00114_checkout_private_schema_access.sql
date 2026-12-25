-- Checkout RPC runs as service_role and must reach its private persistence and
-- attribution helpers. Private remains absent from the Data API exposed schemas.
grant usage on schema private to service_role;

