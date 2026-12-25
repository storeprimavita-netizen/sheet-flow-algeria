# Launch checklist

Record exact evidence in COMPLETION_TRACKER.md. Production status remains unverified.

- [ ] Resolve applicable dependency advisories and run the unrestricted gate with local database integration credentials.
- [ ] Verify independent disposable replay through 00117 and generated type parity. Review later migrations separately.
- [ ] Record the outgoing branch and commit. Owner controls main merge and production deployment.
- [ ] Rehearse restoration from a production backup in a disposable environment. Record the recovery point and restore time.
- [ ] Owner approves and applies the reviewed production migration ledger before rollout. Compare generated types.
- [ ] Provision backend Supabase keys, HTTPS APP_URL, STORE_CHECKOUT_SIGNING_KEY, CRON_SECRET and versioned courier encryption keys. Service credentials must never use NEXT_PUBLIC names.
- [ ] Preserve the checkout signing key during rollback. Replacement invalidates quote, receipt and recovery proofs.
- [ ] Verify deployed auth URLs, admin login, agent permissions, tenant isolation and disabled-user behavior.
- [ ] Configure per-store Meta datasets and backend tokens, approved Test Events codes and disclosures. Verify Events Manager receipt, browser/server IDs, DZD values and deduplication.
- [ ] Configure workspace-bound DISPATCH_ALERT_DESTINATIONS. Verify actual external receipt, retry, deduplication and escalation history.
- [ ] Approve hosting plan and scheduler cadence. Checked-in Vercel config schedules only daily ZR sync. Configure authenticated dispatch-monitor and meta-tracking jobs and observe execution.
- [ ] Verify courier capabilities, encrypted store credentials and key rotation. Real parcels require separate authorization.
- [ ] Verify webhook secrets, signature validation and replay using synthetic signed fixtures before authorized external tests.
- [ ] Complete store assets, approved policies and domain DNS/TLS. Verify published-only pages, navigation and checkout recovery across themes and screen sizes.
- [ ] Verify operational logs, alert history, permissions, recovery ownership and incident contacts. Exclude tokens and customer details from logs.
- [ ] Observe deployed release and jobs for the agreed monitoring period before recording production verification.

## Recovery

Use a reviewed application rollback with compatible schema. Review shared dispatch ownership before reverting dispatch code. Preserve uncertain courier claims until reconciliation.

Database recovery requires an approved forward fix or rehearsed restore. Remote migrations, destructive production actions, real parcels, customer messages and ad events retain their authorization requirements.

Consult specs/SHARED_DISPATCH_OPERATIONS.md, specs/COURIER_KEY_RECOVERY.md, specs/DISPATCH_MONITORING.md and specs/META_OPERATIONS.md.
