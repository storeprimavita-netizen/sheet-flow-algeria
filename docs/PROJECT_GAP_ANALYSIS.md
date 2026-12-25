# Project gap analysis at the start of the full completion audit

Baseline commit db494aa with uncommitted carrier and operational changes. The map covers 125 roadmap rows. Source discovery found 62 page/HTTP entry points, 150 test files under src and 101 migration files. Counts describe the audit starting point. Passing tests establish only the contracts exercised in those runs.

## Launch-critical gaps

| Area | Condition at baseline | Verification and implementation dependency |
|---|---|---|
| Public purchase | STORE-4 remains open. Store product and form UI predate an accepted public checkout. | Verify server prices, stock, transactional line creation, repeat submit, rate limits, private receipt and customer journey against STORE-4. D28 reserves charge and role changes. |
| Attribution | TRACK.md specifies per-store Meta and TikTok configuration, browser/server IDs and an asynchronous lifecycle outbox. No TRACK implementation branch is present in local refs. | Build on accepted STORE-4 receipts and status changes. Demonstrate consent, dedupe, attribution and redacted retry/expiry evidence on fixtures before a separately authorized test event. |
| Operator notifications | The dispatch monitor serves carrier reservations. NOTIF-1/2/4 require independent order, inbox and phone workflows. | Provide settings, tenant-safe outbox, retry and opt-in delivery. Schedulers need an owner-approved cadence and provider test destination. |
| Courier dispatch | Last recorded local baseline has 1,479 passing and seven skipped twice. Sandbox lifecycle and local delivery evidence are in COMPLETION_TRACKER.md. | Verify approved external receiver, deployment keys and rotation, real configuration and monitoring schedule. Real parcels require separate authorization. |
| Deployment | vercel.json schedules zr-sync daily; dispatch-monitor has an authenticated endpoint. No .github/workflows directory exists. | Establish which deployment system runs the local gate; verify actual scheduler invocation and alert receipts. Owner supplies target, backup/restore rehearsal, secrets and remote migration approval. |
| Frontend and accessibility | Existing review notes identify unsized stock availability, size-chip labels, selected-size savings, contrast and mobile touch targets. | Reproduce each on current product page and admin preview; verify both language directions, themes, responsive layouts, keyboard interaction and error states. |
| Data and security | Local migration replay evidence through 00103 predates this expanded scope. Service, session and public DAL paths have different privileges. | Verify replay and generated types after schema changes; test workspace, role and nested ownership on actual Postgres; inspect secret exposure and logs for each new worker. |
| Pricing input | BACKLOG records ambiguous comma-decimal input in store/form-fields. | Reproduce against the actual persistence path; reject ambiguous input or parse according to documented field semantics. Preserve owner pricing rules. |

## Roadmap coverage

Risk, dependency and plan state come directly from MASTER_PLAN.md. Ancestral means Git reports the task tip as merged into HEAD. Neither ancestry nor a plan status verifies a behavior. For blocked or claimed tasks with prior work, inspect their branch diff and review findings before editing. For risk H tasks use local DB tests where relevant and a complete gate. For UI tasks verify the user journey and both locale/theme combinations.

