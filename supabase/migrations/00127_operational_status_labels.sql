-- Tracking and custom-domain statuses use the existing workspace display-label editor.
-- Only the accepted display kinds change. Existing RLS, audit and status transitions stay intact.
alter table public.status_label_overrides
  drop constraint status_label_overrides_kind_check;
alter table public.status_label_overrides
  add constraint status_label_overrides_kind_check
  check (kind in ('confirmation','delivery','product','task','stock','store','review','tracking','domain'));
