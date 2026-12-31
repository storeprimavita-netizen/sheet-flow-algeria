# Database — v2 schema reference

Migrations: `supabase/migrations/00001_core.sql` … `00007_seed.sql`.
Everything is workspace-scoped and RLS-enabled. Legacy v1 schema:
`supabase/migrations_legacy/` (do not apply).

## Applying the rebaseline (Phase 0)

Dev data is disposable (user-confirmed). On the linked project:

```sql
-- Dashboard SQL editor — nuke the v1 public schema objects
drop schema public cascade; create schema public;
grant usage on schema public to anon, authenticated, service_role;
grant all on schema public to postgres, service_role;
```

Then `npx supabase db push` (files apply in order), sign up the admin at
`/login`, and run `select public.bootstrap_workspace('sh.wailbmg@gmail.com', 'MNW');`
— it creates the workspace, promotes the user, and seeds wilaya fees + settings.
Finally regenerate types:
`npx supabase gen types typescript --linked > src/lib/supabase/database.types.ts`.

## Helper functions

| Function | Purpose |
|---|---|
| `current_workspace_id()` | Active user's workspace (null if inactive) — used in every policy |
| `current_app_role()` / `is_admin()` | Role checks (security definer, no RLS recursion) |
| `normalize_dz_phone(text)` | 05/06/07, +213, 00213, spaces → `0XXXXXXXXX` |
| `current_fx_rate(ws, currency)` | Latest manual rate (DZD=1) |
| `bootstrap_workspace(email, name)` | One-shot first workspace + admin + seed |
| `seed_workspace(ws)` | Idempotent per-workspace defaults (58 fee rows + settings) |
| `kpi_order_set(from, to, product, filters)` | 00061 (STATS-3): the one order set. `filters` jsonb keys `category` (option uuid), `wilaya`, `source`, `agent` (confirmation agent), `delivery_type`; compared as text, never cast; null / `{}` = none; non-object, unknown key or non-string value = zero rows. `kpi_by_wilaya`, `kpi_by_commune`, `kpi_drill_orders` take the same `p_filters`; `kpi_set_rates(from,to,product,filters)` = `kpi_rates` of that set (admin only, no id round trip) |
| `audit_row()` | Generic audit trigger fn → `audit_log`; old/new pass through `audit_redact()` (00033) |
| `audit_redact(jsonb)` (+ `audit_redact(jsonb,int)`, `audit_is_secret_key(text)`) | **00071 (SEC-1-G): SQL and TS give identical output on every `PARITY_CASES` entry and the function is idempotent (`f(f(x)) = f(x)`, also at the 64-level cap and `TS(SQL(x)) = SQL(x)`): a string that is exactly `[redacted:<8 hex>]` is returned unchanged at any depth, and a secret key whose value is `''` or already masked is kept at the cap instead of being hashed again. The name separator is any character outside `[a-zA-Z0-9]` (was `- . space :`; one char per code point in both twins); plurals `secretkeys`/`privatekeys` are masked. Corner: `/sort_key`, `@cache_key`, `$color_token` were masked under 00037 and are visible now (allow-listed after normalising). The audit page shows a pill for any value matching the mask token, including values masked at the cap under non-secret keys.** Stable, not callable by anon/authenticated. Fail closed (D49, 00035; acronyms + depth cap 00036): a JSON key, or the `key` of a `{key, value}` row, is masked when its last segment is `key(s)`, `token(s)`, `secret(s)`, `password`/`passwd`/`pwd`/`passphrase`, `credential(s)`, `authorization`, `signature`, or one of the run-together forms `apikey`, `secretkey`, `accesstoken`, `authtoken`, `privatekey`, `clientsecret`, `webhooksecret`, `bottoken` (00037), under EITHER normalisation: (a) trim spaces, split acronyms (`XAPIKey` → `XAPI_Key`) and camelCase, any char outside `[a-zA-Z0-9]` → `_`, lowercase, trim `_`; (b) case-only (catches `sEcReT`). Allow-list: `key`/`keys`, `idempotency_key`, `sort_key`, `cache_key`, `(color\|design\|theme)_token(s)`. Masks the whole value (any JSON type) → `[redacted:<sha256 first 8 hex>]`; also string values starting `whsec_`/`sk_`/`shpss_`/`shpat_`/`Bearer `. Subtrees deeper than 64 levels are masked whole, except JSON null (00038), the empty string `""` (00072) and an already-masked `[redacted:<8 hex>]` string, which are kept at any depth. Fingerprints of non-strings hash jsonb text; the TS twin (`src/lib/audit-redact.ts`) reproduces it exactly for strings, integers up to 2^53, null, booleans, `{}`/`[]` and nested objects/arrays including non-ASCII keys (keys ordered by UTF-8 byte length like jsonb); floats and integers beyond 2^53 are NOT guaranteed to match (shared case table `audit-redact.cases.ts`, live parity test). 00036 backfill rewrites only changed `audit_log` rows |
| `transition_order_status(order_id, confirmation_status?, delivery_status?, comment?)` | Security-definer status transition (00009) — a plain agent `UPDATE` moving `confirmation_status` to `'confirmed'` fails RLS because the post-update row no longer satisfies the agent's own SELECT policy; re-checks authorization manually and bypasses that. Used by every agent-facing status change instead of `.update()`. CONF-2 adds a five-argument overload with no defaults. Status-only board moves pass a null note and a true preserve flag to retain the current note under the order lock. The four-argument signature still supports note edits and keeps its original return semantics. |

## Tables (all have `workspace_id` unless noted)

