# CARRIER-1 / DZSHIP-1 acceptance evidence

## Latest verified revision — supersedes historical matrix below

Operational revision: fresh local replay is verified through 00103. Monitoring now has 12 actual-Postgres/local-HTTP integration cases plus 3 cron unit cases, including acknowledged delivery, failure/backoff, receiver idempotency, escalation, tenant binding and privilege hardening. Both final unrestricted complete gates passed with 1,479 tests / 7 skipped each, including builds/security checks. The latest unchanged DZShip adapter passed its sandbox lifecycle; matched fetch/HTTPS/curl rate requests all returned 200 in both client orders. External test receiver verification is pending the owner's configured destination name, workspace and readiness confirmation. Production scheduled delivery and secrets remain unverified. See DISPATCH_MONITORING.md and DZSHIP_TRANSPORT_AUDIT.md.

Cross-provider update: migration 00101 now extends the existing reservation across ZR and DZShip. Fresh local initialization through 00101 passed; official types were refreshed and reproduced unchanged after fresh replay. Nine actual-Postgres tests verify both simultaneous call orders, each provider held in-flight, repeat requests, timeout/restart/recovery, manual escalation, legacy store ownership, immutable identity, permissions and actual child-process exit. ZR regression tests also verify that denied acquisition prevents creation and 429 creates are not retried. Gate 1: GATE OK, 1,464 passed / 7 skipped with default parallelism; gate 2 is recorded in the tracker. See `SHARED_DISPATCH_OPERATIONS.md` for rollout and production limitations. Earlier 00100 results below remain historical evidence.

Fresh local reset through `scripts/db-reset.sh` replayed migrations through 00100 and seeded successfully. CLI 3.5.0 replay and generated types are verified. `scripts/gen-types.sh` regenerated types through 00099 and reported unchanged output after the policy-only 00100 replay. TypeScript passed. The CLI was obtained from the official npm Windows package via a resumed curl download; project dependencies were not changed. No migration history was manually marked applied.

Historical sandbox transport failures were superseded in the operational revision: the current adapter completed rates, desks, create, tracking/event persistence, PDF label, cancellation and unchanged order status in one opt-in lifecycle test. Matched request diagnostics also returned valid rates through all three clients. Historical intermittent network failure causation remains inconclusive; no timeout or creation retry was changed. No real courier was called.

The unrestricted full-gate test stage after migration 00100 passed with explicit local anon/service credentials: 1,453 passed, 7 skipped. No worker restriction or timeout override was used. Before 00100, one complete unrestricted gate passed, then a repeat had a seasons-view timeout. See `CARRIER_RLS_PROFILE.md` for the measured policy optimization and the completion tracker for final gate/repeatability results.

| Current criterion | Status | Evidence / limitation |
|---|---|---|
| Fresh schema and migration-history parity | PASS | Fresh reset through 00100; no manually repaired history |
| Generated types and affected query typing | PASS | Official local workflow; reproducible output; tsc passes |
| Orders/shipments/events/credentials/dispatch IDOR coverage | PASS for implemented boundaries | Signed-in local admin/agent/other-workspace tests; nested identifier mismatches; ciphertext scope binding; all added carrier actions reject unauthorized callers |
| Same-workspace admin store access | PASS | Existing workspace-wide admin authority preserved; no new store membership rule |
| Unknown create outcome | PASS for safe refusal/escalation | Durable manual review records actor and reason; reservation remains uncertain; resend refused |
| Automatic unknown-reference resolution | BLOCKED | No verified DZShip reference-lookup endpoint or resend-idempotency guarantee; operator must investigate courier dashboard |
| Recorded-response recovery | PASS locally | New client, outage refusal, concurrent adoption, single shipment/event and no extra create call |
| Latest live sandbox lifecycle | PASS for current adapter | One opt-in lifecycle passed; current matched rate probes all 200; historical network transience is not claimed permanently fixed |
| Cross-provider simultaneous creation exclusion | PASS locally | Both use one order-unique reservation; nine database-backed cases cover concurrency, immutable ownership, restart and recovery |
| Production readiness | BLOCKED | Real courier verification, deployment key/rotation checks and monitoring not verified; mandatory integration gaps remain |

