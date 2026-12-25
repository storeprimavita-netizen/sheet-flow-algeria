-- Same o_sel authorization conditions; STABLE identity helpers are evaluated
-- once per statement rather than repeatedly for every order in KPI/view scans.
alter policy o_sel on public.orders using (
  workspace_id = (select public.current_workspace_id()) and (
    (select public.is_admin()) or (
      (select public.current_app_role()) = 'confirmation_agent' and (
        confirmation_status in ('wait_for_confirmation','no_answer','closed_phone') or
        assigned_confirmation_agent = (select auth.uid())
      )
    ) or (
      (select public.current_app_role()) = 'delivery_agent' and confirmation_status = 'confirmed'
    )
  )
);