| Task | Spec | Risk | Dependencies | Plan state | Task ref | Evidence entry | Next action |
|---|---|---|---|---|---|---|---|
| STORE-4 | STORE | H | STORE-3, STORE-3-F, P1-7 | todo | no matching ref | [brief](briefs/STORE-4.md) | Verify dependencies, implement and test against spec |
| TRACK-1 | TRACK | H | STORE-4 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| TRACK-2 | TRACK | H | TRACK-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| TRACK-3 | TRACK | H | TRACK-2 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| NOTIF-1 | NOTIF | H | O-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| NOTIF-2 | NOTIF | H | NOTIF-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| NOTIF-4 | NOTIF | H | NOTIF-2 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| SHIELD-1 | GROW | H | STORE-4 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| STORE-6 | STORE | H | STORE-4, S-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| TRACK-5 | TRACK | L | TRACK-2 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| VAR-1 | STORE | H | STORE-1-F | done | ancestral | [brief](briefs/VAR-1.md) | Recheck acceptance on integrated revision |
| VAR-1-B | STORE | M | VAR-1, STORE-3 | done | ancestral | [brief](briefs/VAR-1-B.md) | Recheck acceptance on integrated revision |
| VAR-1-F | STORE | S | VAR-1 | blocked:gate failed twice — built on v3-VAR-1-F | inspect branch delta | [brief](briefs/VAR-1-F.md) | Compare patch, reproduce blocker, integrate and gate |
| CHART-1 | STATS | L | – | done | ancestral | [brief](briefs/CHART-1.md) | Recheck acceptance on integrated revision |
| CHART-1-B | STATS | S | CHART-1 | done | ancestral | [brief](briefs/CHART-1-B.md) | Recheck acceptance on integrated revision |
| ORD-1 | CONF | H | – | done | ancestral | [brief](briefs/ORD-1.md) | Recheck acceptance on integrated revision |
| PRICE-1 | PRICE | H | – | done | ancestral | [brief](briefs/PRICE-1.md) | Recheck acceptance on integrated revision |
| PRICE-2 | PRICE | H | PRICE-1 | done | ancestral | [brief](briefs/PRICE-2.md) | Recheck acceptance on integrated revision |
| STORE-1 | STORE | H | P0-8 | done | ancestral | [brief](briefs/STORE-1.md) | Recheck acceptance on integrated revision |
| STORE-2 | STORE | H | STORE-1 | done | ancestral | [brief](briefs/STORE-2.md) | Recheck acceptance on integrated revision |
| STORE-3 | STORE | H | STORE-2 | done | ancestral | [brief](briefs/STORE-3.md) | Recheck acceptance on integrated revision |
| P1-7 | CARRIER | H | P0-8, C-2 | done | ancestral | [brief](briefs/P1-7.md) | Recheck acceptance on integrated revision |
| CONF-1 | CONF | H | NAV-1 | done | ancestral | [brief](briefs/CONF-1.md) | Recheck acceptance on integrated revision |
| CONF-1-F | CONF | M | CONF-1 | blocked:review rounds used up with a high finding open — built on v3-CONF-1-F | inspect branch delta | [brief](briefs/CONF-1-F.md) | Compare patch, reproduce blocker, integrate and gate |
| CONF-2 | CONF | H | CONF-1 | done | ancestral | [brief](briefs/CONF-2.md) | Recheck acceptance on integrated revision |
| CONF-3 | CONF | H | CONF-1, CONF-2, STATS-1 | done | ancestral | [brief](briefs/CONF-3.md) | Recheck acceptance on integrated revision |
| STATS-2 | STATS | L | P1-1 | done | ancestral | [brief](briefs/STATS-2.md) | Recheck acceptance on integrated revision |
| STATS-2-F | STATS | L | STATS-2 | done | ancestral | [brief](briefs/STATS-2-F.md) | Recheck acceptance on integrated revision |
| STATS-3 | STATS | L | STATS-2 | done | ancestral | [brief](briefs/STATS-3.md) | Recheck acceptance on integrated revision |
| STATS-3-F | STATS | L | STATS-3 | done | ancestral | [brief](briefs/STATS-3-F.md) | Recheck acceptance on integrated revision |
| PRICE-3 | PRICE | L | PRICE-2, P1-1 | done | ancestral | [brief](briefs/PRICE-3.md) | Recheck acceptance on integrated revision |
| PRICE-3-F | PRICE | L | PRICE-3 | done | ancestral | [brief](briefs/PRICE-3-F.md) | Recheck acceptance on integrated revision |
| PRICE-4 | PRICE | L | PRICE-3 | done | ancestral | [brief](briefs/PRICE-4.md) | Recheck acceptance on integrated revision |
| PRICE-4-F | PRICE | L | PRICE-4 | done | ancestral | [brief](briefs/PRICE-4-F.md) | Recheck acceptance on integrated revision |
| STORE-5 | STORE | H | STORE-4 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| STORE-7 | STORE | L | STORE-2 | done | ancestral | [brief](briefs/STORE-7.md) | Recheck acceptance on integrated revision |
| PRICE-2-F | PRICE | L | PRICE-2 | done | ancestral | [brief](briefs/PRICE-2-F.md) | Recheck acceptance on integrated revision |
| STORE-1-F | STORE | H | STORE-1 | done | ancestral | [brief](briefs/STORE-1-F.md) | Recheck acceptance on integrated revision |
| STORE-2-F | STORE | H | STORE-2 | done | ancestral | [brief](briefs/STORE-2-F.md) | Recheck acceptance on integrated revision |
| ORD-1-F | CONF | L | ORD-1 | done | ancestral | [brief](briefs/ORD-1-F.md) | Recheck acceptance on integrated revision |
| P1-7-H | CARRIER | L | P1-7-G | done | ancestral | [brief](briefs/P1-7-H.md) | Recheck acceptance on integrated revision |
| STORE-1-G | STORE | H | STORE-1-F | done | ancestral | [brief](briefs/STORE-1-G.md) | Recheck acceptance on integrated revision |
| STORE-1-H | STORE | H | STORE-1-G | done | ancestral | [brief](briefs/STORE-1-H.md) | Recheck acceptance on integrated revision |
| STORE-2-G | STORE | L | STORE-2-F | done | ancestral | [brief](briefs/STORE-2-G.md) | Recheck acceptance on integrated revision |
| STORE-2-H | STORE | L | STORE-2-G | done | ancestral | [brief](briefs/STORE-2-H.md) | Recheck acceptance on integrated revision |
| STORE-3-F | STORE | H | STORE-3 | done | ancestral | [brief](briefs/STORE-3-F.md) | Recheck acceptance on integrated revision |
| SRC-1 | GROW | H | STORE-4 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| SELL-1 | GROW | H | STORE-4 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| SELL-2 | GROW | H | SELL-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| CLARITY-1 | GROW | L | STORE-4 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| SEO-1 | GROW | L | STORE-4 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| SEO-2 | GROW | L | SEO-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| LIVE-1 | GROW | H | SRC-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| P0-1…P0-5 | – | H | – | done | no matching ref | see plan | Recheck acceptance on integrated revision |
| ZR-0, ZR-2 | CARRIER | H | – | done | no matching ref | see plan | Recheck acceptance on integrated revision |
| P0-8 | CARRIER | H | O-1 | done | ancestral | [brief](briefs/P0-8.md) | Recheck acceptance on integrated revision |
| P0-8-F | CARRIER | H | P0-8 | done | ancestral | [brief](briefs/P0-8-F.md) | Recheck acceptance on integrated revision |
| P0-8-G | CARRIER | L | P0-8-F | done | ancestral | [brief](briefs/P0-8-G.md) | Recheck acceptance on integrated revision |
| CARRIER-0 | CARRIER | L | O-1 | done | ancestral | [brief](briefs/CARRIER-0.md) | Recheck acceptance on integrated revision |
| CARRIER-0-G | CARRIER | L | CARRIER-0-F | done | ancestral | [brief](briefs/CARRIER-0-G.md) | Recheck acceptance on integrated revision |
| NAV-1 | NAV | L | O-1 | done | ancestral | [brief](briefs/NAV-1.md) | Recheck acceptance on integrated revision |
| NAV-1-F | NAV | L | NAV-1 | done | ancestral | [brief](briefs/NAV-1-F.md) | Recheck acceptance on integrated revision |
| SEC-1 | – | H | – | done | ancestral | [brief](briefs/SEC-1.md) | Recheck acceptance on integrated revision |
| SEC-1-F | – | H | SEC-1 | done | ancestral | [brief](briefs/SEC-1-F.md) | Recheck acceptance on integrated revision |
| SEC-1-G | – | L | SEC-1-F | done | ancestral | [brief](briefs/SEC-1-G.md) | Recheck acceptance on integrated revision |
| SEC-1-H | – | L | SEC-1-G | done | ancestral | [brief](briefs/SEC-1-H.md) | Recheck acceptance on integrated revision |
| NAV-1-G | NAV | L | NAV-1-F | done | ancestral | [brief](briefs/NAV-1-G.md) | Recheck acceptance on integrated revision |
| NAV-2 | NAV | L | NAV-1 | done | ancestral | [brief](briefs/NAV-2.md) | Recheck acceptance on integrated revision |
| NAV-3 | NAV | L | NAV-2 | done | ancestral | [brief](briefs/NAV-3.md) | Recheck acceptance on integrated revision |
| NAV-4 | NAV | L | NAV-1 | done | ancestral | [brief](briefs/NAV-4.md) | Recheck acceptance on integrated revision |
| NAV-4-F | NAV | M | NAV-4 | blocked:review rounds exhausted — built on v3-NAV-4-F (gate OK), review-3 FIX with 1 high (Arabic renamed label loses its first words in the status select) + 2 medium (390 px status column, kanban card label); high/medium count 2 → 3 → 3 so no 4th round; `docs/briefs/NAV-4-F.review-3.md` on the branch, finding 4 needs `/decide` first | inspect branch delta | [brief](briefs/NAV-4-F.md) | Compare patch, reproduce blocker, integrate and gate |
| NAV-4-S | NAV | H | NAV-4 | done | ancestral | [brief](briefs/NAV-4-S.md) | Recheck acceptance on integrated revision |
| NAV-4-S2 | NAV | H | NAV-4-S | done | ancestral | [brief](briefs/NAV-4-S2.md) | Recheck acceptance on integrated revision |
| NAV-4-S3 | NAV | H | NAV-4-S2 | done | ancestral | [brief](briefs/NAV-4-S3.md) | Recheck acceptance on integrated revision |
| NAV-4-V | NAV | L | CONF-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| NAV-5 | NAV | L | NAV-3 | done | ancestral | [brief](briefs/NAV-5.md) | Recheck acceptance on integrated revision |
| NAV-5-F | NAV | L | NAV-5 | done | ancestral | [brief](briefs/NAV-5-F.md) | Recheck acceptance on integrated revision |
| NAV-5-G | NAV | L | NAV-5 | done | ancestral | [brief](briefs/NAV-5-G.md) | Recheck acceptance on integrated revision |
| NAV-5-H | NAV | H | NAV-5 | done | ancestral | [brief](briefs/NAV-5-H.md) | Recheck acceptance on integrated revision |
| NAV-5-I | NAV | L | NAV-5-H | done | ancestral | [brief](briefs/NAV-5-I.md) | Recheck acceptance on integrated revision |
| SEC-1-I | – | L | SEC-1-H | done | ancestral | [brief](briefs/SEC-1-I.md) | Recheck acceptance on integrated revision |
| SEC-1-J | – | L | SEC-1-I | done | inspect branch delta | [brief](briefs/SEC-1-J.md) | Recheck acceptance on integrated revision |
| NAV-1-H | NAV | L | NAV-1-G | blocked:ship failed twice — built on v3-NAV-1-H | inspect branch delta | [brief](briefs/NAV-1-H.md) | Compare patch, reproduce blocker, integrate and gate |
| NAV-2-F | NAV | L | NAV-2 | done | ancestral | [brief](briefs/NAV-2-F.md) | Recheck acceptance on integrated revision |
| NAV-2-G | NAV | L | NAV-2-F | done | ancestral | [brief](briefs/NAV-2-G.md) | Recheck acceptance on integrated revision |
| NAV-2-H | NAV | L | NAV-2-G | blocked:two sessions in a row changed nothing — look at v3-NAV-2-H | inspect branch delta | [brief](briefs/NAV-2-H.md) | Compare patch, reproduce blocker, integrate and gate |
| NAV-3-F | NAV | L | NAV-3 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| P1-1 | STATS | H | O-1 | done | ancestral | [brief](briefs/P1-1.md) | Recheck acceptance on integrated revision |
| P1-1-F | STATS | H | P1-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| P1-2 | STATS | L | P1-1 | done | ancestral | [brief](briefs/P1-2.md) | Recheck acceptance on integrated revision |
| P1-2-F | STATS | L | P1-2 | blocked:ship failed twice — built on v3-P1-2-F | inspect branch delta | [brief](briefs/P1-2-F.md) | Compare patch, reproduce blocker, integrate and gate |
| TEST-1 | – | L | – | done | ancestral | [brief](briefs/TEST-1.md) | Recheck acceptance on integrated revision |
| TEST-2 | – | L | TEST-1 | done | ancestral | [brief](briefs/TEST-2.md) | Recheck acceptance on integrated revision |
| CONF-4 | CONF | H | CONF-1 | claimed:codex | inspect branch delta | [brief](briefs/CONF-4.md) | Compare patch, reproduce blocker, integrate and gate |
| CONF-5 | CONF | H | CONF-4 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| MONEY-2 | MONEY | L | MONEY-1, NAV-3 | blocked:ship failed twice — built on v3-MONEY-2 | inspect branch delta | [brief](briefs/MONEY-2.md) | Compare patch, reproduce blocker, integrate and gate |
| MONEY-3 | MONEY | L | MONEY-2 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| NOTIF-3 | NOTIF | L | NOTIF-2 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| P1-5 | – | L | NAV-3 | blocked:ship failed twice — built on v3-P1-5 | inspect branch delta | [brief](briefs/P1-5.md) | Compare patch, reproduce blocker, integrate and gate |
| RES-1 | RES | H | NAV-3 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| RES-2 | RES | L | RES-1, PRICE-2 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| RES-3 | RES | H | RES-2, STORE-2 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| CONF-6 | CONF | H | STORE-3, STORE-4 | todo | no matching ref | [brief](briefs/CONF-6.md) | Verify dependencies, implement and test against spec |
| TRACK-4 | TRACK | H | TRACK-2 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| SWAP-1 | CARRIER | H | P0-8 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| SWAP-2 | CARRIER | H | SWAP-1, NOTIF-1, STORE-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| ZR-3 | CARRIER | H | C-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| ZR-4 | CARRIER | H | C-1, MONEY-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| STATS-1 | STATS | L | P1-1 | done | ancestral | [brief](briefs/STATS-1.md) | Recheck acceptance on integrated revision |
| STATS-4 | STATS | L | STATS-3 | blocked:two sessions in a row changed nothing — look at v3-STATS-4 | inspect branch delta | [brief](briefs/STATS-4.md) | Compare patch, reproduce blocker, integrate and gate |
| STATS-5 | STATS | H | STATS-4, CONF-4 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| CARRIER-1 | CARRIER | H | P1-7 | todo | no matching ref | see plan | PARTIALLY COMPLETE · see operational evidence |
| DZSHIP-1 | CARRIER | H | CARRIER-1 | todo | no matching ref | see plan | PARTIALLY COMPLETE · see operational evidence |
| CARRIER-2 | CARRIER | H | CARRIER-1, C-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| CARRIER-3 | CARRIER | L | CARRIER-2, STATS-2 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| AI-1 | AI | H | A-1, P1-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| AI-2 | AI | H | AI-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| AI-3 | AI | L | AI-1 | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| P1-6 | – | L | – | blocked:ship failed twice — built on v3-P1-6 | inspect branch delta | [brief](briefs/P1-6.md) | Compare patch, reproduce blocker, integrate and gate |
| LATER-1…5 | IDEAS | – | owner picks | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| P3 | – | – | – | todo | no matching ref | see plan | Verify dependencies, implement and test against spec |
| P1-7-F | CARRIER | H | P1-7 | done | ancestral | [brief](briefs/P1-7-F.md) | Recheck acceptance on integrated revision |
| P1-7-G | CARRIER | L | P1-7-F | done | ancestral | [brief](briefs/P1-7-G.md) | Recheck acceptance on integrated revision |
| CARRIER-0-F | CARRIER | L | CARRIER-0 | done | ancestral | [brief](briefs/CARRIER-0-F.md) | Recheck acceptance on integrated revision |
| MONEY-1 | MONEY | H | O-1 | done | ancestral | [brief](briefs/MONEY-1.md) | Recheck acceptance on integrated revision |

