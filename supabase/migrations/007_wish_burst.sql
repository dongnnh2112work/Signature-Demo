-- LED show switches, one event_state row per flag. No schema change; safe to re-run.
--   wish_burst:  true = the star flares and every wish is out on the wall.
--   wish_backup: true = prepared wishes top the star up to full.
-- Optional: the admin desk creates the rows on first use if they are missing,
-- but after migration 004 that needs SUPABASE_SERVICE_ROLE_KEY.

insert into public.event_state (id, active)
values ('wish_burst', false), ('wish_backup', false)
on conflict (id) do nothing;
