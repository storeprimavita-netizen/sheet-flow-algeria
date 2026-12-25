# Shared dispatch ownership and operational readiness

Monitoring update: migration 00102 now supplies a durable alert outbox and attempt history for stale, uncertain and escalated operations. `/api/cron/dispatch-monitor` is cron-secret protected; workspace-bound destinations live only in backend configuration. Actual local HTTP delivery, retry, deduplication and escalation are integration tested. Production scheduler/receivers are not configured or verified. See `DISPATCH_MONITORING.md` for activation, audit queries and owner inputs, and `DZSHIP_TRANSPORT_AUDIT.md` for the latest successful client comparison and sandbox lifecycle.

## Creation paths

- ZR admin action, bulk action, auto-push after confirmation and shared ZR adapter all converge on `pushToZR`.
- `pushToZR` retains existing eligibility, pricing, territories, hub selection, external-ID lookup, persistence, webhooks, polling and status mappings. Before POSTing a new parcel it must obtain `acquire_shipment_dispatch` with `p_link_only=false`.
- The explicit DZShip sandbox order action calls `dispatchDZShipOrder`, which obtains the same RPC reservation before calling its adapter.
- Low-level carrier transports and the isolated opt-in sandbox adapter test are not order dispatch entry points. No checkout path was added and no real courier was called for verification.

## Database guarantee

Migration 00101 extends the existing claim table, whose order primary key is shared across providers. Acquisition locks the order, checks workspace/admin authority (or service role), validates the persisted store and provider identity, then inserts one durable operation UUID. There is no provider-specific competing lock. A concurrent loser receives no operation and cannot create through either application path.

States remain pending, uncertain and completed. Reservations do not expire. A restart never authorizes another create. Provider, courier, workspace, store, order, reference and operation identity cannot be reassigned. State cannot move completed→pending/uncertain or uncertain→pending. An observed courier must match the reserved owner.

The transition table records operation/provider, prior/new state, time and authenticated actor where present. Service-role automation may have NULL actor; the operation UUID remains its correlation identity. Browser roles cannot write claims or transition records, and only workspace admins can read them.

ZR may perform its existing external-ID lookup without creating. A verified match can acquire a link-only reservation or reuse its own pending/uncertain reservation and persist the existing parcel. If lookup is unavailable or no match is confirmed, its existing reservation remains blocked. Successful ZR persistence mirrors the shared shipment and completes the same claim transactionally. The DZ-specific recovery/finalization functions cannot operate on a ZR claim.

## History and replacements

Existing shipment history is retained; the migration does not delete, rewrite or synthesize ZR parcels. Existing DZ claims gain operation IDs and a transition snapshot. Legacy ZR orders with unknown store ownership retain NULL; DZ dispatch still requires explicit store attribution. Existing shared/ZR shipment rows prevent a fresh create. A replacement order has its own UUID and can acquire its own operation; swapped originals remain ineligible. Deleting a shipment does not authorize another external create; a verified existing ZR parcel can be relinked. Claims must never be deleted as a retry mechanism.

## Uncertain outcomes

If an external request may have been sent, mark the operation uncertain. If that state write fails, the original pending reservation still blocks all subsequent creates. Do not infer non-creation from timeouts, rate limits, process exit, unavailable lookup or delayed provider visibility. Preserve the reservation, use verified external identifiers where supported, and escalate missing evidence to the manual review queue. See `COURIER_KEY_RECOVERY.md` for observed-response adoption and unresolved-reference handling.

Admin monitoring query (RLS applies):

```sql
select operation_id, order_id, store_id, carrier, courier_key, state,
       created_at, updated_at
from public.shipment_dispatch_claims
where state in ('pending', 'uncertain')
order by created_at;
```

Review transitions by operation_id and manual reviews by order_id. Do not put recipient data, courier secrets or ciphertext into alert payloads. Alert thresholds, recipients and production delivery need explicit operational configuration and testing; no alert integration is claimed here.

## Deployment and rollback prerequisites

Quiesce dispatch on old application versions before rollout: an old ZR binary does not acquire the shared reservation. Drain in-flight requests before enabling the new version. The same requirement applies before any rollback. Preserve operation IDs, evidence and transitions and reconcile open requests; dropping claims or deploying the old creation path while dispatch remains enabled is unsafe. Production schema rollout is owner-controlled and was not performed.

Local fresh replay and generated types are verified through 00101. Production schema state is unverified. Local production opt-ins are false; no active encryption version/key is configured in the development environment. This says nothing about the deployed secret store, which was not accessible for verification. The repository schedules ZR polling; it does not establish stale-claim alert delivery. Real merchant configuration/options, deployed secrets/key rotation, alerts, remote migrations and real-courier recovery remain production blockers.

## Automated evidence

Nine local Postgres tests use simulated couriers and actual shared acquisition: simultaneous ZR-first/DZ-first requests; each provider explicitly held in-flight while the other is refused; repeated requests; ZR timeout plus same-parcel lookup after client restart; unknown DZ timeout plus manual review; legacy ZR and invalid store identity; session-admin permission with ownership immutability; and a child Node process exiting after acquisition. Counts assert one provider initiates creation and recovery never creates again. Transition chains include pending→uncertain→completed. Existing ZR regression assertions are retained, with additional denied-acquisition and no-retry-on-429 cases.
