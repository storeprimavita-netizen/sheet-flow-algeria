VERDICT: FIX

# SHIELD-1 independent security review, round1

This is a provisional source review of the forthcoming00137 migration and integration files, performed against actual on-disk source. Runtime acceptance is pending the coordinator's local apply/generated types and ready test suites. It is not a production-readiness verdict or an assertion that the unfinished slice is ready to ship. No builder implementation file was modified by this reviewer.

Round1 scope is submitted-block/capture, admin list and unblock only. Administrator conversion and the optional hold workflow are intentionally deferred mandatory product acceptance. Their absence is not counted as a defect in this first slice. HTTP/native/recovery source is still being built and must be rechecked after the builder freezes it before the final finding count.

Security Review Progress:

- [x] Step1: Map entry points and trust boundaries.
- [x] Step2: Load the project rules, Supabase RLS guidance and relevant OWASP TypeScript/SQL references.
- [x] Step3: Sweep public checkout, RPCs, ownership constraints, admin actions/DTOs and lock order.
- [ ] Step4: Complete runtime triage after local migration apply.
- [ ] Step5: Finalize findings after the required regressions and concurrency tests.

## Finding1 — dated offers rejected while protection is off

[MEDIUM] Default-off protection regressed scheduled quantity offers (CWE-665, OWASP A10:2025).

Location: the first draft of supabase/migrations/00137_store_protection.sql, submit_store_checkout's decision_at declaration and active_from/active_to predicates.

Path: ordinary public checkout with no protection settings (or enabled=false) → decision_at remained NULL → a currently valid offer with an active_from or active_to bound failed its SQL predicate → requote instead of the existing valid purchase. This is a functional regression in an unauthenticated customer workflow; no cross-tenant data exposure was identified in this path.

Status: independently confirmed from source. The coordinator identified the same defect and the latest on-disk draft restores the original statement_timestamp() offer-window predicates. Source correction observed; runtime proof still required. Add a default-off/missing-settings dated-offer regression and verify enabled-policy behavior without changing prices or protected business formulas.

## Trust-boundary observations from source

- Public checkout input remains schema/origin/session/quote validated in checkout-http.ts. The current viewed HTTP source has not yet supplied the new p_context; this is integration work still pending, not an authorization bypass. No public body field should be permitted to become a raw-IP policy override.
- The new submit_store_checkout is SECURITY INVOKER and explicitly executable only by service_role. The appended optional context preserves old nine-argument callers when policy is off. Its context parser permits only an IP string. Future SRC context must use an agreed versioned extension rather than bypass this validation.
- Accepted durable receipt replay is checked under the existing request advisory lock before store status, protection, capture or limiter decisions. Captured blocked requests are separately digest-bound. Changed request identity does not obtain an existing receipt.
- All four new tables enable RLS. Authenticated reads require current workspace plus active-admin helper; direct authenticated writes are revoked. checkout_sessions omits request_digest from its authenticated column grant. Composite store/workspace/order/block foreign keys and explicit action predicates constrain nested identifiers. Actual role/IDOR tests remain required.
- Raw IP is present only in restricted security/block/capture records and admin DTOs. No raw IP is added to orders, public receipts or the Meta lifecycle payload by the viewed SQL. Existing audit snapshots for block/config changes are admin-only; this is not permission for application logging or agent output.

## Transaction and concurrency observations from source

- The submitted request lock is followed by any captured-session row, protection configuration, per-store/IP advisory lock, block state, existing sorted limiter keys, product and ordered variant locks. Manual block/unblock take the same per-IP lock before the block state row. No demonstrated inverse cycle is present in these viewed first-slice paths. Concurrent configuration/stock operations require runtime review before a deadlock claim is ruled out. The later conversion slice needs its own lock-order review when implemented.
- Distinct-phone counting uses accepted order_security_context rows in the configured sliding interval, adding the new normalized phone only when absent. Replay exits before counting, and the per-IP lock serializes simultaneous N+1 decisions. Existing hard limits remain independent and may reject before a high configurable threshold.
- The blocked branch precedes customer/order/line/receipt/answer/Meta writes. Only the block/capture/security-limit state can change there. A repeated captured blocked request returns without another stopped-attempt increment. Product/variant row locks are reads; they should not change stock. Actual zero-side-effect and rollback tests remain mandatory.
- Expired blocks set a non-destructive reset watermark; explicit unblock also sets it. This should prevent an immediately recurring block from unchanged old-window history. Indefinite expiry remains NULL, and repeated blocked traffic does not extend it in the viewed code.

## Required runtime evidence before the verdict can change

Apply the final migration locally through the official workflow, verify fresh replay/type parity, and independently run tests for default-off dated offers; accepted replay after a new block/draft; N+1 under concurrency; same normalized phone and distinct stores; blocked retries and restart; no order/Purchase/stock side effects; exact expiry/unblock boundaries; direct anon/agent/service grants; foreign workspace/store IDs; rollback on a late constraint failure; and concurrent block/unblock/configuration/checkout lock ordering. Recovery must distinguish recorded blocked outcomes from uncertain order outcomes. Native/JavaScript calm responses and trusted deployment-header enforcement remain pending source integration checks. No external courier, ad or customer-message request is authorized or needed for this local review.