## Entry points to exercise

Each path is relative to src/app. Bracketed route segments are dynamic. Execution, authorization and rendering evidence must be collected separately.

- (app)/page.tsx
- (app)/app/catalog/page.tsx
- (app)/app/catalog/pricing/page.tsx
- (app)/app/catalog/products/page.tsx
- (app)/app/catalog/products/new/page.tsx
- (app)/app/catalog/products/[id]/page.tsx
- (app)/app/catalog/products/[id]/expenses/page.tsx
- (app)/app/catalog/products/[id]/orders/page.tsx
- (app)/app/catalog/products/[id]/pricing/page.tsx
- (app)/app/catalog/products/[id]/selling/page.tsx
- (app)/app/catalog/products/[id]/statistics/page.tsx
- (app)/app/catalog/products/[id]/stock/page.tsx
- (app)/app/catalog/stock/page.tsx
- (app)/app/dashboard/page.tsx
- (app)/app/money/page.tsx
- (app)/app/money/accounts/page.tsx
- (app)/app/money/ad-spend/page.tsx
- (app)/app/money/courier-cash/page.tsx
- (app)/app/money/expenses/page.tsx
- (app)/app/money/overview/page.tsx
- (app)/app/money/suppliers/page.tsx
- (app)/app/money/suppliers/new/page.tsx
- (app)/app/money/suppliers/[id]/page.tsx
- (app)/app/my-day/page.tsx
- (app)/app/orders/page.tsx
- (app)/app/sell/page.tsx
- (app)/app/sell/confirmation/page.tsx
- (app)/app/sell/customers/page.tsx
- (app)/app/sell/customers/[id]/page.tsx
- (app)/app/sell/orders/(list)/page.tsx
- (app)/app/sell/orders/new/page.tsx
- (app)/app/sell/orders/[id]/page.tsx
- (app)/app/sell/shipping/page.tsx
- (app)/app/settings/page.tsx
- (app)/app/settings/audit/page.tsx
- (app)/app/settings/seasons/page.tsx
- (app)/app/settings/users/page.tsx
- (app)/app/statistics/page.tsx
- (app)/app/store/page.tsx
- (app)/app/store/pages/page.tsx
- (app)/app/store/pages/[id]/page.tsx
- (app)/app/store/pages/[id]/preview/page.tsx
- (app)/app/store/reviews/page.tsx
- (app)/app/store/settings/page.tsx
- (app)/app/team/page.tsx
- (app)/app/team/meetings/page.tsx
- (app)/app/team/meetings/[id]/page.tsx
- (app)/app/team/performance/page.tsx
- (app)/app/team/rules/page.tsx
- (app)/app/team/tasks/page.tsx
- (app)/app/[...rest]/page.tsx
- (app)/auth/callback/route.ts
- (app)/design-preview/page.tsx
- (app)/login/page.tsx
- (app)/no-access/page.tsx
- (app)/reset-password/page.tsx
- (store)/s/[store]/[slug]/page.tsx
- api/cron/dispatch-monitor/route.ts
- api/cron/zr-sync/route.ts
- api/webhooks/lightfunnel/route.ts
- api/webhooks/shopify/route.ts
- api/webhooks/zrexpress/route.ts

