# Operating Meta tracking

A backend store configuration pins each queued event to a workspace, store and Meta dataset. The sender uses one event per Graph request. The worker acknowledges a request only after a successful HTTP response reporting exactly one received event. Events Manager delivery, matching and deduplication require a separate owner test.

## Backend configuration

Store administrators can now configure each store at `/app/store/tracking`. Database configuration takes precedence over the environment map below, including a disabled database row. The server rechecks active-admin membership and store ownership, encrypts the token and optional Test Events code, and saves with timestamp-based concurrency protection. Returned metadata and audit snapshots exclude both secrets. Provision `TRACKING_ENCRYPTION_ACTIVE_VERSION` and the matching 32-byte hexadecimal `TRACKING_ENCRYPTION_KEY_<VERSION>` in backend secrets. Retain previous keys until every live configuration and retained backup has been rotated or retired. A missing or invalid key fails closed. Disabling a configuration preserves the row, preventing unintended restoration of environment fallback.

Provision `META_TRACKING_DESTINATIONS` as a backend secret with a JSON object keyed by the exact store UUID. Each entry has `workspaceId`, `storeId`, numeric-string `datasetId`, supported `graphVersion`, `accessToken`, boolean `enabled`, optional `purchaseTrigger` (`submit` or `confirmed`) and optional boolean `lifecycle`. Use the Meta dataset assigned to that store. Store the token in the deployment secret manager. Rotate there, redeploy, then verify a synthetic owner-initiated Test Event. Never paste the map into a support ticket or a client-prefixed environment variable.

A configured scheduler calls `GET /api/cron/meta-tracking` with the existing bearer cron secret. Each invocation claims at most ten rows and returns counts. Production deployment and scheduler cadence require owner configuration. Preview workers exit before leasing any work. Each database lease lasts two minutes; request timeouts are ten seconds.

## Delivery and recovery

The administration events page filters by store and state and shows immutable event IDs, presence-only match signals, timestamps, attempts and delivery history. Migration00125 records attempts atomically with database leases. A reclaimed lease is conservatively recorded as unknown. History does not fabricate attempts preceding that migration and contains no match payload or token.

Migration00122 allows an active workspace administrator to requeue an eligible failed event with compare-and-set protection. It preserves event ID, event time, dataset, payload, first attempt and attempt budget. It refuses sent, leased, expired, exhausted, stale or old uncertain events and incompatible database destinations. This action creates an audit entry. It does not create a replacement conversion or establish external receipt. Before intervening in uncertain external outcomes, inspect Events Manager using the existing ID.

- Check admin-readable event name, state, attempts and timestamps for the store. Matching data and backend credentials are excluded from those columns.
- A transient outcome retains the original event ID, timestamp, dataset and payload. The next eligible lease runs after exponential backoff. An expired lease can be reclaimed. Another worker's stale acknowledgement cannot change the newer lease.
- Automatic retries stop after ten attempts or 47 hours from the first attempt. Seven-day-old events expire. An operator investigating an ambiguous old result must check Events Manager before any manual intervention. A fresh event ID would represent a new conversion.
- A changed or disabled destination suppresses previously queued events. Check the affected dataset and store scope before enabling the scheduler.
- Purchase uses saved exact merchandise plus the recorded delivery fee in DZD. Returned orders emit a separate custom event. The event identifier has no authority to retrieve a private receipt.
- Treat even hashed match data as restricted personal data. Production activation requires the store's approved disclosure, consent flow, retention period, deletion procedures and restricted backend access.

## Evidence and open operations

Migration 00105 creates the outbox and worker RPCs. Migration 00107 bounds browsing ingress. Migration 00111 captures opted-in checkout attribution and status transitions. The local fixture suite exercises SQL independently of any live Meta account. Operator Test Events still require a configured test dataset, backend token, test code and approval for that destination. Production delivery and account-side diagnostics remain unverified.

## Checkout acceptance evidence

The local checkout purchase integration test uses the real HTTP handler and local service-role database client. A consented order and replay produced one Purchase row with the same public event ID returned for the browser and 4,000 DZD authoritative value. A Sec-GPC checkout persisted its order without creating another attribution row. Tokens in this fixture are synthetic and no sender or external API is invoked.

Admin basket acceptance must preserve the original submit event and private receipt. A later basket change does not create another Purchase. A confirmed-trigger Purchase is generated by the first qualifying confirmation transition using the then-current saved amount. External event matching and deduplication in Events Manager remain unverified.

## Checkout recovery and secret operations

STORE_CHECKOUT_SIGNING_KEY is a backend-only secret of at least 32 bytes. It signs session-bound quotes, request identity proofs and private receipt cookies with separate domains. The read-only recovery endpoint requires the original checkout session and request proof, can reissue a receipt cookie within receipt lifetime, and never creates an order. Expired or unverifiable proofs fail closed.

Replacing the signing key invalidates existing quote, recovery and receipt proofs. The local regression verifies that replacement cannot create a second order from the same request. A production rotation must account for outstanding receipts and support access before replacing the key. There is currently no multi-key receipt verification window. Preserve the existing key through rollback and migrate deployment configuration deliberately. Never delete idempotency rows to recover a failed signature.

The browser persists only request identifiers and pending state. It does not persist customer details for recovery. Timeouts retain the request identity. Native POST retries retain the original request and signed quote. A network timeout cannot establish whether order creation committed.
