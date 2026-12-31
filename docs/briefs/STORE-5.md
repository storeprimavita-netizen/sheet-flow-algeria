# STORE-5 — discount codes and checkout-session recovery

risk: high · surface: ui,security · lane: store · status: NOT STARTED implementation

## Actual source state

STORE.md requires discount_codes and checkout_sessions, public code validation and an admin checkouts list with conversion/contacted actions. Neither table, route nor capture UI exists in the inspected revision. product_forms currently has no implemented code-enabled control. Both JS and native checkout schemas accept selections and buyer fields but no discount code. quoteStoreBasket applies current quantity offers and positive delivery fees; submit_store_checkout rechecks the locked inputs, serializes the store/request identity and atomically persists order, lines, receipt and attribution. The private cookie/recovery workflow recovers accepted submissions only. It does not capture abandoned forms.

## Shared foundation with SHIELD-1

1. Build one checkout_sessions model and one admin list. Keep required open/converted/contacted state separate from blocked reason/label, block_id and review metadata. SHIELD-1 uses this same capture path and list. No second blocked-checkout table or competing conversion endpoint.
2. Scope every session to workspace/store/published page and the existing request UUID/session binding. Validate normalized valid phone, bounded name/wilaya and selection. Partial fields remain partial; conversion cannot invent a commune, address, accepted consent or customer agreement. Store only the fields needed for the documented workflow.
3. Keep security context independent from opted-in Meta order_tracking. D80 needs raw IP for blocked attempts visible only to admins, while marketing attribution can be absent. Do not expose either PII/security snapshots to agents or public DTOs. Anonymous writes remain backend-only and abuse-bounded.
4. Public capture requires exact-origin/host mapping, size caps, per-store/IP/session rate protection, publication checks, safe recovery proofs and CAS/version semantics. No query by phone that reveals another buyer's draft. Repeated captures update one bound session; unrelated browser/request IDs cannot overwrite it.
5. Admin retrieval/actions re-authenticate server-side and enforce workspace/store ownership with RLS. Conversion locks the session and routes through the existing authoritative quote/checkout transaction. Public commit and admin conversion must converge on one order under concurrency, including response loss and restart. Reuse original receipt privacy; never create a bearer receipt merely because an admin knew a session ID.
6. Refuse conversion until required buyer/delivery/selection fields are valid and currently sellable. Show a current authoritative quote when it changed; keep the original captured facts separately. Mark converted and link its order in the same transaction. Mark contacted records a human workflow action and sends no customer message.

## Discount integration after owner rules are explicit

7. Add admin-only store-scoped code configuration with bounded normalized codes, amount/percent, product eligibility, activation window and limits. Missing configuration keeps the feature disabled (D38). Public validation reveals only the buyer's applicable result, never configuration, redemption counts or foreign-store codes.
8. New discount mathematics belongs in src/lib/pricing-discount.ts. Extend the existing quote and transaction with a versioned discount snapshot; never trust a client amount or duplicate checkout/order persistence. Keep D14 delivery separate and D60 free delivery disabled. D61 quantity-offer behavior remains unchanged until stacking is explicitly configured.
9. Serialize limited redemptions with checkout commit; replay consumes no extra use and rollback consumes none. Preserve D99 exact merchandise, per-line stock, one order/parcel, existing carrier COD allocation and authoritative Meta value/currency. Original receipts and Purchase events remain immutable under D102 admin basket changes.
10. Wire both JS and native form journeys, configured form enablement, quote errors/recovery and admin previews. Define how a later basket requote treats its original code before enabling that path. Agent offer changes remain only the narrow D106 operation.

## Owner inputs reserved by D28

- Whether a code combines with a quantity offer and its calculation base. No stacking rule is currently locked.
- Percentage rounding and valid net-charge bounds; existing checkout currently requires positive integer merchandise. No free-order or delivery discount is inferred.
- What a usage limit counts, per-customer matching if any, and whether cancellation/return releases a redemption. No refund/revenue or profit formula is changed.
- Whether an expired/changed code survives an accepted order's later basket requote. D102 requires a current explicit quote and an immutable original receipt but does not define coupon persistence.
- Pre-submit PII capture activation, approved disclosure and retention/purge schedule. D75's48-hour anonymous visitor retention does not authorize deleting checkout leads. No infinite/default retention or purge is invented. Implement configuration/validation and keep capture disabled until required owner settings are supplied.

## Acceptance to execute

- Actual local DB role tests: admin store scope, agent/anonymous denial, foreign resource IDs, nested ownership, immutable history and no public contact/security disclosure.
- Capture/recovery: valid-phone threshold, partial fields, idempotent updates, stale edits, wrong cookie/store/page, JS refresh, native parity, aborted network and blocked-attempt capture with no order.
- Conversion: current-price/stock/fee validation, missing required fields, repeated/concurrent admin vs public submit, timeout/restart, transaction rollback and one order/receipt/notification/Purchase.
- Codes: tampered totals, unknown/foreign/expired/ineligible codes, supported rule combinations, concurrent last redemption, no use on rollback/replay, exact net merchandise plus unchanged delivery, receipt and CAPI consistency.
- UI screenshots: list/detail/contacted/blocked/converted/empty/error/loading, EN/AR dark/light390/1280; public JS/native entry and retained-input errors. Full unrestricted gate, independent fresh migration replay and generated types required.

No source or SQL changes were made during this read-only analysis. This brief is a dependency and acceptance plan, not verification evidence. Coordinate foundation ownership with SHIELD-1 before implementation.
