# Independent local replay through 00134

PASS locally. A separate official Supabase CLI3.5 project `audit-5f1da290bc0d` started with a new project ID, empty disposable storage and distinct local ports. It copied only repository configuration and migration files, with an empty seed. No linked project, production database or customer data was used. The development stack remained running.

| Check | Verified evidence |
|---|---|
| Complete migration chain | 132 files through 00134_domain_status_label_keys.sql applied. Sorted filename versions matched the fresh migration ledger exactly. |
| Authoritative types | Official fresh schema generation matched src/lib/supabase/database.types.ts after newline normalization. No generated types were patched. |
| Transaction behavior | check-store-checkout.sql and check-store-fulfillment.sql each passed with rollback. |
| Fresh database integration | Eight actual database suites passed 42 tests in 10.76s, zero skips: callback/reminders, task comments, team notifications, Meta administration, retry/history, domains, analytics configuration and operational status labels. The process used the fresh API/key/container configuration. |
| Catalog and cleanup | No remaining fixture workspaces. All public tables had RLS enabled. All public security-definer functions had an explicit pg_temp search path entry. Official CLI stopped and removed only the unique disposable project. |

The reproducible local command is `scripts/check-fresh-migrations.ps1`. It refuses occupied test ports, compares migration versions and types, runs rollback fixtures and the eight integration suites, and records sanitized evidence under the unique ignored cache directory. Service credentials stay in the verification process and are excluded from printed evidence. An earlier port-array arithmetic error was repaired before any database startup. Two preceding successful replays through 00131/00134 established the ledger/type/SQL catalog checks before the integration phase was added.

This evidence verifies the copied migration revision. Later schema or function changes require their own verification. It does not establish production backup availability, remote ledger compatibility, deployment permissions, external delivery or a production restore rehearsal.
