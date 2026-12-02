-- ============================================================
-- DogGo — Migration 004: Fix v_walk_summary SECURITY DEFINER
-- Run this in the Supabase SQL Editor
-- ============================================================
-- The view was created with SECURITY DEFINER by default, which
-- bypasses RLS on the underlying tables. Recreate it with
-- security_invoker = on so RLS is evaluated as the calling user.

drop view if exists v_walk_summary;

create view v_walk_summary
  with (security_invoker = on)
as
select
  w.id             as walk_id,
  w.scheduled_at,
  w.started_at,
  w.completed_at,
  w.status,
  w.distance_miles,
  w.duration_minutes,
  w.route_notes,
  d.id             as dog_id,
  d.name           as dog_name,
  d.breed          as dog_breed,
  d.household_id   as household_id,
  p.id             as walker_id,
  p.display_name   as walker_name
from walks w
join dogs d     on d.id = w.dog_id
join profiles p on p.id = w.walker_id;
