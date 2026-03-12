-- ============================================================
-- DogGo — Migration 003: Invite expiration & duplicate prevention
-- Run this in the Supabase SQL Editor
-- ============================================================

-- 1. Add expires_at column with 30-day default
alter table household_invites
  add column expires_at timestamptz not null default (now() + interval '30 days');

-- 2. Backfill existing rows: expire 30 days after they were created
update household_invites
  set expires_at = created_at + interval '30 days'
  where expires_at is null or expires_at = now() + interval '30 days';

-- 3. Partial unique index: prevent duplicate pending invites
--    for the same email in the same household
create unique index idx_household_invites_unique_pending
  on household_invites (household_id, invited_email)
  where status = 'pending';
