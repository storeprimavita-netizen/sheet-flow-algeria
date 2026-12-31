VERDICT: PASS

# Independent domain and tracking-retry review

Scope: docs/briefs/STORE-DOMAINS.md; migrations 00118,00123,00128,00122,00125; domain action/DNS/resolver code; proxy and custom-host checkout/receipt trust boundaries; retry action, diagnostics, worker and attempt history. This reviewer did not implement these components. CONF-4 is excluded from this independent verdict because this reviewer implemented it.

Security Review Progress:
- [x] Step 1: Mapped entry points and trust boundaries
- [x] Step 2: Read OWASP review checklist and JavaScript/TypeScript references
- [x] Step 3: Swept relevant access, input, integrity, data-protection and failure paths
- [x] Step 4: Triaged candidates against reachability, validation and actual privileges
- [x] Step 5: Reported confirmed findings and verification limits

## Original confirmed finding (resolved by 00136)

[MEDIUM] Legacy verified domains with no expiry cannot complete ownership recovery (OWASP A10:2025, availability/migration compatibility)

Location: supabase/migrations/00123_store_domain_lifecycle.sql:4 and:32; supabase/migrations/00118_store_domains.sql verified-host unique index.

Path: a valid00118 domain has verified_at set, but no verified_expires_at existed in that schema →00123 adds a nullable expiry without classifying those historical proofs → a different store completes a fresh DNS proof → record_store_domain_verification releases only rows whose expiry compares <= the current time → SQL NULL never matches → the unique verified-host index rejects the new proof with 23505.

Impact: an administrator who controls the domain's current DNS cannot recover the hostname when its previous verified owner is abandoned and the historical expiry is NULL. Routing correctly fails closed, so this is an availability/ownership-recovery defect, with no demonstrated unauthorized takeover or customer disclosure. A prior owner reset or privileged repair is currently required indefinitely, rather than a bounded historical proof lifetime.

Evidence: a separate actual Postgres transaction inserted two synthetic workspaces/stores and a historical row verified 60 days ago with a NULL expiry. Calling record_store_domain_verification for the second valid stored claim produced unique_violation 23505. The probe printed REPRODUCED and returned BEGIN/DO/ROLLBACK with exit 0. No synthetic probe data remained and no DNS request or production operation was performed.

Fix: explicitly handle historical NULL expiries under a documented bounded-proof policy in the migration/recovery function. Preserve the unique owner and challenge identity rules. Add a real database regression for the legacy shape and retain the ordinary live-proof conflict/concurrency cases. Do not silently mark unknown TLS certificates ready.

Confidence: Confirmed.

## Passed boundaries

| Criterion | Result | Evidence |
|---|---|---|
| Domain request/action authorization | PASS locally | Strict action schemas reject certificate fields and unexpected workspace data. Active admin and owned store/domain are checked with the session client before privileged DNS recording. Column grants prohibit client proof, certificate and activation writes. |
| Domain ownership and active routing | PASS for current-expiry records | Actual DB tests cover competing proofs, stale challenges, explicit activation, foreign/anonymous/downgraded callers, deactivation/reset/revocation and normal expiring-claim transfer. Composite store/workspace FK and verified-host uniqueness protect ownership. |
| Host/origin/store boundaries | PASS for exercised paths | Exact normalized host mapping, internal header replacement/stripping, forbidden app/auth/webhook/cron and foreign-store paths, exact custom HTTPS origin, scoped checkout/recovery, signed host-scoped receipt proof. Existing actual HTTP evidence is separately documented by the builder; this review did not rerun the opt-in server suite. |
| Safe tracking resend | PASS locally | Active workspace admin, row lock, expected-row timestamp, failed-only state, remaining 10-attempt / 7-day / 47-hour budget and pinned dataset checks. It queues the same event identity/payload/time; disabled settings fail closed. Concurrency gives one winner. |
| Durable tracking history | PASS locally | Claims and acknowledgements transactionally write attempt rows. Reclaimed leases record unknown, restarted workers retain history, stale acknowledgements cannot finalize a newer claim. Foreign admins/agents cannot read attempt history and authenticated deletion is denied. |
| Tracking diagnostics privacy | PASS for inspected grants/query | Explicit workspace/store checks, bounded 50-event / 500-attempt reads, strict filters and no payload, matching identifier or credential projection. Only indicator names are granted. Manual-retry audit records safe status/attempt metadata. |

## Executed tests

One combined unrestricted focused invocation with actual local Supabase credentials passed 32 tests across 7 files with 0 skips: domains.test.ts, domain-routing.test.ts, domains.rls.test.ts, domains/actions.test.ts, checkout-http.rls.test.ts, meta-retry.rls.test.ts and tracking/events/data.test.ts. Duration 7.33 seconds. No assertion, timeout, worker restriction or builder source was changed during this review.

No confirmed cross-tenant access, direct-client TLS attestation, private receipt disclosure or unsafe change of Meta event identity was found in the inspected scope. Empty search paths in service-only invoker DNS/TLS functions use fully qualified business relations; they were not reported as an authorization bypass. The public lifecycle definer functions have the explicit pg_catalog,pg_temp repair.

## Blocked and unverified

BLOCKED: public DNS ownership queries, hosting-provider registration, actual certificate issuance/renewal, deployed HTTPS origin/header behavior, external Meta receipt and production operation need approved infrastructure and account evidence. This review made no external requests. UI screenshot acceptance is outside this security-only pass. Full-project gate and independent fresh replay including the latest migrations remain the coordinator's acceptance work.

This verdict does not mark STORE-6, TRACK-5, CARRIER-1, DZSHIP-1 or the project DONE. The original finding is retained for audit. Its subsequent resolution is documented below.

## Additional regression prepared after the finding

With coordinator approval, domains.rls.test.ts now includes a permanent legacy-shape regression: a sixty-day-old proof with NULL expiry must release to a fresh proof, a two-day-old proof must retain its bounded ownership, and fresh verification must not invent TLS readiness or activation. The first attempt to run this added case stopped during module import with 0 tests executed: next/cache.js could not resolve next/dist/server/web/spec-extension/unstable-cache. The required runtime file was then observed to reappear locally. This import interruption is recorded separately from an application assertion failure. Re-run the unchanged regression after the dependency operation and migration 00136 complete.

## Independent re-review after 00136

PASS for the inspected local source and database boundaries. The sole confirmed finding is closed by 00136_legacy_domain_proof_expiry.sql. The migration derives legacy expiry from each actual verified_at plus the existing thirty-day policy and disables activation. It does not invent a recent proof or TLS evidence. The replacement function handles the same legacy shape with a COALESCE bound, retains the hostname advisory lock, exact stored workspace/store/hostname/challenge identity, unique verified owner and challenge rotation. Its execution privileges remain service-role-only.

The unchanged new regression now passes: a sixty-day-old NULL-expiry claim releases to a fresh stored proof, a two-day-old claim still conflicts, the original owner can renew only with the exact fresh DNS fixture, and neither recovery grants TLS readiness nor automatic activation. A combined rerun of the same seven domain/checkout/retry/diagnostics files passed 33 tests with 0 skips in 5.60 seconds. This re-review made no implementation changes and no external requests.

The earlier missing Next runtime import no longer reproduces after the coordinator's dependency restoration. It remains recorded as an environment interruption rather than an application assertion result. Production DNS/TLS, deployed routing and external delivery remain BLOCKED; the visual acceptance matrix is still outside this review. The complete gate and fresh replay are separate coordinator evidence. This scoped PASS does not close the project or any feature's outstanding operational criteria.
