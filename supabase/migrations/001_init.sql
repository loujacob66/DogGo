-- ============================================================
-- Dog Walking Tracker — Phase 1 Migration
-- Run this entire file in the Supabase SQL Editor
-- ============================================================

-- Enable UUID generation
create extension if not exists "uuid-ossp";

-- ============================================================
-- TABLES
-- ============================================================

-- Owners
create table owners (
  id         uuid primary key default uuid_generate_v4(),
  name       text not null,
  email      text unique not null,
  phone      text,
  address    text,
  created_at timestamptz not null default now()
);

-- Dogs
create table dogs (
  id                uuid primary key default uuid_generate_v4(),
  owner_id          uuid not null references owners(id) on delete cascade,
  name              text not null,
  breed             text,
  gender            text,
  weight_lbs        numeric(5,1),
  birthday          date,
  photo_url         text,
  home_city_state   text,
  is_lost           boolean not null default false,
  notes             text,
  -- Fi collar fields (pre-wired for Phase 2)
  fi_pet_id         text,
  fi_device_id      text,
  fi_last_synced_at timestamptz,
  fi_metadata       jsonb default '{}'::jsonb,
  created_at        timestamptz not null default now()
);

-- Walkers
create table walkers (
  id         uuid primary key default uuid_generate_v4(),
  name       text not null,
  email      text unique not null,
  phone      text,
  bio        text,
  created_at timestamptz not null default now()
);

