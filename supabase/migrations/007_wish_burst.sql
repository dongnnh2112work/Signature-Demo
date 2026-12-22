-- LED step 3 switch: true = the star flares and every wish is out on the wall.
-- Reuses event_state (one row per flag); no schema change. Safe to re-run.
-- Optional: the admin desk creates the row on first use if it is missing,
-- but after migration 004 that needs SUPABASE_SERVICE_ROLE_KEY.

insert into public.event_state (id, active)
values ('wish_burst', false)
on conflict (id) do nothing;
