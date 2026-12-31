VERDICT: PASS

# SHIELD-1 design and security review

Scope: docs/briefs/SHIELD-1.md, STORE-5.md, existing checkout-http.ts and submit_store_checkout/receipt/limiter contracts, plus the builder's exact RPC proposal. This reviews the first blocking/capture slice. It does not approve a production deployment, PII policy, coupon pricing, conversion or held-order implementation.

## Design retained

- One service-only submit_store_checkout entry point gains an optional strictly validated backend p_context; remove the obsolete nine-argument overload after replacing its callers/grants. Missing context fails closed only when the merchant feature is enabled; absent/disabled configuration preserves existing checkout behavior.
- Existing accepted receipt lookup and fingerprint verification occur before merchant blocks, hard counters, current catalog validation or new tracking context. An accepted uncertain retry returns its original receipt even if a later block/configuration change would reject a new order.
- Both public submission and future conversion use store/request advisory lock before any checkout_sessions row lock. Then acquire the same store/IP policy lock before existing counter/catalog locks. A converter cannot hold the session row while waiting for a request lock held by public checkout.
- N+1 uses committed accepted orders' distinct normalized phones in the configured sliding window plus a new candidate identity. A new UUID for the same normalized phone does not create another spam identity. Quote reads, blocked attempts and uncertain replay do not count as accepted orders.
- Preserve existing hard limiter charging/thresholds. If its result is false, no order may be created. A currently merchant-blocked validated request may still commit its definite blocked capture and calm response; otherwise false returns the existing limited outcome. This meets D80 without weakening the no-order limit.
- One store/request-bound session and one shared Checkouts list serve SHIELD-1 and STORE-5. Blocked reason/block identity is separate from open/converted/contacted. Raw IP is private security context, independent of optional marketing consent/dataset.

## Clarifications closed before central RPC edits

1. **Blocked replay lifecycle.** The coordinator and builder confirmed that a saved blocked outcome is reevaluated after expiry/unblock under the same request lock. The same proof/payload may present a new current signed quote and proceed once the block is inactive; a changed fingerprint remains conflict. Preserve prior blocked evidence and do not extend expiry/count on replay. Once accepted, the original receipt wins forever within its existing validity. Global hard limits still apply. This must be tested with browser refresh, expired quote, unblock, finite expiry and response loss using the same UUID.
2. **Submitted capture is already authorized.** D80 explicitly authorizes storing validated submitted blocked attempts and their admin-only IP/buyer context. Default merchant protection stays off until configured; when enabled, strict backend context is required. Accepted raw-IP security context is recorded only while that policy is enabled, with no backfill. No extra approval checkbox or runtime policy gate is required for this authorized slice. No retention duration, automatic purge or indefinite-retention approval is inferred; production policy/disclosure/deletion readiness remains an owner prerequisite. Pre-submit abandoned-form PII capture is outside this slice and remains unimplemented/disabled pending its separate policy.

## Required implementation constraints and tests

- Canonicalize IP identity before counting/blocking; test equivalent IPv6 representations, malformed context, body/header spoofing and cross-store isolation. Scope FK, index, policy and lookup predicates to workspace/store. Agents/anon cannot select private IP/session fields or call mutation RPCs. Admin IDs and nested store/resource substitution must fail server-side and in the database.
- Manual unblock and finite expiry need a non-destructive reset watermark so unchanged historical counts do not instantly recreate the block. Expiry boundaries use database time under the IP lock. Repeated blocked traffic cannot extend expiry or inflate one request's stopped count.
- Native and JS checkout must distinguish a definite blocked outcome from timeout/503. Only definite outcomes may clear uncertain-submission recovery state. Recovery reads remain proof-bound and disclose no raw IP, block actor, foreign session or internal order identifier.
- SRC-1 uses the same trusted buildCheckoutRequestContext hook and optional versioned attribution namespace. The public body never chooses channel/security context. Preserve first-touch identity and existing accepted replay. No second transaction wrapper or checkout-session table.
- Future admin conversion remains unapproved until its executable design preserves the original request identity, current quote/stock validation, immutable receipt, one session/order relationship and a durable converted tombstone even if its linked order is later deleted. No public bypass flag or service-role action without fresh admin/store authorization.
- Optional hold remains a later reviewed slice. It may not reuse KPI exclusion, alter ordinary order statuses, expose a held order to agents/automation or expand roles. Customer charges, delivery fees, revenue/profit rules, coupons and retention stay under D28.

PASS applies to this clarified submitted-attempt block/capture design only. No application/SQL changes were made by this review. Actual concurrent database, IDOR, native/JS recovery and complete gate evidence remain required. Admin conversion, optional hold, pre-submit abandoned capture and production readiness are not closed.
