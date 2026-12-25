-- Also harden an already-applied development copy of 00102. RLS cannot guard
-- TRUNCATE, and inherited default privileges must not grant trigger creation.
revoke truncate,trigger,references on public.dispatch_monitor_settings from public,anon,authenticated;
