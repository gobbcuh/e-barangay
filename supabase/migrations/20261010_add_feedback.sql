-- Adds the `feedback` table (FR/UI: /feedback, /admin/resident-feedback).
--
-- Decision (Oct 10, 2026): Raven's original Lovable frontend ships a
-- complete Feedback flow with no backing table in the schema documented in
-- CLAUDE.md. Rather than cut it from the demo nav, the team decided to add
-- a real table so it's not a dead stub. Run this once in the Supabase SQL
-- editor (Dashboard -> SQL Editor -> New query -> paste -> Run).
--
-- Naming follows CLAUDE.md conventions: resident_id FK (not "author" or
-- "user_id"), created_at style timestamp, status/role check constraints
-- matching the pattern used elsewhere.

create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references profiles(id),
  category text not null,
  subject text not null,
  message text not null,
  rating smallint not null check (rating between 1 and 5),
  status text not null default 'New' check (status in ('New', 'Reviewed')),
  reviewed_by uuid references profiles(id),
  submitted_at timestamptz not null default now()
);

alter table feedback enable row level security;

-- RLS pattern per CLAUDE.md: residents see/insert only their own rows, and
-- only once verified; staff/admin can select and update (mark reviewed) all
-- rows. This is a `profiles`-owned table referenced from a policy on a
-- DIFFERENT table (feedback), so the profiles subquery here is safe — it
-- does not hit the "policy on profiles querying profiles" recursion case
-- CLAUDE.md warns about (that only applies to policies defined ON profiles
-- itself).

create policy "residents read own feedback"
  on feedback for select
  using (resident_id in (select id from profiles where owner_id = auth.uid()));

create policy "residents insert own feedback"
  on feedback for insert
  with check (
    resident_id in (
      select id from profiles
      where owner_id = auth.uid() and verification_status = 'verified'
    )
  );

create policy "staff read all feedback"
  on feedback for select
  using (
    exists (
      select 1 from profiles p
      where p.owner_id = auth.uid() and p.role in ('staff', 'admin')
    )
  );

create policy "staff update all feedback"
  on feedback for update
  using (
    exists (
      select 1 from profiles p
      where p.owner_id = auth.uid() and p.role in ('staff', 'admin')
    )
  );