| Table | File | Notes | RLS |
|---|---|---|---|
| `workspaces` | 00001 | SaaS root (no workspace_id) | members read, admin update |
| `profiles` | 00001 | user↔workspace↔role + duty + is_active; replaces v1 `user_roles`+`team_roles`. New signups: inactive, no workspace. Guard trigger: only admins change role/workspace/activation | team read; self/admin update |
| `audit_log` | 00001 | generic who/what/old→new; written by `audit_row()` triggers on settings-ish tables + expenses + product_costs. Audit page date filters use a fixed Algeria zone (+01:00, no DST); there is no workspace timezone setting. | admin read |
| `wilayas` | 00002 | static 58-row national reference (no workspace_id) | all read |
| `wilaya_fees` | 00002 | home/stopdesk fee + manual `stop_shipping` per wilaya; 00052 adds `priced` (false = no price, shipping off) and `stopdesk_available` (false = home-only); 00055 adds CHECKs: `not priced or home_fee > 0` and `not (priced and stopdesk_available) or stopdesk_fee > 0` (0 is never a price, D62) | all read, admin write |
| `wilaya_communes` | 00052 | commune names per wilaya, replaced by `apply_delivery_prices(jsonb)` (admin RPC, security invoker); fees read via `delivery_fee_for(ws, wilaya, type)` (null = unavailable) | all read, admin write |
| `settings` | 00002 | key/value jsonb — keys listed below | admin only |
| `fixed_fees` | 00002 | monthly fixed costs (label, amount, currency, fx, generated `amount_dzd`) | admin only |
| `exchange_rates` | 00002 | manual date-stamped USD/EUR→DZD; latest wins | admin only |
| `integration_configs` | 00002 | per provider: config jsonb, secret, `last_event_at` health | admin only |
| `webhook_events` | 00002 | raw payloads for debug/replay; written by service role | admin read |
| `products` | 00003, 00014 | NON-financial only: name, `category_option_id`/`fabric_option_id` (FK → `options`, was free text before 00014), status, sale_price, variants jsonb, images, stock, notes | all read, admin write |
| `product_costs` | 00003 | 1:1 sourcing cost + currency + fx (the split enforces agent financial blindness) | admin only |
| `product_pricing` | 00039 | per-product pricing overrides (jsonb, fractions), ad costs `ad_*_usd`, `final_price`; PK product_id; composite FK (product_id, workspace_id) -> products so a row cannot point at another workspace's product; audited (row_id null: no `id`); absent row = all defaults | admin only |
| `product_options`, `product_option_values`, `product_variants`, `product_variant_values` | 00042-00048 | STORE-1 (D54, D55): options (Size, Color), their values, the sizes (variants) and the join (one value per option). Every child carries `product_id`; composite FKs `(id, product_id)` keep a tree inside one product and one workspace; `product_id` immutable (trigger); a deferred trigger refuses two variants with the same value set. Variant `stock` starts at 0 and changes only through a movement (guard like `products_stock_guard`), may go below 0 (D54.3). Variants are deactivated (`is_active`), never deleted once an order or movement references them (NO ACTION FK). Options and values are audited. `orders` and `stock_movements` gain `variant_id` (FK `(variant_id, product_id)`); `orders.variant` is a label snapshot written by a trigger from `variant_id`; `stock_movements.count_id` links the two lines of a count. `products.variants` (jsonb) is kept, no longer edited. Data migration 00043 is idempotent. Views: `product_variant_stock_v` (not assigned = total - every variant, `count_needed`). Function `stock_count_variants(product, counts)` (security definer, admin only, absolute counts, two linked `stock_count` lines per changed size). Function `save_variant_config(product, config)` (00048, security invoker, RLS is the wall; advisory lock per product; one transaction for options, values and sizes; refuses `stale` when the option ids differ from the stored ones once a size has values, and ids of another product; labels parked so two can be swapped; an existing size only gets `sku` and `is_active`; revoked from public, anon and service_role). Deferred constraint triggers (00048): every size that has values has exactly one per option of its product. 00065 hardens both: the trigger takes the product advisory lock first; the save deletes dropped values and options before the upserts (a label can be removed and re-added in one save); a NEW size must carry exactly one value per payload option (`incomplete size`). 00066: zero options refused, `values` must be an object, stale (option set fixed) once ANY size exists. 00067: a deferred trigger refuses a value-less size written by a signed-in user (direct insert or deleting all value rows; service_role exempt), and a value must belong to its key's option (`incomplete size`). 00070 (STORE-1-G): `authenticated` loses TRUNCATE/TRIGGER/REFERENCES on these four tables (SELECT/INSERT/UPDATE/DELETE stay, RLS gates them); a BEFORE UPDATE trigger refuses any change to an existing `product_variant_values` row (all columns are identity), incl. the `INSERT .. ON CONFLICT DO UPDATE` path; a `-- guard:begin` block aborts the migration if any size has no value rows. Accepted: a direct product delete can hit 40P01 against a concurrent `save_variant_config` (the delete takes row locks then the advisory lock, the save the reverse); no screen deletes products. No anon grant or execute | agents read, admin write; no cost fields |
| `size_sets` + `product_options.kind` + swatches | 00068 | VAR-1 (D76, replaces D55's fixed option set): `product_options.kind` ('text'/'color', at most one color option per product); `product_option_values.swatch_color` (`#rrggbb`) / `swatch_image` (https URL, no whitespace, quotes, parens, `<>` or backslash), at most one of them, only on a color option (trigger; cleared when kind goes back to text). `save_variant_config` (still security invoker): payload gains `options[].kind`, `values[].swatch_*`, `backfill {newOptionId: valueId}`. An existing option missing from the payload while the product has sizes = `stale` (no sizes: free); a new option on a product whose sizes have values needs a backfill value of that option, else `incomplete size`; backfill is an object keyed by NEW payload option ids only, each value a payload value of that option; only sizes that had value rows (snapshot before the upsert) are backfilled, `variants.id`, stock, `is_active`, orders untouched. `size_sets (name, items text[] 1-40 trimmed non-blank <=60 chars)`: unique (workspace_id, lower(name)), `workspace_immutable`, `set_updated_at`, `audit_row` triggers, truncate/trigger/references revoked, no anon | admin only |
| `stores`, `store_pages` | 00049 | STORE-2: public storefront. `stores` (slug unique globally, reserved words refused, `status` draft/live, `settings` jsonb with contact info only, never secrets, `theme`); `store_pages` (`kind` product/content, product link, `blocks` jsonb text-only, `seo`, `status` draft/published; a published product page needs a product). Composite FKs keep store, product and workspace together; `workspace_id` immutable; audited. Public pages are read only through the server-only DAL (service role) which returns published-only cost-free DTOs. No anon grant, no authenticated TRUNCATE/TRIGGER/REFERENCES | `stores`: all roles read, admin writes; `store_pages`: admin only |
| `product_offers`, `product_forms` (+ price columns) | 00077 | STORE-3: `products.pricing_mode` (uniform / per_value / per_variant) and `compare_at_price` (no CHECK against `sale_price`: hidden in code when <= price); `product_option_values.price_delta` and `product_variants.price_override` / `compare_at_override` are integer DZD (column-scoped audit on variants). `product_offers`: `kind` quantity (qty 2..50, `total_price` > 0, one default per product) or bump (one per product, `bump_product_id` composite FK `ON DELETE SET NULL`, trigger refuses self, inactive, unpriced or sized bump products), `label` <= 60, optional active window. NO free-delivery column (D60). `product_forms`: one row per product, `fields` jsonb array (< 16 kB, validated again by zod at read), `delivery_methods` non-empty subset of home/stopdesk. `workspace_id` and `product_id` immutable; audited; no anon grant, no authenticated TRUNCATE/TRIGGER/REFERENCES | all roles read, admin writes |
| `reviews` | 00064 | STORE-7: customer reviews an admin records (no public submission). `rating` 1..5, `name` <=80, `body` <=1000, `approved` default false, optional `order_id` (composite FK, set null) used only to compute the verified mark in the DAL. Composite FKs to products (cascade) and orders; `workspace_id` immutable; audited. Public reads go through the server-only DAL (service role): approved only, DTO without ids. No anon grant | admin only |
| `product_scenarios` | 00003 | BENZ inputs jsonb per slug (unused since PRICE-4, not dropped: destructive, owner decides) | admin only |
| `expenses` | 00003, 00014, 00017, 00084 | multi-currency + generated `amount_dzd`; optional product, supplier, subcategory and workspace-scoped account links | admin only |
| `ad_spend_daily` | 00003, 00017, 00084 | unique (product, day, kind test/scaling); optional workspace-scoped account link | admin only |
| `accounts` | 00017, 00081 | three system kinds per workspace. ZR and DZD use DZD, USDT uses USDT. Legacy rows keep their IDs and opening amounts. RLS hides posted legacy rows from the session client. Admin updates are limited to name, threshold and active state. | admin only |
| `account_topups` | 00017, 00081 | retained original top-ups. New top-ups go through the ledger RPC. | admin read |
| `account_entries` | 00082–00085 | dated append-only movements with exact numeric amounts, optional category and source links, paired transfers and linked reversals. | admin read, guarded RPC writes |
| `account_entry_requests` | 00082–00083 | workspace-scoped request IDs, normalized inputs, and committed results. | admin read, guarded RPC writes |
| `account_legacy_mappings` | 00082, 00085 | audited source snapshots, exact target amounts, and the mapping history chain. | admin read, guarded RPC writes |
| `stock_movements` | 00003, 00018, 00028 | ADD-ONLY log (D35): policies select + insert (admin; insert only `purchase`/`correction` with no order); UPDATE/DELETE/TRUNCATE revoked and a trigger refuses them except FK cascades (order gone -> `order_id` null; product/workspace gone -> delete). Trigger maintains `products.stock` = pieces in the warehouse and refuses a movement whose workspace is not the product's (D30). Reasons: purchase/correction (manual), order_shipped/order_returned/order_swapped/order_stock_sync (order trigger), legacy order_confirmed/order_reverted/delivered/returned | admin only |
| `customers` | 00004 | keyed unique (workspace, normalized phone); trigger normalizes | all read, admin write (webhook uses service role) |
| `contacts` | 00004 | suppliers only (shooting_studio/atelier_couture/emballage/other), phones[] | admin only |
| `order_counters` | 00050 | ORD-1 (D57): one row per workspace, `next_seq`; RLS on, no policy, all grants revoked from anon/authenticated (service role has SELECT only; writes happen in the security-definer trigger). Row created by trigger on `workspaces` | nobody via API |
| `order_views` | 00056, 00057, 00088 | CONF-1: saved order views (filters+sort+stored columns); `owner_id` null = shared, else personal; `seed_key` marks seeded shared views (`new`, `no_answer`, `duplicates`, `kanban_by_status`), seeded by trigger on `workspaces`. The CONF-2 backfill adds only the new shared Confirmation board and skips name conflicts and full groups; owner/workspace immutable; 00057: trimmed name, seed_key only on shared rows, position >= 0, DB trigger caps 20 views per (scope, shared|owner); `seed_order_views` revoked from all client roles | read shared + own; write own; admin writes shared |
| `orders` | 00004, 00014, 00050 | see SPEC §3; `order_seq` (00050, D57) = per-workspace running number shown as `#0001`, assigned by BEFORE INSERT trigger `orders_assign_seq` (security definer, ignores supplied value, never reused; gapless for plain inserts, but `INSERT … ON CONFLICT DO NOTHING` burns a number — do not upsert orders), immutable with `workspace_id` (`orders_seq_immutable`, all roles), unique (workspace_id, order_seq); `order_number` is the EXTERNAL platform ref only; unique (workspace, source, external_id); optional `cancellation_reason_option_id` (FK → `options`, set when confirmation/delivery status goes cancelled/returned) | admin all; conf agent: `confirmation_status <> 'confirmed'`; delivery agent: confirmed only |
| `order_status_history` | 00004 | stage/from/to/comment/actor/ts; written by trigger | read with parent order |
| `cash_collections` | 00004 | COD cash → deposit reconciliation | admin only |
| `order_tags` | 00014 | join table (order_id, option_id) — multi-select tags, own `workspace_id` for RLS | all read/insert/delete (tagging isn't financial) |
| `rules_docs` | 00005 | markdown blocks + `category` text col (14e) | all read, admin write |
| `meetings` / `meeting_objectives` | 00005 | trigger: no 'held' without objectives | all read, admin write |
| `zr_territories` | 00012 | cached ZR Express wilaya/commune territory tree (id/code/name/level/parent_id), refreshed by an admin "Sync territories" action — used to resolve `orders.wilaya_code`/`commune` into ZR's own territory UUIDs when pushing a parcel | admin only |
| `zr_shipments` | 00012 | one row per order pushed to ZR Express: `parcel_id`, `tracking_number`, `state` (their workflow state name, free text), `state_slug`, `occurred_at` (state ts, stale guard), `situation`/`is_return`/`situation_at` (own ts); unique (workspace_id, parcel_id). 00027: `apply_zr_state(..., p_live)` (service_role only) stores state if newer and syncs `orders.delivery_status` from the STORED state via `settings.zr_state_map` in one txn under the row lock; `webhook_events` unique (provider, workspace_id, external_id) | all read, admin write |
| `shipments` | 00091 | additive carrier-neutral shipment record, scoped to workspace and order; one parcel per order and carrier; backfilled from ZR without replacing `zr_shipments` or its state triggers | admin only pending reviewed read contract |
| `shipment_events` | 00091 | scoped carrier event timeline with optional provider event dedupe key; composite FK prevents cross-workspace links | admin only pending reviewed read contract |

Migration 00092 extends the ZR mirror trigger to deletes. ZR remains authoritative: insert/update/delete of `zr_shipments` changes the shared row, while existing order status logic stays in `apply_zr_state`. Rollback of 00092 restores the insert/update trigger and function from 00091. Rolling back 00091 drops the new shared tables and their event data; it does not alter `zr_shipments` or `orders`. Back up any non-ZR shared rows before that rollback.

Migration 00093 adds `apply_shipment_tracking` for service-role-only writes. It locks the shared shipment, records provider events by optional event ID, and updates the shared state only for a newer timestamp (or a live equal-time correction). It does not update `orders`. Rollback drops only this function; event history remains in `shipment_events` until 00091 is rolled back.

Migration 00094 adds `shipment_dispatch_claims` and service-role-only claim/finish/uncertain RPCs for DZShip. The claim locks the order and reserves its UUID as the external reference before network I/O. `finish_dzship_dispatch` creates the shared shipment and completes the claim in one transaction. An uncertain claim blocks automatic retry and needs manual reconciliation. Rollback requires reconciliation of all pending or uncertain external calls first; dropping the claim table while any such call exists would remove duplicate protection. The migration does not change order statuses, pricing, or ZR shipment records.

Migration 00095 adds `shipments.courier_key` and requires it on DZShip completion. Existing ZR rows receive `zrexpress`; existing DZShip development rows receive `sandbox`. Rollback can drop the column only after any non-sandbox DZShip rows are exported or mapped, and must restore the four-argument finish RPC if 00094 is retained. The local migration was applied; no remote migration was run.
| `option_sets` | 00014 | user-editable taxonomies (key, label, allows_multi) — see `.claude/skills/cod-ui-polish/references/option-sets.md`. 5 seeded: `product_category`, `product_fabric`, `expense_subcategory`, `order_tag` (multi), `cancellation_reason` | all read, admin write |
| `options` | 00014, 00073, 00074 | one row per value in a set (label, color_token, `icon` (DEPRECATED, unused), `emoji` (00073, NAV-4: 1-16 chars, no control/bidi chars; only admins may set it, the insert policy refuses an emoji from agents), sort_order, archived_at) — referencing tables store the option **id**, never the label. 00074: anon has no grant (also `option_sets`) | all read+insert (inline "+ Create"), admin update/delete (rename/recolor/reorder/archive/merge) |
| `status_label_overrides` | 00073 | NAV-4: per workspace+kind+status_key display-label override (`label_en`, `label_ar`, 1..40 chars, no control/bidi chars, one at least). Display only: keys, colors, transitions stay in code. Not read by /login, store or tracking. Audited | all roles read (the app shows them to everyone), admin insert/update/delete; no anon grant, no authenticated TRUNCATE/TRIGGER/REFERENCES |
| `seasons` | 00061 | STATS-3: named seasons per workspace (name, `name_key` for the 6 seeded names, sort); unique (workspace, name) and (id, workspace); seeded by `seed_workspace` (Ramadan, Eid al-Fitr, Eid al-Adha, Summer, Back to school, Winter; no dates) | admin only |
| `season_periods` | 00061 | one date range per season and year (`year` = year of `date_from`, `date_from <= date_to`); unique (workspace_id, season_id, year); composite FK (season, workspace) -> `seasons` so a period cannot point at another workspace's season | admin only |

## anon grants (00075, NAV-4-S2)

`anon` has no grant on any relation in `public` (tables, views, sequences), and
`postgres` default privileges in `public` give it none, so new tables inherit
none. After creating a table, no anon grant is expected. Schema USAGE stays.
Check (owner, also after any remote `db push`):
`select count(*) from information_schema.role_table_grants where grantee='anon' and table_schema='public';` = 0,
and no anon entry in `pg_default_acl` for `postgres`/public (r, S). Do not toggle
`auto_expose_new_tables` (config.toml) or the cloud Data API equivalent: it may
re-add anon defaults; re-run the check if toggled, and after
`supabase stop && supabase start`. `supabase_admin` default ACLs are
platform-owned and untouched (owner-only).

## anon function execute (00076, NAV-4-S3)

`anon` and PUBLIC execute no function in `public` (any prokind), and
`postgres` default privileges give anon/PUBLIC none for new functions (global
`alter default privileges for role postgres revoke execute on functions from public`
plus the anon revoke in `public`). `authenticated` and `service_role` keep what
they had (RLS helpers, dashboard_stats, current_fx_rate, kpi_*/pnl_* ...).
Two cases for a NEW function:
- In `public`: the schema default still grants execute to `authenticated` and
  `service_role`. A SECURITY DEFINER RPC must therefore also revoke from
  `authenticated` (00046 pattern) or agents can call it.
- In a new schema (e.g. `private`): nobody gets execute, so RLS policy helpers
  there need an explicit grant to `authenticated` (else 42501 for every user).
The `storage` schema default still grants anon execute (not owned here).
`supabase_admin` default ACLs are platform-owned and untouched.
Owner post-push check (expect 0 rows for postgres-owned functions; others are
only reported by the migration as a NOTICE):
`select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and has_function_privilege('anon',p.oid,'execute');`

## Selling transactions (00087, STORE-3-F)

`save_product_pricing` saves the price mode, compare price, option deltas and variant overrides in one transaction. It clears every delta outside per-value mode and every override outside per-variant mode.

`save_product_offers` replaces the product's quantity-offer list and bump in one transaction. Existing quantity IDs identify rows of the same product and kind. New rows receive IDs that are returned in input order. Updating the bump preserves its ID.

Both functions run as the caller, require the workspace's admin role, and are executable only by authenticated sessions. They use the same advisory lock as `save_variant_config` and validate row ownership and bounded input before writes. An error rolls back the entire save.

The publish and published-relink actions check the effective storefront price when called. A later pricing change can make the page unpriced. The public data layer hides that page until a sellable price returns.

## Order triggers (00004)

1. `orders_guard_fields` — agents can't cross stages nor touch
   price/fee/product/qty; service role (webhooks) bypasses.
2. `orders_log_status` — initial statuses on INSERT + every transition on
   UPDATE → `order_status_history` (this is the timestamp source for agent
   stats and time-to-confirm).
3. `orders_flag_duplicate` — BEFORE INSERT: same normalized phone + product
   within `settings.duplicate_window` hours ⇒ `is_duplicate_suspect = true`,
   `duplicate_of` set.
4. `orders_stock_effects` (00028, D34/D31/D30) — AFTER INSERT OR UPDATE OF delivery_status, confirmation_status, quantity, product_id, swapped_to_order_id. `order_stock_target(status, qty, is_linked_original, is_replacement, confirmation_status)` is the ONLY stock rule (00030, D43: 0 first when the order is a swap replacement with `confirmation_status = 'cancelled'` and still `wait_for_deposit`; other orders keep their carrier-held stock; trigger also fires on `confirmation_status`): 0 when the order is linked to its replacement (`swapped_to_order_id` set); `-qty` from `bureau_deposited` on (bureau_deposited, in_transit, out_for_delivery, stop_desk_waiting, delayed, returning, exchange, delivered), and for a swap replacement already in `wait_for_deposit`; else 0 (wait_for_deposit, returned, cancelled, swap). `stock_reconcile_order()` (internal, not granted to API roles) sums the order's movements for the product (reasons order_confirmed/order_reverted/order_returned/order_stock_sync/order_swapped/order_shipped + legacy delivered/returned) and inserts one `target - current` movement. Reasons: order_shipped (leaves to carrier), order_returned (back), order_swapped (link), else order_stock_sync. Changing product releases the old one first; a link change also reconciles the replacement; `orders_stock_release` (BEFORE DELETE, D41) gives pieces back only for pre-pickup/cancelled/returned orders and swap replacements (on road/delivered keep them out; correct via the log); `orders_stock_after_delete` reconciles the replacement of a deleted original; a swap link to another workspace raises (D30); `products_stock_guard` refuses direct `products.stock` changes (only via a movement, D35). 00029 ran the reconcile once over existing orders (idempotent).
5. `swap_order(...)` (00028, 00030; security invoker, admin only; D43: sets the transaction-local flag `mnw.swap_status`, without which a BEFORE INSERT/UPDATE trigger `orders_swap_status_guard` on `orders` refuses `delivery_status = 'swap'` for every caller incl. admin and service role (`apply_zr_state` skips a map entry to swap); `swap` is also excluded from manual/bulk/carrier-map status lists) — locks original A; returns the existing B on double submit; A must have a product, status returning/returned only (00032, D48: delivered/exchange refused, the admin creates a normal order), customer in A's workspace; creates confirmed `wait_for_deposit` B, moves A to `swap` through `transition_order_status`, links `swapped_to_order_id` (trigger reconciles A and B).

## Views (00006, all `security_invoker` — caller's RLS applies)

- `product_stock_v` (00031) — `product_stock_stages` + `sellable` (in_stock - reserved, floor 0) and `low` (sellable <= `products.low_stock_threshold`); admin-only through the view it reads, select-only for `authenticated`, nothing for anon.
- KPI contract (00031, D46, all security invoker, execute revoked from anon): `kpi_order_set(from, to, product[])` is THE order set (range = Africa/Algiers day of `placed_at`; out = `orders.excluded_reason` set, an unconfirmed duplicate suspect; a swap original stays in the set as an ordinary order, D48). `kpi_rates(order_ids, from, to)` returns `{confirmation, delivery, return, delivered_of_confirmed: {num, den, value 0..1, matured}, counts}`; D47/D48: a swap original is an ordinary order of the set (selected by its own day, wilaya, product; counts in received, confirmed, decided, `of_received`) and adds 1 to returned in the delivery/return denominators and the return numerator (`counts.swapped`); never a sale or return fee, and a later carrier delivered/returned status on it is ignored. `delivered_of_confirmed` = confirmed-and-delivered own orders / confirmed (originals included), one set, <= 1 (kept in the contract, not read by the app, D67; the Real scenario reads `confirmation.value` and `delivery.value`); matured constants (den >= 10, unresolved of all ages <= 20% of den + unresolved; unresolved = waiting for confirmation, or confirmed and not delivered/returned/cancelled) live in `kpi_metric`/`kpi_rates`. `kpi_lines(order_ids|null, from, to, product[], filtered)` adds on_road (orders and units, ignores eligibility and dates, same rule as `product_stock_stages`) and, for admins only, money (latest USD rate per D45, waterfall that sums to net_profit, `pnl`); `kpi_summary(from, to, product)` selects its own set; `pnl_summary`, `pnl_by_product` (now also returns `kpi`), `dashboard_stats` (new key `kpi`), `wilaya_stats` and `product_stats` all consume the same set. `orders.excluded_reason` (duplicate|test|fake|other) is admin-only by the 00025 column allow-list.
- Statistics (00058, D64; 00060 also gates `kpi_group_extras` on `is_admin()`): `kpi_by_wilaya(from, to, product[])` and `kpi_by_commune(wilaya, from, to, product[])` group `kpi_order_set` by `wilaya_code` / `nullif(lower(trim(commune)),'')` (null = unknown; display spelling = mode) and return `rates` = `kpi_rates(group ids)` plus `extras` from `kpi_group_extras(ids)` (`shipped`, `home_count`, `stopdesk_count` over the delivery-rate denominator; `avg_days_to_deliver` + `avg_days_sample` for delivered non-swapped orders, from `coalesce(placed_at, created_at)` to the `delivered` history entry). security invoker, execute revoked from public/anon, and they return zero rows unless `public.is_admin()` (D64). No money keys. No index: grouping is on an expression.
- Chart series (00078, CHART-1, D77; no table): `kpi_daily(from,to,product[],filters)` (one row per Algiers day: `rates` = `kpi_rates` of that day's orders, `money` jsonb with `revenue, cogs, return_fees, ad_spend, expenses, fixed, costs, net_profit`, `immature` = last 7 days), `kpi_by_weekday_hour` (`kind` weekday ISO 1-7 / hour 0-23, Algiers time, `rates`), `kpi_by_product` (kpi_by_wilaya pattern), `kpi_outcomes` (<= 5 exclusive categories delivered / returned / cancelled / unconfirmed / in_progress summing to `counts.received`). All security invoker, stable, execute revoked from public/anon, and zero rows unless `public.is_admin()` (D64). Money keys are null when a non-product filter is set. Daily money sums to `pnl_lines` exactly (fixed fees spread in whole cents, the extra cents on the first days, never negative); a period over 366 days returns the LAST 366 days with `pnl_lines` of that same window; every chart RPC and `kpi_drill_orders` raise 22023 on `p_from > p_to` (`chart_range_ok`). 00079: `order_outcome()` is the one outcome CASE; `kpi_drill_orders` metrics `out_<outcome>` list a donut slice, and drill-only `p_filters` keys `weekday` (ISO 1-7) / `hour` (0-23, Algiers). `dashboard_stats` no longer returns `daily`.
- Statistics drill (00059, D64): `kpi_drill_orders(metric, from, to, product[], wilaya, commune_key, unknown, delivery_type, offset, limit)` returns one page of order ids plus `total` for a count of `/app/statistics` (metric = received / confirmed / delivered / returned / return (= returned + swap originals, the return-rate numerator) / shipped (00063: same predicate as `kpi_group_extras.shipped`; home/stop-desk counts link here with `p_delivery_type`), same predicates as `kpi_rates` counts; same set and commune key as `kpi_by_commune`). security invoker, admin-only (zero rows otherwise), execute revoked from public/anon.
- `product_stock_stages` (00028) — per product: `in_stock` (= products.stock), `reserved` (confirmed + wait_for_deposit, not a replacement, not a linked original), `on_road` (target < 0, not delivered), `delivered`. Calls `order_stock_target`; `where is_admin()`, select-only for `authenticated` (00030 revokes insert/update/delete/truncate from every API role). 00030 also pins `search_path = public, pg_temp` on every public security definer function and requires `created_by = auth.uid()` on manual stock log inserts.

| View | Feeds |
|---|---|
| `customer_stats` | Customer lists, detail and confirmation queue. Caller-scoped history and risk using `settings.risk_weights` for admins |
| `customer_delivery_stats` | Customer detail delivery cohort and admin lifetime delivered value |
| `customer_product_stats` | Customer order counts by product under the caller's order visibility |
| `wilaya_stats` | Dashboard per-wilaya table; `stop_shipping_auto` computed from `settings.stop_shipping_rule` (min_orders + min_delivery_rate), `stop_shipping_manual` from `wilaya_fees` |
| `agent_performance` | Team performance page; per actor+stage: handled, confirmed/delivered, avg decision/delivery/total time |
| `workspace_performance` | Team performance page header strip; same three timings, workspace-wide (00020) |
| `product_stats` | Product Statistics tab + "Real" pricing scenario; money columns null for agents (admin-only source tables) |
| `account_balances` | Finance → Accounts page + low-balance banner on overview; derived balance per account |

Dashboard aggregate RPC(s) get added in the BI phase as migration
`00008_dashboard.sql` (security invoker, filter params).

### Customer analytics (00086, STATS-1, D98)

The three customer views grant authenticated SELECT and inherit the customer's and orders' RLS. `customer_stats.history_scope` is `workspace` for admins and `visible` for agents. The scope depends on role. Agent displays identify visible history, show `total_orders`, and say “No visible orders” when the count is zero. `first_order_at` and `last_order_at` fall back to `created_at` when `placed_at` is absent. The last order is chosen by timestamp then highest order UUID. `last_confirmation_status` and `last_delivery_status` give that order's two stage statuses. Empty histories have null dates and statuses.

Risk counts include all visible orders. `risk_score` keeps the formula `least(100, round(100 × weighted adverse counts / (returned weight × total orders)))`. Admins use configured numeric weights and default any missing or nonnumeric values to returned 2, cancelled 1 and no answer 0.5. Agents always use those defaults. Negative cancelled and no-answer weights are clamped to zero. A nonpositive returned weight yields `unscored` and a null score for an existing history. Empty history yields `new` and a null score. Other `risk_state` values are `neutral` (0), `warning` (1–29) and `high` (30+). Future filter bands map `neutral` to reliable, `warning` and `high` to risky, and `new` to new. `unscored` stays separate.

`risk_reason` is `no_history`, `unscored`, `no_adverse_signal` or the largest positive weighted contribution (`returned`, `cancelled`, `no_answer`, in tie order). A rounded neutral score can have an adverse reason. Existing counts explain the reason. `customer_product_stats.order_count` counts visible orders per product and excludes missing products. Quantity does not affect the count.

Use `.from("customer_delivery_stats").select("*").eq("customer_id", id).maybeSingle()` on the session client for keyed detail. `delivery_numerator` and `delivery_denominator` follow `kpi_order_set` and `kpi_rates`, including caller-visible replacements, exclusion flags and pickup history. `delivery_value` is a fraction and stays null until `delivery_matured` is true. The minimum denominator is 10, so many individual customer histories have no displayed rate. Empty cohorts return zero counts. `lifetime_delivered_value_dzd` sums the same eligible merchandise revenue as the KPI contract (`sale_price × quantity` on delivered orders, excluding swap originals). It is zero for admins with no eligible delivered value and null for agents.

CONF-3 uses the session-scoped `confirmation_customer_score(p_order_id)` invoker RPC when a Confirmation card opens. The anchor and up to five actionable same-phone orders honor order RLS. The normalized phone index supports bounded lookup of legacy rows, with undated orders last. The RPC distinguishes an absent link from an unresolved saved reference without disclosing the inaccessible reference. Each resolved lookup evaluates the existing caller-scoped delivery cohort. Lifetime delivered value is returned only to admins.

Local `EXPLAIN ANALYZE` on the seeded admin session showed one `kpi_order_set` execution and one grouped aggregate for both a single customer and a two-customer lookup. The single-customer plan used `orders_customer_idx`, and `kpi_rates` ran once per returned customer. The unfiltered `customer_stats` list and its batched ID lookup invoked neither KPI helper, and the batched lookup used `orders_customer_idx`.

## `settings` keys (seeded per workspace)

| Key | Default | Used by |
|---|---|---|
| `return_fee` | `{"amount": 150}` | returned-order expense computation |
| `duplicate_window` | `{"hours": 48}` | duplicate trigger |
| `risk_weights` | `{"returned":2,"cancelled":1,"no_answer":0.5}` | `customer_stats` |
| `stop_shipping_rule` | `{"min_orders":10,"min_delivery_rate":40}` | `wilaya_stats` |
| `meeting_schedule` | 2 slots/week | meetings page |
| `zr_state_map` | `{"map": {}}` | ZR state name (lower-cased) → `delivery_status`; applied by the ZR webhook (15f) |
| `zr_auto_push` | `{"enabled": false}` | push a ZR parcel when an order is confirmed (15f) |
| `pricing_defaults` | absent = built-in `DEFAULT_PRICING_SETTINGS` (D50); sparse fractions, `target` mode+value as one unit | workspace pricing settings (PRICE-2); Settings -> Pricing; product overrides in `product_pricing` |

## Account ledger (MONEY-1)

`account_balances` keeps its existing columns and uses invoker security. Authenticated users have SELECT on the view and the underlying admin RLS applies. Each system balance adds signed ledger amounts and deducts compatible live charges that have no ledger debit. Same-currency charges use their own amount. A DZD-denominated account can use a foreign charge's stored DZD equivalent when the rate is finite, positive and differs from the schema default of 1. A ledger-linked charge keeps its original finance amount and currency for P&L. Pending legacy accounts retain their old balance formula and include newly appended in-currency movements.

The authenticated RPCs check active workspace membership and the admin role. `append_account_entry` records an exact in-currency movement. DZD and pending legacy amounts use up to two decimal places, and USDT uses up to six. `transfer_account_funds` permits ZR → DZD at equal amounts or DZD ↔ USDT with the rate in DZD per USDT. ZR can have a signed balance before carrier reconciliation. `reverse_account_entry` appends the opposite movement for a standalone manual entry or both legs of a transfer. A source-linked debit stays posted with its expense or ad spend. Legacy mapping corrections use `remap_legacy_account`. Transfer and reversal require a UUID request key. Append accepts one, and the old top-up form still submits without one. Request keys are unique within a workspace, and a changed payload for the same key is rejected.

Before any production rollout, the owner can run [money-legacy-preflight.sql](../scripts/money-legacy-preflight.sql) against the old schema from a trusted database session. The script runs in a read-only transaction. Review each workspace's suggested kind, original balance and source amount. Invalid workspace links need investigation before posting. A foreign currency such as USD needs an exact documented conversion when there is no compatible amount in the source record.

`preview_legacy_accounts()` returns proposed mappings and source evidence to the workspace admin. Unambiguous workspaces post during the migration. If any row needs review, all its legacy accounts and links stay active. `post_legacy_accounts` takes a JSON object keyed by legacy account ID. Each value can specify `kind` and a `conversions` object keyed by the corresponding `source_key` from the preview. Supply a numeric target `amount` and an `evidence` reference for each required conversion. The RPC validates and posts the workspace in one transaction. `remap_legacy_account` takes the current mapping ID and a new kind. It preserves the previous mapping and appends linked reversing and replacement entries. An independently posted direct debit needs to be resolved before moving its legacy mapping. MONEY-2 owns the UI for these operations.

## Financial-effects rule

`delivered` revenue and `returned` return-fee expenses are **always computed**
(views/queries over orders + settings), never written into rows. The only
stored money is what a human entered (expenses, ad spend, costs, fees, rates).

## Service-role uses (documented exceptions)

- Webhook route handlers (Shopify, Lightfunnels, ZR Express) — no user session.
- Invites (`settings/users/actions.ts`) — creating auth users.
- **ZR auto-push on confirm** (`orders/actions.ts` → `pushToZR`, 15f): the
  confirming agent can't read the ZR API key or the admin-only `settings`
  row, so after the agent's RLS-checked `transition_order_status` succeeds,
  the push + flag read run with the service role, scoped to the caller's
  workspace and that one order.

Migration 00097 (local SQL applied; CLI history replay pending) adds orders.store_id, derived shipment/claim store scope and locked post-dispatch ownership. Legacy attribution remains NULL. store_courier_credentials stores authenticated ciphertext only and is service-role-only. Missing COURIER_ENCRYPTION_ACTIVE_VERSION or COURIER_ENCRYPTION_KEY_<VERSION> fails closed. No key is committed. Rollback requires preserving ownership mappings, encrypted credentials and deployment keys, and reconciling pending claims first. No remote migration was executed.

Migration 00098 (local SQL applied; CLI replay pending) adds durable observed response fields and service-role-only record_dzship_observation/recover_dzship_dispatch functions. Recovery row-locks the claim, adopts the recorded parcel once, writes a recovery event and completes the claim atomically. Unknown outcomes without recorded evidence remain blocked. Back up evidence and reconcile open claims before rollback. No remote changes were made.

Verification update: migrations 00096–00099 now replayed successfully by the official local CLI fresh reset; subsequent push reports up to date. Generated types were refreshed reproducibly via scripts/gen-types.sh. Migration 00099 adds admin-only reconciliation reviews and a service-only escalation RPC; it retains uncertain claims and never authorizes a resend.

Migration 00100 optimizes only o_sel on orders: identical workspace/role/assignment predicates, with STABLE identity helpers evaluated as InitPlans. Measured rollback-only count query: 12.538 ms / 2,190 buffer hits to 0.722 ms / 78 hits on 1,060 rows. Fresh local reset replayed through 00100; generated types unchanged; targeted security/KPI tests 98 passed. Rollback restores the prior o_sel expression from migration 00009 and subsequent role-policy migrations; no data rollback is required. See docs/specs/CARRIER_RLS_PROFILE.md.

Migration 00101 extends shipment_dispatch_claims across providers: one order reservation, immutable operation/provider/store identity, shared acquisition RPC, and admin-read ownership transitions. Shared shipment insertion completes the matching claim transactionally; DZ finalizers reject foreign claims. Full local fresh replay/type generation passed. Rollout/rollback must drain old dispatch binaries and preserve reservations/evidence. See docs/specs/SHARED_DISPATCH_OPERATIONS.md.

Migration 00102 adds dispatch_monitor_settings (workspace-admin configuration with safe audit_row metadata), dispatch_alerts (one alert per operation/kind) and dispatch_alert_attempts (leased delivery audit). Notification workers are service-only RPCs; history is workspace-admin read only. Settings contain destination names, not URLs/tokens. Backend mapping binds each destination to its workspace. Fresh local replay/type generation and actual local HTTP delivery/retry/escalation tests passed. No dispatch claim is modified by monitoring. See docs/specs/DISPATCH_MONITORING.md for scheduler/secret provisioning and at-least-once receiver requirements.

Migration 00103 explicitly revokes inherited TRUNCATE/TRIGGER/REFERENCES on dispatch_monitor_settings; hardened 00102 also revokes all authenticated privileges before explicit CRUD. Fresh local replay through 00103 and generated types verified. Notification tables/RPCs and monitoring role boundaries are exercised with actual Postgres and local HTTP delivery. Production scheduler/secret/receiver verification remains external-owner work.

## Store checkout additions through 00114

Migrations 00104 and 00106 introduce the store order source and scoped fulfilment lines. Exact merchandise is separate from the recorded delivery fee. Deferred database constraints ensure the parent quantity matches its lines. Migrations 00108–00110 preserve exact-or-legacy monetary reads and implement private receipt/idempotency storage, bounded rate counters and the service-only transactional checkout RPC.

00105 and 00111 add the Meta outbox, opted-in attribution snapshots and transactional lifecycle generation. 00107 implements a service-only bounded request budget. Authenticated administrators can read restricted diagnostics, while matching data stays backend-only.

00112 handles grouped line stock reconciliation, replacement lines and private configured checkout answers. 00113 introduces the admin basket requote RPC. Its complete UI and acceptance verification remain outstanding. 00114 grants schema usage to service_role so the invoker checkout RPC can reach private answers and attribution helpers. No anonymous or authenticated schema privilege was added. Generated types came from the local schema through the project workflow.

Private receipts expire after 30 days and require a matching HttpOnly receipt cookie in addition to the opaque receipt reference. Receipt pages are dynamic and suppress referrers; external tracking runs before receipt navigation. Production requires STORE_CHECKOUT_SIGNING_KEY, HTTPS origin configuration and the deployment migration procedure.

Migration 00117 adds an optional workspace partition to service-only claim_meta_events and its worker caller. Omitted partition keeps global scheduler behavior. Supplied partitions constrain expiry maintenance and atomic acquisition to that workspace, preserving SKIP LOCKED and lease checks. Authenticated and anonymous execution remains revoked. Local outbox fixtures use their own partition so one concurrent test suite cannot consume another suite's events.

Migration 00120 stores per-store Meta configuration in `store_meta_configs`. Authenticated active workspace administrators can select metadata only; `secret` has no authenticated grant. Mutation service-role exception: `saveMetaSettings` re-authenticates the active admin, derives workspace/user server-side, verifies the store belongs to that workspace, validates the complete input, encrypts credentials with workspace/store/dataset/version associated data and performs an updated_at compare-and-set. The settings page's credential-readability probe uses the service client only after those same administrator/store checks; it returns one boolean and never returns ciphertext or credentials. Normal tracking callers resolve the same store-scoped configuration; a disabled row suppresses environment fallback. Configuration writes make no Meta requests. Audit masking and actual local admin/agent/cross-workspace tests cover this boundary.

## Store browsing analytics (00131)

store_analytics_configs holds the per-store Clarity public project identifier independently from Meta credentials. It has a composite store/workspace foreign key, workspace index, active-admin RLS, updated-at trigger and audit_row trigger. No anonymous grant exists. Configuration actions use the session client, recheck administrator/store ownership and compare the prior timestamp to prevent stale saves. The service-role public reader is a documented exception limited to resolving a live store and returning its project ID through a store/workspace-scoped query. Draft stores and disabled identifiers return no project. Public data is cached under store-public and invalidated on configuration writes. No customer identifiers or secrets are stored in this configuration. Production project setup, consent, masking, URL parameter masking, retention and external receipt require the operating procedure in briefs/CLARITY-1.md.

Migration00130 adds orders.callback_at, its eligible-state check and partial due index. The authenticated set_order_callback RPC locks the workspace order, rechecks active admin/confirmation role and the actionable pre-deposit/no-ZR predicate, rejects elapsed/non-finite schedules and accepts explicit NULL to clear. A narrow transaction-local flag permits only that write; all roles are denied direct callback inserts/updates. The late callback trigger clears existing schedules on leaving eligibility without changing either transition API or its stock/history effects. Only two new shared order-view seeds are backfilled, preserving legacy deletions, name conflicts and the cap.

Migration00133 adds backend-only callback reminder generation and extends the existing member/team refresh wrappers while retaining prior task/meeting/admin and daily-summary behavior. Current assigned active members receive one callbackDue event per order/scheduled instant after it becomes due. Unassigned, ineligible, ZR-shipped, foreign-workspace and inactive recipients generate no callback reminder. A member refresh is limited to that member. Notification preferences and durable delivery use the existing private notify_recipient/outbox path. Frequent external cadence and production receipts remain separately unverified.

Migration00135 backstops Confirmation-only queue slices in order_views config. If queue_slice is present it must be a string with callbacks_due or confirmed_today and scope must be confirmation. Other existing config keys retain their prior behavior. Server create/save paths also validate the destination scope using the session client. This changes no view ownership policy or role permission. Existing rows are validated by the migration; any unexpected historical misuse must be investigated rather than silently rewritten.

## Task comment source (00132)

`task_comments` is an append-only application log with `workspace_id`, a composite FK to the same workspace's task, an authenticated author and server timestamps. Session admins can read; direct authenticated mutation grants are absent. The only application write is `add_task_comment`, which verifies active workspace admin status, locks the parent and derives author/workspace. Stable UUID replay returns the same comment; a conflicting body/author/task is rejected. The existing task delete cascades comments; no separate delete workflow was introduced. Task comments are not a financial/configuration table and have no generic audit snapshot containing their body. The immutable comment record itself is the provenance log. Privileged maintenance and backup permissions remain outside application-role guarantees.

The AFTER INSERT notification trigger contains no comment body, only a typed task identity. It deduplicates owner and creator recipients. Agents keep the existing read-only My Day route and receive no comment content. Task creation now records the current server-authenticated creator without backfilling old rows.