## Recorded review backlog

Counts group review entries by task. Resolve each original finding against its file, then add behavioral or screenshot evidence before closing it. See [the original backlog](BACKLOG.md).

- CHART-1 · 13 entries
- STORE-3 · 11 entries
- VAR-1 · 9 entries
- CONF-1 · 4 entries
- MONEY-1 · 4 entries
- CONF-2 · 3 entries
- STATS-1 · 3 entries
- STORE-3-F · 3 entries
- CONF-3 · 2 entries

## Requirements and operational references

Use the relevant epic spec, task brief and current decision row together. Open owner inputs in MASTER_PLAN.md include deployment/backup, tokens, domain assets, scheduler plan, and AI OAuth/dependency approval. Production status remains BLOCKED. Use QUESTIONS.md and LAUNCH_CHECKLIST.md for owner decisions and the deployment rehearsal.

- [AI](specs/AI.md)
- [CARRIER_COMPLETION_EVIDENCE](specs/CARRIER_COMPLETION_EVIDENCE.md)
- [CARRIER_RLS_PROFILE](specs/CARRIER_RLS_PROFILE.md)
- [CARRIER_STORE_OWNERSHIP](specs/CARRIER_STORE_OWNERSHIP.md)
- [CARRIER](specs/CARRIER.md)
- [CONF](specs/CONF.md)
- [COURIER_KEY_RECOVERY](specs/COURIER_KEY_RECOVERY.md)
- [DISPATCH_MONITORING](specs/DISPATCH_MONITORING.md)
- [DZSHIP_TRANSPORT_AUDIT](specs/DZSHIP_TRANSPORT_AUDIT.md)
- [GROW](specs/GROW.md)
- [IDEAS](specs/IDEAS.md)
- [MONEY](specs/MONEY.md)
- [NAV](specs/NAV.md)
- [NOTIF](specs/NOTIF.md)
- [PRICE](specs/PRICE.md)
- [README](specs/README.md)
- [RES](specs/RES.md)
- [SHARED_DISPATCH_OPERATIONS](specs/SHARED_DISPATCH_OPERATIONS.md)
- [STATS](specs/STATS.md)
- [STORE](specs/STORE.md)
- [TRACK](specs/TRACK.md)



