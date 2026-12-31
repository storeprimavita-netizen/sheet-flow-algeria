# Submitted checkout protection operations

SHIELD-1 remains PARTIALLY COMPLETE. Authority is D80/GROW; this document describes the initial block/capture/list/unblock slice, not coupon rules, pre-submit collection or held-order acceptance.

## Configure and observe

An active administrator selects a store under Store → Settings → Protection. Policies start disabled. The default rule is more than three distinct accepted customer phones from one IP in ten minutes. The merchant can change the bounded count/window and select one hour, one day, a custom duration or explicit indefinite blocking. Shared mobile-network IPs can represent unrelated customers; the warning is intentional. Existing hard abuse limits continue to apply independently.

Add a valid public WhatsApp number in that same store's contact settings for the visitor contact link. Missing or removed contact never disables the security decision; the protected response omits the link and administration displays a warning. No message is sent automatically. Public links contain the merchant number only, without customer or tracking parameters.

The Protection list shows the canonical IP, current state, reason/source, actor, timestamps and stopped-attempt count. Unblock preserves evidence and advances the counting watermark. The shared Checkouts list shows validated blocked submissions and their original quote snapshot. It is administrator-only. A captured quote is historical evidence, never authority for a later order price. The same public request can revalidate its current quote after unblock or expiry; accepted receipt replay continues to return the original order.

## Security and deployment

Only backend-derived `x-vercel-forwarded-for` on the trusted deployment path supplies production IP context. Local development uses its existing loopback fixture. Production without trusted metadata fails closed; do not relax this to accept arbitrary client forwarding headers. Keep STORE_CHECKOUT_SIGNING_KEY private and persistent across ordinary restarts, and use HTTPS for session/receipt cookies.

Apply 00137 through the reviewed migration deployment procedure. It replaces the sole checkout RPC with a ten-argument signature whose final context is optional. Nine-argument calls still resolve through the default. Deploy the context-aware application before enabling protection; an old application without context fails closed for enabled stores. No public bypass flag is supported. Generated types must be regenerated from local schema, not patched manually. The generator omits nullable scalar RPC arguments, so the action uses narrow documented argument assertions to transmit SQL NULL for indefinite expiry/initial CAS; actual database tests verify those semantics.

Rollback requires disabling the feature, preserving captured/block/security evidence, restoring the prior RPC and coordinating application/schema versions. Do not drop captured PII or rewrite orders as an informal rollback. Production retention, disclosure and approved deletion procedures are owner prerequisites; this change introduces no arbitrary purge or assertion of unlimited approved retention.

## Evidence and remaining work

Local database tests exercise eight simultaneous distinct-phone requests, exactly N accepted orders, zero blocked order/Purchase/stock effects, durable replay, changed-proof conflict, original receipt precedence, hard admission limits, canonical IPv6, expiry/unblock, foreign workspaces, both agent roles, inactive administrators and denied direct mutation/digest access. HTTP tests verify cookie/page isolation, definite blocked recovery and same-request post-unblock acceptance. Native and browser helper tests preserve pending identity and reject hostile contact destinations.

Administrator conversion, contact-state management, optional held-order isolation/release, full browser interaction/screenshots and production privacy/deployment acceptance remain open. External integrations are not required for the local policy tests. The comprehensive completion tracker is authoritative for the latest gate and replay results.
