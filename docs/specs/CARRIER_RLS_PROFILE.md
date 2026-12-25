# Local order-read RLS performance evidence

Migration 00100 preserves the existing `o_sel` branches and role predicates. It wraps only the STABLE workspace/role/admin helpers and statement-constant authenticated user ID in scalar SELECTs. PostgreSQL then evaluates these as InitPlans instead of invoking them per visible row. No UPDATE/INSERT/DELETE policy, permission grant, financial formula or test timeout changed.

## Measured local plan

Rollback-only fixture: 1,000 synthetic confirmed orders plus 60 seeded orders, authenticated as the seeded workspace admin. Query: `EXPLAIN (ANALYZE, BUFFERS) SELECT count(*) FROM public.orders`. Fixture inserts and candidate policy changes were rolled back after measurement; policy migration was subsequently applied by the official CLI.

| Plan | Execution time | Shared buffer hits | Visible rows |
|---|---:|---:|---:|
| Original policy | 12.538 ms | 2,190 | 1,060 |
| Candidate policy | 0.722 ms | 78 | 1,060 |

Original filter called `current_workspace_id()` and `is_admin()` per order. Optimized plan contained `InitPlan 1` and `InitPlan 2`, each executed once; the agent branches were not executed for the admin. The same role predicates remain and agent/other-workspace visibility is verified by live RLS tests.

The earlier chart investigation separately removed repeated empty-day KPI calls. Privilege tests separately removed repeated Docker process startups while retaining all assertions. These were concrete costs. The repeat-run seasons-view timeout motivated this additional read-policy measurement; the benchmark alone does not prove it accounts for every historical timeout.

An orphaned Next build and two child workers were also found after cancellation of a superseded gate and stopped after verifying their audit-worktree command lines. This establishes concurrent host workload, not a proof of causation for every earlier timeout. Final unrestricted gate results and repeatability are recorded in `docs/COMPLETION_TRACKER.md`.

Fresh local initialization replayed all migrations through 00100; `scripts/gen-types.sh` reported unchanged output after this policy-only migration. Targeted KPI/statistics/RLS/carrier tests passed: 98 tests across five files. No new index or permanent worker restriction was introduced.