## Verified repairs after inventory

The STORE-3 comma-decimal report reproduces in the shared NumberField integer parser. The added regression failed with received 250000 for pasted 2500,00. The repaired parser returns 2500, keeps existing comma thousands grouping and accepts the app's nonbreaking-space grouping before a comma decimal. The number-field and format suites passed 18/18 after the change. This is parser-level evidence for the reported paste case. No pricing formula changed.

P1-6 webhook routing. Compared origin/v3-P1-6 with the integrated proxy and confirmed the latter still ran browser session refresh for the three provider callbacks. Applied the isolated matcher from commit 7d65177 and its branch regression test. The exact /api/webhooks path and descendants now bypass session refresh. Provider handlers retain their own request verification. With local Supabase enabled the store matcher, webhook and ZR webhook suites passed 29/29, including live replay after an admin edit. The font, statistics and message-scope portions of P1-6 remain separate outstanding work.

## Dependency and deployment checks

Runtime Node 22.21.1, npm 10.9.4. Registry ping returned HTTP 200. npm audit exited 1 on its quick endpoint without reporting findings. A separate successful POST to the official registry bulk advisory endpoint checked public registry package names and versions in package-lock.json. Results below are registry matches. Scope uses the lockfile dev flag and does not establish runtime exposure. Triage runtime critical/high findings first, then developer/build tooling. Verify updates against compatibility, migration, carrier and full regression gates. No packages changed.

