-- LED stage switch: false = star shows the guest QR code, true = wishes on the wall.
-- Reuses event_state (one row per flag); no schema change. Safe to re-run.
-- Optional: the admin desk creates the row on first toggle if it is missing,
-- but after migration 004 that needs SUPABASE_SERVICE_ROLE_KEY.

insert into public.event_state (id, active)
values ('wish_wall', false)
on conflict (id) do nothing;
