-- Domain readiness uses these established display keys. Preserve the original
-- lower-case identifier rule for every other kind and reject arbitrary markup.
alter table public.status_label_overrides
  drop constraint status_label_overrides_status_key_check;
alter table public.status_label_overrides
  add constraint status_label_overrides_status_key_check check (
    status_key ~ '^[a-z_]{1,40}$'
    or (kind='domain' and status_key in (
      'ownershipExpired','tlsPending','tlsExpired','tlsRevoked','tlsFailed'
    ))
  );
