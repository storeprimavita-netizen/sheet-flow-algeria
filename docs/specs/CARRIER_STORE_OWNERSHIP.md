# Carrier store ownership design

Implementation update: migration 00097 now implements nullable ownership, workspace/store foreign keys, derived shipment/claim ownership and post-dispatch ownership locking. Migration 00098 records recovery evidence; 00099 adds durable manual review. All replayed through the official local CLI fresh-reset workflow. Credentials are stored as server-only authenticated ciphertext, with key/version handling documented in `COURIER_KEY_RECOVERY.md`. The original design and risks below remain applicable; the final historical acceptance paragraph is superseded by `CARRIER_COMPLETION_EVIDENCE.md` and the completion tracker.

## Existing authority

Stores belong to workspaces through `(id, workspace_id)`. Orders currently belong only to workspaces. Existing admin authorization applies across the workspace; introducing store membership would change permissions reserved by D28. Store settings explicitly prohibit secrets. No reliable historic order-to-store attribution is present.

## Ownership and safe migration

Add nullable `orders.store_id` with a composite `(store_id, workspace_id)` foreign key to stores, `ON DELETE RESTRICT`, plus an ownership lookup index. NULL means legacy/unattributed; it must never select default courier credentials. Preserve existing orders and ZR paths without assigning a store by product, name, current slug, or the number of stores. A product can be listed by multiple stores and today's store count does not establish historical ownership.

New storefront orders must receive store identity from the validated server-side page/store lookup. Manual/imported orders require explicit attribution before store-specific dispatch. Backfill only from authoritative recorded source identifiers or an owner-reviewed mapping; audit every assignment. Report unresolved counts and leave them NULL. Never bulk assign existing orders to an arbitrary store.

For shared shipments and claims, carry store identity copied from the locked order, and enforce composite order/workspace/store references. Preserve a legacy path for existing ZR rows with NULL store identity. Reject store changes after a dispatch claim or shipment exists. Do not let request-supplied store IDs choose credentials independently of the order.

## Credentials and authorization

Use a separate store courier configuration table keyed by workspace/store/provider/courier. No secrets in stores.settings, shipment payloads, browser DTOs, audit diffs or logs. Persist only authenticated ciphertext with a key version; use the project's established encryption facility if available, otherwise review a server-only encryption module and key rotation procedure before enabling persistence. Missing key configuration fails closed. Sandbox stores need no merchant secret.

Every server operation must authenticate the current admin, resolve the order in that admin's workspace, require explicit store ownership, and match shipment, claim and credential store IDs. Existing workspace admins retain their existing access; changing to store-restricted users requires an explicit permission decision under D28. RLS alone cannot distinguish two stores for a user currently authorized for the entire workspace. Cross-store IDOR tests must exercise mismatched order/config/shipment IDs, including two stores in the same workspace and another workspace.

## Migration and release risks

- Ambiguous historical ownership cannot be inferred safely. Review mappings before applying a backfill.
- Composite foreign keys need matching unique indexes. Validate existing rows before adding constraints; measure lock duration on representative local data.
- Never roll back ownership or claims while external operations are pending or uncertain. Export mappings and reconcile first.
- Credential key rotation, recovery, redaction and deployment key availability need verification before real dispatch.
- This design does not authorize real parcels or alter customer charges, profit, revenue, order statuses or roles.

## Acceptance still open

This document is a migration design, not a completed architecture decision. Migration, credential persistence, store-scoped dispatch, cross-store tests and production key verification remain unimplemented. Owner confirmation is required for any new store membership/permission model; it is independent of the safe nullable ownership model above.
