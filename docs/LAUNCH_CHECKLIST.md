# Launch checklist

Record exact evidence in COMPLETION_TRACKER.md. Production status remains unverified.

- [ ] Resolve applicable dependency advisories and run the unrestricted gate with local database integration credentials.
- [ ] Verify the exact outgoing migration revision and generated type parity. Independent disposable replay through00131 has passed locally; later migrations require their own evidence.
- [ ] Record the outgoing branch and commit. Owner controls main merge and production deployment.
- [ ] Rehearse restoration from a production backup in a disposable environment. Record the recovery point and restore time.
- [ ] Owner approves and applies the reviewed production migration ledger before rollout. Compare generated types.
- [ ] Provision backend Supabase keys, HTTPS APP_URL, STORE_CHECKOUT_SIGNING_KEY, CRON_SECRET and versioned courier encryption keys. Service credentials must never use NEXT_PUBLIC names.
- [ ] Preserve the checkout signing key during rollback. Replacement invalidates quote, receipt and recovery proofs.
- [ ] Verify deployed auth URLs, admin login, agent permissions, tenant isolation and disabled-user behavior.
- [ ] Configure per-store Meta datasets and backend tokens, approved Test Events codes and disclosures. Verify Events Manager receipt, browser/server IDs, DZD values and deduplication.
- [ ] Configure workspace-bound DISPATCH_ALERT_DESTINATIONS. Verify actual external receipt, retry, deduplication and escalation history.
- [ ] Approve hosting plan and scheduler cadence. Checked-in Vercel config schedules daily ZR sync at06:00UTC and team notifications at06:15UTC. Configure authenticated dispatch-monitor and meta-tracking jobs, choose a sufficiently frequent notification worker where needed, and observe execution. Daily scheduling cannot promise timely callback or one-hour meeting alerts.
- [ ] Verify courier capabilities, encrypted store credentials and key rotation. Real parcels require separate authorization.
- [ ] Verify webhook secrets, signature validation and replay using synthetic signed fixtures before authorized external tests.
- [ ] Complete store assets, approved policies and domain DNS/TLS. Verify published-only pages, navigation and checkout recovery across themes and screen sizes.
- [ ] Verify operational logs, alert history, permissions, recovery ownership and incident contacts. Exclude tokens and customer details from logs.
- [ ] Provision tracking encryption keys separately from courier/notification keys and retain previous versions for rotation and restore. Verify per-store disabled configuration, write-only secrets and event history permissions in the target deployment.
- [ ] Verify Telegram private linking/webhook secret and approved ntfy subscriptions. Confirm actual receiver receipts, retry history and channel withdrawal. The local fixture sender and webhook response acknowledgements do not establish external delivery.
- [ ] If Clarity is configured, approve its privacy disclosure, consent category, retention and access. Verify strict masking and URL-parameter masking with authorized synthetic sessions before activation. Keep receipts and back office excluded.
- [ ] Observe deployed release and jobs for the agreed monitoring period before recording production verification.

## Recovery

Use a reviewed application rollback with compatible schema. Review shared dispatch ownership before reverting dispatch code. Preserve uncertain courier claims until reconciliation.

Database recovery requires an approved forward fix or rehearsed restore. Remote migrations, destructive production actions, real parcels, customer messages and ad events retain their authorization requirements.

Consult specs/SHARED_DISPATCH_OPERATIONS.md, specs/COURIER_KEY_RECOVERY.md, specs/DISPATCH_MONITORING.md and specs/META_OPERATIONS.md.
