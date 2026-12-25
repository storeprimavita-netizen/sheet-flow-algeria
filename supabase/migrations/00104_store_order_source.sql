-- Native storefront orders have their own origin, independent of marketing attribution.
alter type public.order_source add value if not exists 'store';
