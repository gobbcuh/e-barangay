# E-Barangay 902

Digital Barangay Management and Community Service System — a CCSFEN1L
(Software Engineering 1) class project, National University Manila.

Residents request barangay documents (certificates, clearances) and file
community problem reports online instead of in person. Staff/admin review,
approve/reject, and manage announcements.

**Team:** Jasmin (PM), Raven (frontend/design), Denise, Hans, Meg.

## Tech stack

- **Frontend:** React via [TanStack Start](https://tanstack.com/start) (file-based
  routing, on top of Vite), Tailwind CSS, Radix UI / shadcn-style components.
- **Backend:** [Supabase](https://supabase.com) — Postgres, Auth, Storage (private
  buckets + signed URLs). No separate backend server; RLS policies and
  triggers enforce business rules.

## Running it locally

You need Node.js and npm.

```sh
git clone <this-repository-url>
cd e-barangay
npm install
cp .env.example .env
```

Then open `.env` and fill in the two Supabase values (ask Jasmin for the
project's real URL and publishable/anon key — these are secrets, so they're
never committed to the repo):

```
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

Start the dev server:

```sh
npm run dev
```

Other scripts: `npm run build` (production build), `npm run lint`, `npm run
format`. There is no automated test suite yet — testing is manual.

### Database migrations

Most of the schema already exists in the Supabase project. A few newer
tables (currently `feedback` and `transactions`) were added via one-off SQL
scripts in `supabase/migrations/` instead — see that folder's README for
how they were run (works from a phone browser, no local tooling needed).
Both have been applied and confirmed live (Oct 10 2026). If a new migration
gets added later and a page errors specifically on load/submit, check
there — it may mean that migration hasn't been applied yet.

## Signing in

There is **one shared sign-in form**, on the homepage (`/`). Everyone — resident,
staff, or admin — logs in with the same email/password fields. After a
successful sign-in, the app checks the account's `profiles.role` and routes
accordingly:

- `resident` → `/dashboard` (resident portal)
- `staff` or `admin` → `/admin` (staff/admin portal)

**New accounts created through `/register` are always residents** — there is
no self-service staff signup by design (`handle_new_user()` hardcodes
`role = 'resident'`). To test the staff/admin portal:

1. Register a normal account through `/register` (or ask Jasmin for an
   existing staff/admin test account's credentials).
2. If you registered your own account, ask whoever has Supabase dashboard
   access to flip that account's role, either in the Table Editor
   (`profiles` table → your row → `role` → `staff` or `admin`) or via SQL:

   ```sql
   update profiles set role = 'staff' where email = 'your.email@example.com';
   ```

3. Sign back in (or just refresh if already signed in) — you'll land on
   `/admin`.

A resident account also needs `verification_status = 'verified'` before it
can submit document requests or problem reports — staff approve this from
the Resident Verification page in the admin portal.

## Known gaps — flag anything odd, but these are expected for now

- `/feedback`, `/admin/resident-feedback`, and `/admin/transaction-history`
  now have real backing tables (`feedback`, `transactions`), and the
  migrations creating them are confirmed applied to the live Supabase
  project. They have not yet been exercised in a real browser against the
  live backend (blocked on having a laptop to test frontend+backend
  together) — if something errors here, screenshot it and flag it, it is
  not an "expected until migration runs" gap anymore.

## Reporting issues

Please flag anything that breaks, looks wrong, or doesn't make sense —
that's exactly what this testing round is for. Project management, the
Decision Log, and sprint status live in the team's Notion hub
("CCSFEN1L | DevCore Hub"), not here.