## Historical investigation and results

Worktree: `.worktrees/completion-audit`, branch `codex/completion-audit`. Main checkout was inspected and is clean. Neither task is DONE.

## Performance investigation

The far-future chart extends a dense date series to the latest order day. Its outer API limit cannot limit work inside the PL/pgSQL function. Every empty day previously called `kpi_rates` separately, repeatedly executing the same RLS-scoped queries. EXPLAIN ANALYZE measured 1,000 empty-day calls at 270.948 ms with 3,547 buffer hits. Reusing a single result measured 24.130 ms (including cold planning) with 1,537 hits. Migration 00096 evaluates the same function once for empty days; nonempty days, date range, money allocation and rate formulas are unchanged. The function SQL was executed locally; CLI migration-history replay is still required. All 16 chart tests passed, including the far-future test and financial parity.

Index review found existing workspace/status, workspace/product, workspace/date expression, order ID and product-cost primary-key indexes. An RLS-scoped `EXPLAIN (ANALYZE, BUFFERS)` of `wilaya_stats LIMIT 1` used indexed order access and completed in 47.523 ms. This evidence does not justify an additional index.

The privilege tests launched Docker once per assertion: 28 launches in one test and 24 in the other. One launch measured 221.33 ms, enough for 28 launches alone to exceed 5 seconds. Queries now run in two batches. Every original role/table/privilege combination is still individually asserted; row-count assertions were added. No timeout changed.

The unrestricted full gate still produced five variable 5-second timeouts, including a mocked page test. The chart and privilege tests passed. The complete suite with two workers passed: 140 files passed, 2 skipped; 1,438 tests passed, 7 skipped, duration 98.29 seconds. Host/Docker both report 8 CPUs; Docker has approximately 8 GB memory. This supports a contention diagnosis for variable suite timeouts, while the repeat gate remains necessary to establish reliability. The gate and test configuration files are unchanged.

## Acceptance matrix

| Criterion | Status | Evidence or missing work |
|---|---|---|
| Main untouched / worktree scope | PASS | Clean main checkout; audit branch verified |
| Far-future chart performance | PASS | Measured repeated empty calculations removed; existing 16 chart tests pass |
| Privilege-test overhead | PASS | All original checks retained and batched; full-run privilege tests pass |
| Repeatable unrestricted gate | FAIL | Five remaining variable timeouts; two-worker full suite passes |
| Store ownership design | PASS | `CARRIER_STORE_OWNERSHIP.md` defines nullable legacy ownership and safe backfill |
| Store ownership migration/backfill | FAIL | Design only; no ownership migration applied |
| Store-scoped encrypted credentials | FAIL | Not implemented; no encryption-at-rest verification |
| Cross-store IDOR tests | FAIL | Workspace RLS coverage exists; store-level tests do not |
| Sandbox authentication contract | PASS | Sandbox adapter sends no merchant credentials; mocked request assertion |
| Latest live sandbox rates/create/track/sync | BLOCKED | Latest request failed at rates with a transport timeout before creation; later lifecycle operations not reached |
| Mocked timeout/no retry | PASS | Existing adapter test asserts one fetch only |
| Concurrent DZShip creation / uncertain claim | PASS | Local synthetic dispatch test verifies one create and one shipment; timeout leaves durable uncertain claim and retry refusal |
| Reconciliation and safe recovery | FAIL | Uncertain claims block retries; verified adoption/recovery workflow is not implemented |
| Exact courier tracking boundary | PASS | Persisted courier key must match adapter; live local wrong-courier test rejects before network |
| Cross-provider concurrent create exclusion | FAIL | Legacy ZR and DZShip do not yet share one atomic claim |
| Credential/logging/monitoring production audit | FAIL | No completed production configuration/key rotation/monitoring evidence |
| Production readiness | BLOCKED | Mandatory implementation and verification remain; no production verification authorized or performed |

Earlier successful sandbox results apply to the earlier revision only. They are not evidence that the current revision passed the live lifecycle. No real courier request was made during this audit.
