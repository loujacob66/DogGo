-- ============================================================
-- DogGo — Migration 002: Household-based ownership model
-- Run this in the Supabase SQL Editor
-- Drops all old tables, creates new schema from scratch
-- ============================================================

-- ============================================================
-- DROP OLD TABLES (reverse dependency order)
-- ============================================================

drop view if exists v_walk_summary;
drop function if exists get_dog_stats(uuid);
drop function if exists fn_set_completed_at() cascade;
drop trigger if exists trg_walk_completed on walks;

drop table if exists fi_activity_logs;
drop table if exists health_logs;
drop table if exists walk_events;
drop table if exists walks;
drop table if exists walker_dogs;
drop table if exists dogs;
drop table if exists walkers;
drop table if exists owners;

-- ============================================================
-- PROFILES (linked to auth.users)
-- ============================================================

create table profiles (
  id                    uuid primary key references auth.users(id) on delete cascade,
  role                  text not null default 'owner'
                        check (role in ('owner', 'walker')),
  display_name          text,
  email                 text,
  avatar_url            text,
  bio                   text,
  onboarding_completed  boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ============================================================
-- HOUSEHOLDS
-- ============================================================

create table households (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  created_by  uuid not null references profiles(id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- ============================================================
-- HOUSEHOLD MEMBERS (composite PK)
-- ============================================================

create table household_members (
  household_id uuid not null references households(id) on delete cascade,
  profile_id   uuid not null references profiles(id) on delete cascade,
  role         text not null default 'admin'
               check (role in ('admin', 'member')),
  joined_at    timestamptz not null default now(),
  primary key (household_id, profile_id)
);

-- ============================================================
-- HOUSEHOLD INVITES
-- ============================================================

create table household_invites (
  id            uuid primary key default uuid_generate_v4(),
  household_id  uuid not null references households(id) on delete cascade,
  invited_email text not null,
  invited_by    uuid not null references profiles(id) on delete cascade,
  status        text not null default 'pending'
                check (status in ('pending', 'accepted', 'declined')),
  created_at    timestamptz not null default now(),
  accepted_at   timestamptz
);

-- ============================================================
-- WALKER ↔ HOUSEHOLD ACCESS
-- ============================================================

create table walker_households (
  id                uuid primary key default uuid_generate_v4(),
  walker_profile_id uuid not null references profiles(id) on delete cascade,
  household_id      uuid not null references households(id) on delete cascade,
  status            text not null default 'pending'
                    check (status in ('pending', 'approved', 'removed')),
  requested_at      timestamptz not null default now(),
  approved_at       timestamptz,
  unique (walker_profile_id, household_id)
);

-- ============================================================
-- DOGS (now belongs to a household)
-- ============================================================

create table dogs (
  id                uuid primary key default uuid_generate_v4(),
  household_id      uuid not null references households(id) on delete cascade,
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

-- ============================================================
-- WALKS (walker_id now references profiles)
-- ============================================================

create table walks (
  id               uuid primary key default uuid_generate_v4(),
  dog_id           uuid not null references dogs(id) on delete cascade,
  walker_id        uuid not null references profiles(id) on delete cascade,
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

-- ============================================================
-- WALK EVENTS
-- ============================================================

create table walk_events (
  id         uuid primary key default uuid_generate_v4(),
  walk_id    uuid not null references walks(id) on delete cascade,
  event_type text not null
             check (event_type in ('pee', 'poo', 'drink', 'rest', 'incident')),
  noted_at   timestamptz not null default now(),
  notes      text
);

-- ============================================================
-- HEALTH LOGS
-- ============================================================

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

-- ============================================================
-- FI ACTIVITY LOGS (pre-wired for Phase 2)
-- ============================================================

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

create index idx_profiles_email              on profiles(email);
create index idx_dogs_household_id           on dogs(household_id);
create index idx_walks_dog_id                on walks(dog_id);
create index idx_walks_walker_id             on walks(walker_id);
create index idx_walks_status                on walks(status);
create index idx_walks_scheduled_at          on walks(scheduled_at);
create index idx_walk_events_walk_id         on walk_events(walk_id);
create index idx_health_logs_dog_id          on health_logs(dog_id);
create index idx_fi_activity_dog_date        on fi_activity_logs(dog_id, log_date);
create index idx_household_members_profile   on household_members(profile_id);
create index idx_walker_households_walker    on walker_households(walker_profile_id);
create index idx_walker_households_household on walker_households(household_id);
create index idx_household_invites_email     on household_invites(invited_email);

-- ============================================================
-- TRIGGER: auto-create profile on auth signup
-- ============================================================

create or replace function fn_handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', '')
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function fn_handle_new_user();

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
-- VIEW: v_walk_summary (now joins profiles instead of walkers)
-- ============================================================

create or replace view v_walk_summary as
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

-- ============================================================
-- FUNCTION: get_dog_stats(dog_id uuid)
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
    count(*)::bigint                                as total_walks,
    coalesce(sum(w.distance_miles), 0)              as total_distance,
    coalesce(round(avg(w.duration_minutes), 1), 0)  as avg_duration
  from walks w
  where w.dog_id = p_dog_id
    and w.status = 'completed';
end;
$$ language plpgsql;

-- ============================================================
-- ROW LEVEL SECURITY (permissive for now)
-- ============================================================

alter table profiles           enable row level security;
alter table households         enable row level security;
alter table household_members  enable row level security;
alter table household_invites  enable row level security;
alter table walker_households  enable row level security;
alter table dogs               enable row level security;
alter table walks              enable row level security;
alter table walk_events        enable row level security;
alter table health_logs        enable row level security;
alter table fi_activity_logs   enable row level security;

-- Profiles
create policy "Anyone can read profiles"     on profiles for select using (true);
create policy "Users can update own profile" on profiles for update using (auth.uid() = id);
create policy "System insert profiles"       on profiles for insert with check (true);

-- Households
create policy "Allow all select" on households for select using (true);
create policy "Allow all insert" on households for insert with check (true);
create policy "Allow all update" on households for update using (true);

-- Household members
create policy "Allow all select" on household_members for select using (true);
create policy "Allow all insert" on household_members for insert with check (true);
create policy "Allow all update" on household_members for update using (true);
create policy "Allow all delete" on household_members for delete using (true);

-- Household invites
create policy "Allow all select" on household_invites for select using (true);
create policy "Allow all insert" on household_invites for insert with check (true);
create policy "Allow all update" on household_invites for update using (true);

-- Walker households
create policy "Allow all select" on walker_households for select using (true);
create policy "Allow all insert" on walker_households for insert with check (true);
create policy "Allow all update" on walker_households for update using (true);

-- Dogs
create policy "Allow all select" on dogs for select using (true);
create policy "Allow all insert" on dogs for insert with check (true);
create policy "Allow all update" on dogs for update using (true);
create policy "Allow all delete" on dogs for delete using (true);

-- Walks
create policy "Allow all select" on walks for select using (true);
create policy "Allow all insert" on walks for insert with check (true);
create policy "Allow all update" on walks for update using (true);

-- Walk events
create policy "Allow all select" on walk_events for select using (true);
create policy "Allow all insert" on walk_events for insert with check (true);
create policy "Allow all update" on walk_events for update using (true);

-- Health logs
create policy "Allow all select" on health_logs for select using (true);
create policy "Allow all insert" on health_logs for insert with check (true);
create policy "Allow all update" on health_logs for update using (true);

-- Fi activity logs
create policy "Allow all select" on fi_activity_logs for select using (true);
create policy "Allow all insert" on fi_activity_logs for insert with check (true);
create policy "Allow all update" on fi_activity_logs for update using (true);