-- Walker ↔ Dog assignments (junction table)
create table walker_dogs (
  walker_id   uuid not null references walkers(id) on delete cascade,
  dog_id      uuid not null references dogs(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (walker_id, dog_id)
);

-- Walks
create table walks (
  id               uuid primary key default uuid_generate_v4(),
  dog_id           uuid not null references dogs(id) on delete cascade,
  walker_id        uuid not null references walkers(id) on delete cascade,
  scheduled_at     timestamptz not null,
  started_at       timestamptz,
  completed_at     timestamptz,
  status           text not null default 'scheduled'
                   check (status in ('scheduled', 'in_progress', 'completed', 'cancelled')),
  distance_miles   numeric(5,2),
  duration_minutes integer,
  route_notes      text,
  created_at       timestamptz not null default now()
);

-- Walk events (pee, poo, drink, etc.)
create table walk_events (
  id         uuid primary key default uuid_generate_v4(),
  walk_id    uuid not null references walks(id) on delete cascade,
  event_type text not null
             check (event_type in ('pee', 'poo', 'drink', 'rest', 'incident')),
  noted_at   timestamptz not null default now(),
  notes      text
);

-- Health logs
create table health_logs (
  id        uuid primary key default uuid_generate_v4(),
  dog_id    uuid not null references dogs(id) on delete cascade,
  log_type  text not null
            check (log_type in ('weight', 'vet_visit', 'medication', 'note')),
  value     text,
  unit      text,
  logged_at timestamptz not null default now(),
  notes     text
);

-- Fi activity logs (pre-wired for Phase 2)
create table fi_activity_logs (
  id              uuid primary key default uuid_generate_v4(),
  dog_id          uuid not null references dogs(id) on delete cascade,
  log_date        date not null,
  period          text not null
                  check (period in ('daily', 'weekly', 'monthly')),
  total_steps     integer,
  step_goal       integer,
  total_distance  numeric(7,2),
  sleep_minutes   integer,
  nap_minutes     integer,
  last_latitude   numeric(10,7),
  last_longitude  numeric(10,7),
  area_name       text,
  place_name      text,
  synced_at       timestamptz not null default now()
);

-- ============================================================
-- INDEXES
-- ============================================================

create index idx_dogs_owner_id           on dogs(owner_id);
create index idx_walker_dogs_dog_id      on walker_dogs(dog_id);
create index idx_walks_dog_id            on walks(dog_id);
create index idx_walks_walker_id         on walks(walker_id);
create index idx_walks_status            on walks(status);
create index idx_walks_scheduled_at      on walks(scheduled_at);
create index idx_walk_events_walk_id     on walk_events(walk_id);
create index idx_health_logs_dog_id      on health_logs(dog_id);
create index idx_fi_activity_dog_date    on fi_activity_logs(dog_id, log_date);

-- ============================================================
-- TRIGGER: auto-set completed_at when status → 'completed'
-- ============================================================

create or replace function fn_set_completed_at()
returns trigger as $$
begin
  if new.status = 'completed' and old.status <> 'completed' then
    new.completed_at = now();
  end if;
  return new;
end;
$$ language plpgsql;

create trigger trg_walk_completed
  before update on walks
  for each row
  execute function fn_set_completed_at();

-- ============================================================
-- VIEW: v_walk_summary
-- ============================================================

create or replace view v_walk_summary as
select
  w.id            as walk_id,
  w.scheduled_at,
  w.started_at,
  w.completed_at,
  w.status,
  w.distance_miles,
  w.duration_minutes,
  w.route_notes,
  d.id            as dog_id,
  d.name          as dog_name,
  d.breed         as dog_breed,
  k.id            as walker_id,
  k.name          as walker_name
from walks w
join dogs d    on d.id = w.dog_id
join walkers k on k.id = w.walker_id;

-- ============================================================
-- FUNCTION: get_dog_stats(dog_id uuid)
-- Returns: total_walks, total_distance, avg_duration
-- ============================================================

create or replace function get_dog_stats(p_dog_id uuid)
returns table (
  total_walks    bigint,
  total_distance numeric,
  avg_duration   numeric
) as $$
begin
  return query
  select
    count(*)::bigint                          as total_walks,
    coalesce(sum(w.distance_miles), 0)        as total_distance,
    coalesce(round(avg(w.duration_minutes), 1), 0) as avg_duration
  from walks w
  where w.dog_id = p_dog_id
    and w.status = 'completed';
end;
$$ language plpgsql;

-- ============================================================
-- ROW LEVEL SECURITY (permissive for Phase 1)
-- ============================================================

alter table owners          enable row level security;
alter table dogs            enable row level security;
alter table walkers         enable row level security;
alter table walker_dogs     enable row level security;
alter table walks           enable row level security;
alter table walk_events     enable row level security;
alter table health_logs     enable row level security;
alter table fi_activity_logs enable row level security;

-- Permissive policies: allow all SELECT, INSERT, UPDATE for anon/authenticated
create policy "Allow all select" on owners          for select using (true);
create policy "Allow all insert" on owners          for insert with check (true);
create policy "Allow all update" on owners          for update using (true);

create policy "Allow all select" on dogs            for select using (true);
create policy "Allow all insert" on dogs            for insert with check (true);
create policy "Allow all update" on dogs            for update using (true);

create policy "Allow all select" on walkers         for select using (true);
create policy "Allow all insert" on walkers         for insert with check (true);
create policy "Allow all update" on walkers         for update using (true);

create policy "Allow all select" on walker_dogs     for select using (true);
create policy "Allow all insert" on walker_dogs     for insert with check (true);
create policy "Allow all update" on walker_dogs     for update using (true);

create policy "Allow all select" on walks           for select using (true);
create policy "Allow all insert" on walks           for insert with check (true);
create policy "Allow all update" on walks           for update using (true);

create policy "Allow all select" on walk_events     for select using (true);
create policy "Allow all insert" on walk_events     for insert with check (true);
create policy "Allow all update" on walk_events     for update using (true);

create policy "Allow all select" on health_logs     for select using (true);
create policy "Allow all insert" on health_logs     for insert with check (true);
create policy "Allow all update" on health_logs     for update using (true);

create policy "Allow all select" on fi_activity_logs for select using (true);
create policy "Allow all insert" on fi_activity_logs for insert with check (true);
create policy "Allow all update" on fi_activity_logs for update using (true);

-- ============================================================
-- SEED DATA
-- ============================================================

-- Owners
insert into owners (id, name, email, phone, address) values
  ('a1111111-1111-1111-1111-111111111111', 'Sarah Johnson', 'sarah@example.com', '555-0101', '123 Oak Street, Portland, OR'),
  ('a2222222-2222-2222-2222-222222222222', 'Mike Chen', 'mike@example.com', '555-0202', '456 Elm Avenue, Portland, OR');

-- Dogs
insert into dogs (id, owner_id, name, breed, gender, weight_lbs, birthday, home_city_state, notes) values
  ('b1111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111',
   'Luna', 'Golden Retriever', 'Female', 65.0, '2021-03-15', 'Portland, OR',
   'Loves fetch and swimming. Friendly with other dogs.'),
  ('b2222222-2222-2222-2222-222222222222', 'a2222222-2222-2222-2222-222222222222',
   'Max', 'French Bulldog', 'Male', 28.5, '2022-07-01', 'Portland, OR',
   'Needs shorter walks due to breathing. Very food motivated.');

-- Walkers
insert into walkers (id, name, email, phone, bio) values
  ('c1111111-1111-1111-1111-111111111111', 'Alex Rivera', 'alex@example.com', '555-0301',
   'Professional dog walker with 5 years experience. Certified in pet first aid.'),
  ('c2222222-2222-2222-2222-222222222222', 'Jamie Park', 'jamie@example.com', '555-0302',
   'Part-time walker and veterinary student. Great with anxious dogs.');

-- Walker ↔ Dog assignments
insert into walker_dogs (walker_id, dog_id) values
  ('c1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111'),
  ('c1111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222'),
  ('c2222222-2222-2222-2222-222222222222', 'b1111111-1111-1111-1111-111111111111');

-- Walks
insert into walks (id, dog_id, walker_id, scheduled_at, started_at, completed_at, status, distance_miles, duration_minutes, route_notes) values
  ('d1111111-1111-1111-1111-111111111111',
   'b1111111-1111-1111-1111-111111111111', 'c1111111-1111-1111-1111-111111111111',
   now() - interval '2 days', now() - interval '2 days' + interval '30 minutes',
   now() - interval '2 days' + interval '75 minutes',
   'completed', 2.3, 45, 'Walked along the Willamette River trail. Luna loved it!'),
  ('d2222222-2222-2222-2222-222222222222',
   'b2222222-2222-2222-2222-222222222222', 'c1111111-1111-1111-1111-111111111111',
   now() - interval '1 day', now() - interval '1 day' + interval '15 minutes',
   now() - interval '1 day' + interval '40 minutes',
   'completed', 0.8, 25, 'Short neighborhood loop. Max did great.'),
  ('d3333333-3333-3333-3333-333333333333',
   'b1111111-1111-1111-1111-111111111111', 'c2222222-2222-2222-2222-222222222222',
   now() + interval '1 day', null, null,
   'scheduled', null, null, null),
  ('d4444444-4444-4444-4444-444444444444',
   'b2222222-2222-2222-2222-222222222222', 'c2222222-2222-2222-2222-222222222222',
   now(), now(), null,
   'in_progress', null, null, 'Evening walk around the park');

-- Walk events
insert into walk_events (walk_id, event_type, noted_at, notes) values
  ('d1111111-1111-1111-1111-111111111111', 'pee',   now() - interval '2 days' + interval '35 minutes', null),
  ('d1111111-1111-1111-1111-111111111111', 'poo',   now() - interval '2 days' + interval '40 minutes', 'Cleaned up'),
  ('d1111111-1111-1111-1111-111111111111', 'drink', now() - interval '2 days' + interval '50 minutes', 'Water fountain at the park'),
  ('d2222222-2222-2222-2222-222222222222', 'pee',   now() - interval '1 day' + interval '20 minutes', null),
  ('d2222222-2222-2222-2222-222222222222', 'rest',  now() - interval '1 day' + interval '30 minutes', 'Max needed a breather');

-- Health logs
insert into health_logs (dog_id, log_type, value, unit, logged_at, notes) values
  ('b1111111-1111-1111-1111-111111111111', 'weight', '65.0', 'lbs', now() - interval '7 days', 'Stable weight'),
  ('b1111111-1111-1111-1111-111111111111', 'vet_visit', null, null, now() - interval '30 days', 'Annual checkup — all clear'),
  ('b2222222-2222-2222-2222-222222222222', 'weight', '28.5', 'lbs', now() - interval '7 days', 'Slightly up from last month'),
  ('b2222222-2222-2222-2222-222222222222', 'medication', 'Apoquel', 'mg', now() - interval '3 days', 'Daily allergy medication');
