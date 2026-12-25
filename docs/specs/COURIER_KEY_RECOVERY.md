# Courier credential key management and dispatch recovery

## Key configuration

Backend-only `COURIER_ENCRYPTION_ACTIVE_VERSION` selects the version for new writes. Each retained version requires `COURIER_ENCRYPTION_KEY_<VERSION>` containing 64 hexadecimal characters (32 random bytes). Version names contain uppercase letters, numbers and underscores. Provision keys through deployment secret management; never place them in public environment variables, browser DTOs, store settings, logs or source control. Missing or malformed keys fail closed.

Keep an access-controlled backup of every key version needed by persisted ciphertext, separately from database backups. Losing the key prevents recovery of those credentials; obtain new courier credentials rather than guessing or bypassing encryption. Ciphertext is authenticated to workspace/store/courier identity, so copying it to another scope fails.

## Rotation procedure

Provision the new version on every backend while retaining old versions. Change the active version only after deployment key availability is confirmed. Re-encrypt each row by decrypting with its stored version and scope, then encrypting under the new version and same scope. Use a compare-and-swap on the old row version/ciphertext to avoid overwriting concurrent credential updates. Verify row counts, successful decryption and rollback access before removing old keys. The current code supports versioned reads and writes; a bulk rotation command and deployed key provisioning are NOT verified.

The credential table deliberately has no generic row-audit trigger because it would copy ciphertext into audit payloads. Direct session/anonymous access is revoked. Server authorization checks the existing workspace-admin role; plaintext retrieval derives the store from the persisted order. No new store membership/role model is introduced.

## Uncertain dispatch recovery

Migration 00098 adds observed parcel identity, courier and timestamp to the durable claim. Dispatch records a successfully validated create response before shipment finalization. The admin-only sandbox recovery action reads that durable evidence, checks tracking through the matching courier, then calls a service-role-only row-locking adoption RPC. Adoption creates one shared shipment and one recovery event and completes the claim atomically. A second adoption returns the same shipment. No recovery path invokes create.

If tracking is unavailable, nothing is adopted and the claim remains blocked. If no response was persisted (including a crash after provider creation but before recording its response), the system cannot identify the parcel from local evidence alone. It refuses recovery and does not retry creation. Migration 00099 supplies a controlled escalation queue: the authenticated admin action derives actor identity on the server, and the service-only RPC verifies that actor's active workspace-admin profile, records reason/time/actor, and retains the uncertain claim. It never releases the claim or creates a parcel. Provider-dashboard investigation is required; no operator evidence-adoption interface is implemented.

The current official OpenAPI was inspected: operations are orders, track, rates, desks, label, cancel, couriers, wilayas, communes, health and stats. Tracking requires `courier` and `trackingNumber`; there is no reference-search operation. The endpoint documentation calls reference an idempotency handle but explicitly warns that retrying create produces a duplicate. Thus this integration does not assume server-side replay protection. Source: https://freeship.dzbuild.com/docs/endpoints and https://freeship.dzbuild.com/openapi.json.

Local automated evidence covers a new application client reading persisted evidence, provider outage, unknown-outcome refusal, concurrent recovery, a single recovery event and unchanged create-call count. This is not a live provider or process-kill test. No production verification has been performed.
