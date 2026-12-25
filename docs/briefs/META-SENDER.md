# Meta backend sender

The server-only adapter accepts a single consented, store-bound event. Its caller must resolve configuration and consent from trusted storage, use the actual occurrence time, supply a public storefront URL without private receipt identifiers and derive purchase value from persisted pricing. The order and browsing ID helpers are shared with the pixel caller. Configure a supported Graph version as a backend value.

The adapter classifies delivery as sent, failed, retry, skipped or expired. The worker owns retry budgets and preserves event IDs across attempts. A positive acknowledgment requires one received event. Preview and development suppress dispatch except for an explicitly owner-initiated Test Events operation carrying its test code. Only a privileged backend may supply that option. Production credentials and platform responses stay server-side.

Local fixture verification passed seven Vitest cases in `src/lib/integrations/meta-capi.test.ts`. Coverage includes Algerian mobile matching, order transitions, shared IDs, malformed payloads, preview suppression, consent and store checks, stale events, acknowledgment validation, transient and permanent failures. All HTTP calls in this suite were intercepted locally. External receipt, match quality, browser deduplication in Events Manager and production configuration still require owner verification.

Meta's documented website parameters include the event source URL, Unix event time, action source, user data and the shared event name/ID pair. An event older than seven days is ineligible. [Official server event parameters](https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/server-event)

### Storefront verification

The published storefront asks for explicit store-scoped consent. Browsing admission uses the trusted Vercel client address, the published product and server-resolved dataset. Migration 00107 accepted 60 requests in a local Postgres counter test, denied request 61 and reopened the bucket after expiry. Anonymous and signed-in clients cannot claim counters directly. [Vercel request headers](https://vercel.com/docs/headers/request-headers)

Local Chrome ran the actual React browsing and checkout pixel code with the external SDK intercepted. It observed zero requests before consent, one product view, one first checkout interaction, and one purchase across repeated invocations with the same event ID. The opaque iframe has no referrer or parent DOM access. Purchase runs on the product page after the authoritative submit acknowledgment. Withdrawal removes browsing frames. A timeout or blocked SDK allows navigation to proceed. The product has a direct order form and no separate cart action.

A separate Next development server and local Postgres test exercised a real 390 px Arabic checkout, with an empty form rejected locally. The valid quote and submit each returned HTTP 200. The driver discarded the accepted response, changed the product price and reloaded. The read-only recovery endpoint returned HTTP 200, one order existed, and a cookie-free receipt request returned 404. The authorized receipt contained the original DZD 4,000 total without recipient data or a pixel. The mapped product/receipt states were also captured at 1,280 px. [Local screenshots](../design/audit/store-checkout/)

Migration 00116 preserves the original request MAC and adds a session/store/page/request binding to newly committed receipt fingerprints. Existing rows retain full-payload replay. New rows support reissuing the receipt cookie without re-sending buyer details. The local database test covered concurrent recovery after unpublishing, a missing session (401), the wrong session or page (404), and expiry (410). The recovery endpoint cannot place an order. Network failures keep the same tab-local request ID. Losing the checkout session prevents reissuing a receipt through recovery.

The focused checkout database, browser ingress, frame and Meta sender suites passed 16 tests together. Browser and database verification used synthetic records. The SDK fixture confirmed local calls and ID equality. Meta receipt and attribution in Events Manager remain unverified.

### Local checkout recovery evidence

The expanded checkout HTTP/Postgres suite passed all five cases in 3.27 seconds. TypeScript exited successfully. Each case creates and cleans a synthetic workspace.

| Acceptance criterion | Result | Observation |
|---|---|---|
| Invalid or unfinished checkout | PASS | Chrome submitted an empty form, displayed validation and made zero checkout requests. Recovery before commit returned 404. |
| Failure after writing customer, lines and receipt | PASS | The final attribution insert failed its Postgres check with SQLSTATE 23514. Exact counts were zero for customers, orders, order lines, receipts, order tracking and tracking events. |
| Retry after transaction failure | PASS | Retrying the same request after correcting its test attribution input produced exactly one row in each of those six tables. |
| Response loss and page reload after commit | PASS | Chrome discarded a successful submit response, then reloaded after a price change. The recovery request returned 200 and the database contained exactly one order. |
| Concurrent submit and recovery | PASS | Concurrent submits returned the same receipt. Concurrent recovery reads after unpublishing the product page returned that receipt and reissued the same signed cookie. |
| Buyer or selection mismatch | PASS for buyer change | Changing the submitted name with the same request ID returned 409. |
| Wrong page or browser session | PASS | Recovery for another page or a different checkout session returned 404. A missing checkout session returned 401. |
| Private receipt and expired proof | PASS | The cookie-free receipt request returned 404. Recovery without the receipt cookie but with the original checkout session reissued the receipt cookie. An expired receipt returned 410 and the order count stayed at one. |
| Signing-key replacement | PASS | The old receipt signature yielded no DTO. Recovery returned 404 with no Set-Cookie header. Full-payload replay returned 409, with one order in the workspace. |
| Browser event duplication and receipt privacy | PASS locally | Repeated calls used one checkout pixel ID and value in the browser fixture. The real development receipt contained no recipient PII or Meta frame. External Meta delivery remains unverified. |
