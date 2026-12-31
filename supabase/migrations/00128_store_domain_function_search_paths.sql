-- Repair already-applied domain lifecycle functions without replacing their bodies,
-- grants, ownership checks or activation semantics. pg_temp is explicitly last,
-- so temporary relations cannot shadow the fully qualified business objects.
alter function public.activate_store_domain(uuid,uuid)
  set search_path=pg_catalog,pg_temp;
alter function public.deactivate_store_domain(uuid,uuid)
  set search_path=pg_catalog,pg_temp;
alter function public.reset_store_domain(uuid,uuid)
  set search_path=pg_catalog,pg_temp;