| Package | Locked versions | Dependency scope | Advisory severities | Advisory IDs |
|---|---|---|---|---|
| @hono/node-server | 1.19.15 | development tree | moderate | GHSA-jpvv-r467-5p4w, GHSA-rmxm-3fg6-px4f |
| @modelcontextprotocol/sdk | 1.29.0 | development tree | high, moderate | GHSA-22jm-h49p-29qw, GHSA-46jr-4wx8-v453, GHSA-6prh-2h8m-c8cw, GHSA-6qxp-vccf-f47h, GHSA-f897-62hf-6gxq, GHSA-rvq5-wwqv-78pq |
| @vitest/mocker | 4.1.10 | development tree | moderate | GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8 |
| body-parser | 2.3.0 | development tree | high | GHSA-27r3-jxmh-p828 |
| brace-expansion | 5.0.8 | development tree | high, moderate | GHSA-6j4f-fj2g-mc7p, GHSA-q2hr-2g5m-vwhr, GHSA-qhr7-859c-m2p7, GHSA-rgw5-rvv9-x895 |
| cross-spawn | 7.0.6 | development tree | critical, high | GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f |
| fast-uri | 3.1.4 | development tree | high, low, moderate | GHSA-333x-w4r6-6crp, GHSA-5jgf-p345-68v8, GHSA-7p8r-x3mc-p8w7, GHSA-f65p-4m7j-42xc, GHSA-fph4-wmhf-6fwf, GHSA-hrr3-gc8f-f4qj, GHSA-jqff-g426-hqxp, GHSA-qw65-cvwx-89v3, GHSA-w74x-v6f9-j3xg, GHSA-wjr9-j795-jxcr, GHSA-xhq7-xmqj-769h |
| hono | 4.12.32 | development tree | low, moderate | GHSA-3gg2-335m-rxc6, GHSA-46wx-v44x-9hh2, GHSA-4h7h-rv7c-7m2v, GHSA-4m76-xfj5-7975, GHSA-54fx-42gc-7vw4, GHSA-5r4p-p66f-jhc7, GHSA-79qm-7rj5-m7r9, GHSA-8j4g-w8fx-2239, GHSA-crvj-82cr-hjcx, GHSA-f23p-vx2j-j53r, GHSA-g6gw-c38x-mqfc, GHSA-gqvv-2mrq-wpjv, GHSA-h7mg-cq63-vhpq, GHSA-hxh3-vqpv-xpqv |
| ip-address | 10.3.1 | development tree | moderate | GHSA-2vr4-cq9g-pvrc, GHSA-h3mg-xc3c-68pw, GHSA-j6r3-76f7-8jcv, GHSA-rpw4-54j3-4h4q, GHSA-rxp7-6hxx-x8q5 |
| js-yaml | 4.3.0 | development tree | high | GHSA-2883-xcg3-v3hh, GHSA-5p4m-2wfm-xmqj |
| minimatch | 10.2.5 | development tree | moderate | GHSA-c859-jr93-m5j4, GHSA-g3hv-75wg-m249 |
| nanoid | 3.3.16 | runtime tree | high | GHSA-2v37-7h3g-55p8 |
| next | 16.2.11 | runtime tree | critical, high, low, moderate | GHSA-2464-fhr4-w9xw, GHSA-2xp9-vwfh-vxw4, GHSA-39w2-rjm5-chcv, GHSA-4jqv-mc3x-m676, GHSA-673q-mjm6-r5xr, GHSA-7qx7-33qx-rqx2, GHSA-cjq9-62q9-8jv4, GHSA-f3mh-rxg3-f5g2, GHSA-f87g-xv8r-7p7x, GHSA-mcj8-r9mp-w47p, GHSA-p293-qw3h-jr36, GHSA-p3m5-59mp-jv5r, GHSA-pc58-hwjq-p385, GHSA-rhh4-g77r-r9qj, GHSA-vc7v-qv4w-wrv8, GHSA-vcvr-r3jv-pc5j |
| postcss | 8.4.31, 8.5.23 | runtime tree | high, moderate | GHSA-6g55-p6wh-862q, GHSA-fxqj-rqcc-2cmp, GHSA-qx2v-qp2m-jg93, GHSA-r28c-9q8g-f849 |
| postcss-selector-parser | 7.1.4 | development tree | moderate | GHSA-rj75-hqrm-r3gf |
| proxy-addr | 2.0.7 | development tree | critical | GHSA-jqcg-44mw-7w3h |
| qs | 6.15.3 | development tree | moderate | GHSA-4mjr-xmp4-gh2g, GHSA-6pq8-jhm2-2vcw, GHSA-x5fp-wj9c-mxmx |
| semver | 6.3.1, 7.8.5 | runtime tree | moderate | GHSA-rfgr-cjwv-66j6 |
| sharp | 0.34.5 | runtime tree | high | GHSA-f88m-g3jw-g9cj, GHSA-rgj7-g3m4-5g8c, GHSA-wq5f-xc86-pv6w |
| source-map-js | 1.2.1 | runtime tree | high | GHSA-68fv-2mgg-jv7q |
| systeminformation | 5.33.1 | development tree | high, low, moderate | GHSA-3f7j-7jwc-fxfj, GHSA-4vjg-vx72-qq4g, GHSA-7648-jmwf-vw7j |
| undici | 7.29.0 | development tree | high, low, moderate | GHSA-2gqq-gqf2-x968, GHSA-2jfj-6hjv-fm6j, GHSA-2m5v-pch6-74hx, GHSA-3wwx-pv8p-q78v, GHSA-3xpg-4rpp-hhhm, GHSA-4qv8-2p9j-2685, GHSA-4w7w-5xrc-9h26, GHSA-55wc-3pg8-jfw6, GHSA-8436-99hf-9mmv, GHSA-9fm3-97px-rjf6, GHSA-f72v-6w45-q472, GHSA-pmjh-fq2x-6v4x, GHSA-qrxm-fqhp-jwvm, GHSA-r53p-7pc4-xj5r, GHSA-rfgv-xxqx-mfg5, GHSA-rx4f-c7p8-82vq, GHSA-w293-vg96-wgc3, GHSA-xjj6-f33q-929c |
| vite | 8.1.5 | development tree | critical, high, low, moderate | GHSA-587h-7wmj-h5pm, GHSA-698v-4r3x-3vcv, GHSA-9jrq-w75r-8gcw, GHSA-p4f5-76q4-ffq7, GHSA-r825-w8mm-5pxw, GHSA-rq7h-c2jc-7f22 |
| vitest | 4.1.10 | development tree | moderate | GHSA-82fw-gwwq-j7x9 |
| zod | 3.25.76, 4.4.3 | runtime tree | high | GHSA-mrhx-c7xc-m3w5 |

The gate translation check counted 2,005 keys in each locale. Diff color lines 0, protected paths 0, deleted tests 0. The secret scan passed. No standalone lint command is registered in package.json.

No GitHub Actions, GitLab, Jenkins or Azure pipeline definition was tracked. vercel.json schedules only the daily ZR sync. The launch checklist still refers to 83 tests and migration 00024. Deployment must use the current migration ledger and current gate evidence. Backup/PITR availability, recoverable restore point, restore rehearsal, production auth redirect URLs, scheduler cadence, deployed secrets, external alert receipts and rollback compatibility require owner/hosting evidence. Local verification cannot establish them.
