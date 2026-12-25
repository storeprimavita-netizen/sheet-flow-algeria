# Fresh local replay through 00117

**COMPLETE for local fresh installation and type comparison.** The independent Supabase CLI 3.5.0 project audit117-e01bca8298 started with empty storage and a copy of this worktree's supabase/migrations. Project config used distinct ports and no linked-project state. The first startup could not bind port 56322 on Windows. The retry used ports 17321 (gateway) and 17322 (Postgres) with dedicated containers for Kong, Postgres, Auth and PostgREST. The existing mnw-erp stack continued running.

| Check | Actual evidence |
|---|---|
| Migration history | Official CLI start applied all 115 migration files through 00117_meta_worker_partition.sql. A sorted comparison of filename versions against supabase_migrations.schema_migrations found 115 ledger rows and zero differences. |
| Type generation | Official CLI gen types typescript --local --workdir pointed to the disposable project. Fresh output and src/lib/supabase/database.types.ts each contained 151,915 characters and were identical after newline normalization. The application type file was read only. |
| Worker privilege | Actual has_function_privilege for claim_meta_events(integer,uuid) returned false for anon and authenticated and true for service_role. |
| Checkout and stock behavior | Ran scripts/check-store-checkout.sql and scripts/check-store-fulfillment.sql independently via psql -X -v ON_ERROR_STOP=1 on the disposable container. Each returned BEGIN, DO, ROLLBACK and exit 0. Afterwards the database had zero public.workspaces rows. |
| Cleanup | Official CLI stop --project-id audit117-e01bca8298 --no-backup reported the exact project filter and stopped that project. The four original mnw-erp containers remained up. |

The clean catalog provided the following counts. These checks establish object creation and RLS enablement; policy behavior requires the associated role-based tests.

| Public table | RLS | Indexes | Constraints |
|---|---|---:|---:|
| dispatch_alerts | enabled | 4 | 9 |
| order_lines | enabled | 4 | 11 |
| order_tracking | enabled | 3 | 10 |
| orders | enabled | 18 | 25 |
| shipments | enabled | 5 | 9 |
| store_checkout_receipts | enabled | 4 | 11 |

Production migration deployment, restore rehearsal, deployed credentials and external delivery remain outside this local replay.
