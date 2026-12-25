# Shared dispatch monitoring and notification operations

## Implemented behavior

Migration 00102 adds workspace-admin monitoring settings, a deduplicated notification outbox and service-managed delivery attempts. Settings are disabled unless explicitly enabled. Stale pending claims, uncertain claims and unresolved escalations are distinct alert kinds. Thresholds measure age since operation creation; manual review does not postpone escalation. Each operation/kind can enqueue once. Completed or reclassified claims cancel queued obsolete notices.

Security hardening: inherited default table grants were explicitly removed from the configuration table before granting CRUD. Migration 00103 also removes TRUNCATE/TRIGGER/REFERENCES on an already-applied development copy. An actual database privilege test asserts all three false for authenticated roles; RLS alone cannot protect TRUNCATE.

`GET /api/cron/dispatch-monitor` requires the existing constant-time CRON_SECRET bearer check. It accepts no destination/workspace parameters. The worker leases at most 20 due notices with SKIP LOCKED and a 30-second lease, delivers them concurrently with a 10-second HTTP deadline, and records results. Notification retries never create/release/retry dispatch claims.

Failed delivery uses bounded exponential backoff (configurable base/max attempts, capped at one hour). Expired worker leases produce an unknown attempt and can be reclaimed. Late acknowledgements cannot overwrite a newer lease. Retry exhaustion is retained as failed; a separate escalation can still be delivered to its configured destination. A resolved claim does not erase its notification audit history. Workspace/order deletion follows the schema's cascade retention rules; agree production retention before deployment.

## Destinations and authorization

Backend secret configuration `DISPATCH_ALERT_DESTINATIONS` maps a destination name to `{workspaceId,url,token?}`. Each target must match the alert workspace. An admin can configure only their workspace settings and cannot use another workspace's backend target. URLs/tokens are never stored in settings, outbox, attempt rows, audit payloads or route responses. HTTP response bodies are discarded; error records contain only a bounded category and status code. HTTPS is mandatory, except loopback HTTP in NODE_ENV=test. Redirects are rejected.

Example shape, provisioned in a secret store (placeholders are not executable configuration):

```json
{
  "ops_primary": {
    "workspaceId": "<workspace UUID>",
    "url": "https://approved.example/dispatch-alerts",
    "token": "<destination-specific secret>"
  },
  "ops_escalation": {
    "workspaceId": "<same workspace UUID>",
    "url": "https://approved.example/on-call",
    "token": "<separate destination secret>"
  }
}
```

Do not reuse CRON_SECRET as the destination token. Cron authorization grants global worker execution; destination tokens authorize only their receiver.

The receiver must acknowledge with HTTP 2xx and durably deduplicate `Idempotency-Key` (also payload alertId). Delivery is at least once: an accepted request with a lost acknowledgement can be sent again with the SAME key. Exactly-once third-party notification cannot be guaranteed if a receiver ignores that key. Never treat notification transport failure as a dispatch result.

Coordinate token rotation by temporarily accepting old/new receiver tokens, deploying the new backend mapping consistently to every worker, draining in-flight jobs, then revoking the old token. Destination changes apply to new alert snapshots; changing the backend URL behind an existing key requires preserving receiver deduplication history. Do not create a new alert ID just to retry an uncertain notification.

Payload contains alertId, operationId, workspaceId, orderId, kind, claimState and alert creation time. It contains no customer contents, courier credentials or financial data. Receivers should resolve current operation state before taking manual action.

## Configuration and activation

1. Owner supplies an approved test receiver and on-call/escalation destination, their workspace IDs and secret-store tokens. Do not send secrets through chat.
2. Provision destination mapping and a distinct CRON_SECRET in the deployment environment. Verify auth, HTTPS, receiver idempotency and acknowledged delivery before enabling workspace settings.
3. Configure destination names and thresholds in `dispatch_monitor_settings`, initially disabled. Defaults: pending stale 900s, uncertain 300s, escalation 3600s, 5 attempts, 60s retry base. Owners choose appropriate thresholds and escalation policy; these do not affect dispatch eligibility or money.
4. Configure an approved scheduler for `/api/cron/dispatch-monitor` and verify its authorized request and recorded execution. The repo does not silently add a paid-plan-dependent Vercel cron cadence. Existing vercel.json still schedules only ZR polling. Scheduler/provider plan, cadence and failure alerts require owner confirmation/configuration.
5. Enable the workspace settings after the above smoke test. Disabling settings prevents new leasing; an already in-flight notification may finish and remains audited.

## Operator queries (workspace-admin RLS)

```sql
select id, operation_id, kind, destination_key, status, attempt_count,
       next_attempt_at, delivered_at
from public.dispatch_alerts order by created_at desc;

select alert_id, attempt_number, outcome, response_status, error_code,
       started_at, finished_at
from public.dispatch_alert_attempts order by started_at desc;
```

Investigate failed/config attempts against backend mapping and workspace binding; never paste URLs/tokens into logs. For transport/HTTP failures, verify receiver availability and retry due time. For unknown lease-expired attempts, check receiver receipts by alert ID before intervention. Preserve the same alert ID for any controlled manual retry so receiver deduplication remains effective. A failed primary channel does not imply escalation delivery succeeds; monitor both channels and the scheduler's HTTP/503 status. Do not delete dispatch reservations to clear alerts.

The scheduler response's failed count means an attempted delivery failed, even when HTTP 200 indicates its result was durably recorded for retry. Operational supervision must inspect failed/unrecorded counts and terminal failed outbox rows, not only HTTP status. Prefer an independent escalation channel. Configure platform/APM redaction for Authorization headers, destination URL queries and secret environment values; application code does not log these values or receiver response bodies.

## Verified evidence and remaining production inputs

Local integration tests use real Postgres and an explicitly local HTTP receiver. They assert actual HTTP 202 receipt/auth/idempotency key, persisted delivery attempts/results, HTTP 503 recovery after a new client, lost acknowledgement with one receiver-side acceptance, stale/uncertain classification, escalation path, lease recovery/late-ack refusal, cancellation/concurrent-worker exclusion, retry exhaustion, config failure, tenant destination binding and RLS history protection. Cron authorization is separately tested. This is not unit-only or mocked HTTP delivery evidence.

No externally hosted receiver or deployment destination was supplied. External destination delivery, deployed secrets, scheduled execution, receiver deduplication contract, on-call acknowledgement, escalation policy and retention remain BLOCKED/unverified. Local development flags confirm no destination mapping, cron secret, active courier encryption version or production courier opt-in is provisioned. That does not establish the contents of any production secret store. Neither CARRIER-1 nor DZSHIP-1 is complete.
