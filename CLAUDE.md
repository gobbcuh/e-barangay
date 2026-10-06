# E-Barangay — DevCore

Digital Barangay Management and Community Service System. CCSFEN1L (Software
Engineering 1) class project, National University Manila. Team: Jasmin (PM),
Raven (frontend/design), Denise, Hans, Meg.

**Presentation: Oct 13. Documentation submission: Oct 12.**

## What this is, in one paragraph

Residents request barangay documents (certificates, clearances) and file
community problem reports online instead of in person. Staff/admin review,
approve/reject, and manage announcements. Built frontend-first by Raven using
Lovable.dev (AI app builder) on TanStack Start, then merged into this repo and
being reconnected to a real, already-tested Supabase backend. The frontend UI
is largely complete; the backend connection is the current work.

## Tech stack

- **Frontend:** React, via **TanStack Start** (file-based routing, on top of
  Vite — `vite dev`/`vite build` are the real underlying commands), Tailwind
  CSS, Radix UI / shadcn-style components (`components.json`,
  `src/components/ui/`).
- **Backend:** Supabase — Postgres, Auth, Storage (private buckets + signed
  URLs). No separate backend server; RLS policies and triggers enforce
  business rules.
- **Currently:** frontend is still using `localStorage` for everything
  (`src/lib/admin-store.jsx`, `src/lib/barangay-store.jsx`) with hardcoded
  demo credentials. **This is the active work: replace localStorage calls
  with real `supabase-js` calls.** `src/supabaseClient.js` already exists and
  is configured.

## Naming conventions — do not drift from these

These exact names got corrected more than once after drift crept in. Match
them exactly, in code, diagrams, and docs:
- The user/account table and class is **`profiles`** / `Profile` — never
  "Account" or "accounts".
- Foreign keys to `document_requests` are named **`document_request_id`**
  — never `request_id`.
- The announcements author column is **`author_id`** — never `published_by`.
- The announcements body column is **`body`** — never `description`.
- The audit table is **`audit_log`** (singular) — never `audit_logs`.
- Its timestamp column is **`created_at`** — never `timestamp`.

## Real schema (verified live in Supabase, Oct 6 2026)

```sql
-- profiles ("Profile" in the Class Diagram; extends auth.users)
profiles (
  id uuid PK, owner_id uuid FK -> auth.users (unique, not null),
  full_name text not null, date_of_birth date not null, address text not null,
  resident_since date, contact_number text, email text not null,
  role text not null default 'resident' check (role in ('resident','staff','admin')),
  verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','rejected')),
  verification_note text, privacy_consent_at timestamptz,
  created_at timestamptz not null default now()
)

document_types (
  id uuid PK, name text unique not null, required_proofs text not null,
  validity_days int not null, fee numeric(10,2) not null default 0,
  minimum_residency_months int, created_at timestamptz not null default now()
)

document_requests (
  id uuid PK, reference_number text unique not null,
  resident_id uuid FK -> profiles not null,
  document_type_id uuid FK -> document_types not null,
  purpose text not null,
  status text not null default 'Submitted'
    check (status in ('Submitted','Under review','Approved','Rejected','Ready for pickup','Released')),
  decision_reason text, reviewed_by uuid FK -> profiles, decided_at timestamptz,
  is_for_minor boolean not null default false, minor_name text,
  signature_path text not null,  -- added Oct 6, BR-09
  submitted_at timestamptz not null default now()
  -- partial unique index: one pending request per (resident_id, document_type_id)
)

proofs (
  id uuid PK, document_request_id uuid FK -> document_requests not null,
  file_path text not null, proof_type text not null,
  uploaded_at timestamptz not null default now()
)

certificates (
  id uuid PK, document_request_id uuid FK -> document_requests (unique, not null),
  issue_date date not null default current_date, valid_until date not null,
  prepared_by uuid FK -> profiles not null, pdf_path text,
  created_at timestamptz not null default now()
)

announcements (
  id uuid PK, title text not null, body text not null, category text,
  author_id uuid FK -> profiles not null, published_at timestamptz not null default now()
)

audit_log (
  id uuid PK, actor_id uuid FK -> profiles, action text not null,
  target_type text not null, target_id uuid not null,
  created_at timestamptz not null default now()
)

-- added Oct 6, FR-22/FR-23 backend (was previously localStorage-only, no table existed)
problem_reports (
  id uuid PK, resident_id uuid FK -> profiles not null,
  type text not null, description text not null, observed_on date not null,
  landmark text not null, location text not null, photo_path text,
  signature_path text not null,  -- BR-09
  status text not null default 'Pending Review'
    check (status in ('Pending Review','In Progress','Resolved','Referred','Closed')),
  priority text not null default 'Medium' check (priority in ('Low','Medium','High')),
  remarks text, reviewed_by uuid FK -> profiles,
  submitted_at timestamptz not null default now()
)
```

`auth.users` is Supabase-managed, not part of our own design;
`profiles.owner_id` is the connection point. A `handle_new_user()` trigger
auto-creates the `profiles` row on signup, same transaction as the
`auth.users` insert.

## RLS pattern — follow this exact shape for any new table

Every resident-owned table follows this pattern (see `document_requests`,
`problem_reports` as the reference implementation):
- Residents can `select` only their own rows (`resident_id in (select id from
  profiles where owner_id = auth.uid())`).
- Residents can `insert` only their own rows, **and only if
  `verification_status = 'verified'`** (this was a real bug found and fixed
  once — don't skip the verification check on insert policies).
- Staff/admin can `select` and `update` all rows (`exists (select 1 from
  profiles p where p.owner_id = auth.uid() and p.role in ('staff','admin'))`).
- Role-check subqueries on `profiles` itself must never query `profiles`
  directly inside a `profiles` RLS policy — this caused infinite recursion
  once. Use a `security definer` helper function if a `profiles` policy needs
  to check the caller's own role.

## File handling

Never store file content (images, signatures, PDFs) as base64 in a database
column. Upload to Supabase Storage (private bucket, signed URLs) and store
only the path (`file_path`, `pdf_path`, `signature_path`, `photo_path`
pattern) — consistent across every table that holds a file reference.

## Signature capture (BR-09)

`SignaturePad` components already exist in `src/routes/request-document.jsx`
and `src/routes/report.jsx` (canvas-drawn, currently `canvas.toDataURL()` →
raw base64 in local state). Reconnection work: upload that image to Storage
instead, store the resulting path in `signature_path`.

## Current task: reconnect frontend to real Supabase

Replace every `localStorage`-backed call in `src/lib/admin-store.jsx` and
`src/lib/barangay-store.jsx` with real `supabase-js` calls against the schema
above. Replace hardcoded demo credentials (`admin@barangay902.test` /
`Admin123!`, etc.) with real Supabase Auth. Order that matches how the schema
itself was built and tested: Auth first, then `document_requests` flow, then
`problem_reports` flow, then staff/admin views last (they just read what
residents already created).

## Where the rest of the context lives

This file covers code-level ground truth. Project management — why
decisions were made, open questions, sprint status, the full Decision Log —
lives in the team's Notion hub ("CCSFEN1L | DevCore Hub"), not here. For
anything beyond "what does the code/schema look like," that's the source of
truth, not this file's memory.
