-- Adds `profiles.is_active` (FR-06: "Admin creates/deactivates staff
-- accounts"). Live testing on Oct 10 found no UI path for this at all —
-- the only way to provision a staff/admin account was flipping `role`
-- manually in the Supabase Table Editor, and there was no way to
-- deactivate one. This column backs the new /admin/staff-accounts page.
--
-- Deactivation means "blocked from signing in", not deleted — the login
-- flow (barangay-store.jsx's login()/syncSession()) checks this column and
-- signs the user back out immediately if it's false. No RLS change is
-- needed: the existing "staff update verification" policy on profiles
-- already lets staff/admin update any profiles row (including this new
-- column), and the account-creation flow itself uses a second, isolated
-- Supabase client (see admin-store.jsx's createStaffAccount) so signing up
-- the new auth user never touches the admin's own session.

alter table profiles
  add column if not exists is_active boolean not null default true;
