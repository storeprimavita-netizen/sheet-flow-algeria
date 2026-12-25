# STORE-4 checkout and fulfillment evidence

| Criterion | Verification |
|---|---|
| Quote and stock | The quote and stock tests plus original offer tests passed 20/20. They cover unchanged legacy arithmetic, repeated sizes, inactive stock, one shared stock pool and mixed-price offers. |
| Transaction and grants | Local PostgreSQL completed both rollback-only scripts. They assert current pricing, exact merchandise and separate delivery fee, private receipt, replay, mismatch, stale amount, placement stock, persisted private form answer and denied public grants. Both scripts run from Vitest. |
| Exact amounts | Migration 00108 uses exact-or-legacy merchandise in the SQL consumers. Revenue filters, per-piece costs and delivery-fee accounting keep their existing rules. Back-office order, customer, confirmation, shipping and money views and the order CSV select the corresponding amount. |
| Shared carrier amounts | ZR loopback suite passed 33/33, including a 10,000 DZD mixed-size bundle, a 500 DZD fee and exact cent allocation across three carrier items. DZShip uses the same persisted merchandise plus delivery fee. |
| Stock and swap | PostgreSQL confirmed a waived-at-placement stock movement count, then allocated M×2/L×1, released the original hold and created a same-store replacement with the first basket and exact charge. Previously deactivated size retained in the replacement. |
| HTTP checkout | Three focused handler tests passed against local Postgres, including malformed and oversized input, cross-origin requests, session-bound quotes, concurrent submit, immutable receipt after a catalog change, receipt cookie requirement, denied cross-store lookup and PII-free receipt DTO. |
| Admin edit | Migration 00115 previews and applies changes to a pre-dispatch store basket. Two actual Supabase authorization/concurrency tests passed, including one winner under concurrent saves, current prices, active offers, add/remove, audit actor, foreign-admin and unsigned rejection, stale preview rejection and unchanged receipt and Purchase event. Mixed textual UUID representations share one stock allocation; exercised directly against PostgreSQL. |
| Admin UI | The page uses the basket editor for store orders and preserves the original variant card for legacy orders. Authorized browser verification has not passed yet. |
| Environment | Local only. No live courier, advertising destination, production migration, deploy or customer message was used for these checks. |

## Configuration

Set a random backend-only `STORE_CHECKOUT_SIGNING_KEY` of at least 32 bytes before enabling checkout. All replicas need the same key for session-bound quote, replay, IP and phone digests, and receipt proof. Changing it invalidates previous proofs and replay matches. Coordinate rotation with a versioned verification window before a live rotation. On Vercel the route reads the trusted deployment-provided client IP. Local development uses a loopback identity. Production without supported proxy metadata refuses checkout. Never include signing material, receipt URLs, cookies, phone numbers or form responses in operational logs.

Quote responses use a service-only, domain-separated 60-per-hour IP/store read budget. Submit also enforces the two database attempt windows. An exact replay receives the original receipt before catalog or price checks. The URL and buyer proof jointly authorize private receipt reads. The receipt remains usable for its configured 30-day lifetime. External tracking does not load on the receipt; the browser may receive public event information on a consented successful checkout only.

## Remaining verification

Verify the final unrestricted gate and latest admin browser interactions in the current environment. Keep the feature in progress while acceptance gaps remain. Production key provisioning, external advertising Test Events, and real courier verification require separate owner inputs.
