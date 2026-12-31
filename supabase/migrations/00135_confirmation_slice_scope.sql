-- Backstop direct REST mutations as well as server actions. Existing unknown
-- config keys retain their previous behavior; this validates only queue_slice.
alter table public.order_views add constraint order_views_confirmation_slice check (
  not (config ? 'queue_slice') or (
    scope='confirmation'
    and jsonb_typeof(config->'queue_slice')='string'
    and config->>'queue_slice' in ('callbacks_due','confirmed_today')
  )
);
