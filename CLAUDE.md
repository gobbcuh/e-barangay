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
reconnected to a real Supabase backend. All four reconnection stages (Auth,
document_requests, problem_reports, staff/admin views) are done — see
"Current state" below for what's left.

## Tech stack

- **Frontend:** React, via **TanStack Start** (file-based routing, on top of
  Vite — `vite dev`/`vite build` are the real underlying commands), Tailwind
  CSS, Radix UI / shadcn-style components (`components.json`,
  `src/components/ui/`).
- **Backend:** Supabase — Postgres, Auth, Storage (private buckets + signed
  URLs). No separate backend server; RLS policies and triggers enforce
  business rules.
- **Currently:** `src/lib/admin-store.jsx` and `src/lib/barangay-store.jsx`
  are fully reconnected to real `supabase-js` calls — no more localStorage
  or hardcoded demo credentials. `src/supabaseClient.js` is configured via
  `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` (see `.env.example`).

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
- Foreign keys to `document_requests` on the new `transactions` table follow
  the same `document_request_id` rule — never `request_id`.

## Real schema (verified live in Supabase, Oct 6 2026; `feedback` and
`transactions` confirmed live Oct 10 2026)

`feedback` and `transactions` below were added Oct 10 and confirmed applied
to the live Supabase project the same day (Jasmin ran the migrations via the
SQL Editor on her phone, then verified both tables in the Table Editor) —
see "Migration history" further down.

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
  created_at timestamptz not null default now(),
  is_active boolean not null default true,  -- added Oct 10, FR-06 (deactivate without deleting); confirmed live same day
  id_type text, id_number text, proof_of_residency_path text  -- added Oct 10, FR-02 (upload proof of residency at registration)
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
    check (status in ('Submitted','Under review','Approved','Rejected','Ready for pickup','Released','Cancelled')),
    -- 'Cancelled' added Oct 10, FR-19 (resident cancels own pending request)
  decision_reason text, reviewed_by uuid FK -> profiles, decided_at timestamptz,
  is_for_minor boolean not null default false, minor_name text,
  signature_path text not null,  -- added Oct 6, BR-09
  released_to text,  -- added Oct 11, realism fix: who actually claimed the document on Released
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
  referred_to text,  -- added Oct 10, FR-23 (which office a 'Referred' report went to)
  reopen_reason text, reopened_at timestamptz,  -- added Oct 11, realism fix: resident disputes a 'Resolved' report
  submitted_at timestamptz not null default now()
)

-- added Oct 10, scope decision: add a real table rather than cut /feedback
-- and /admin/resident-feedback from the demo nav (see migrations/20261010_add_feedback.sql)
feedback (
  id uuid PK, resident_id uuid FK -> profiles not null,
  category text not null, subject text not null, message text not null,
  rating smallint not null check (rating between 1 and 5),
  status text not null default 'New' check (status in ('New','Reviewed')),
  reviewed_by uuid FK -> profiles,
  submitted_at timestamptz not null default now()
)

-- added Oct 10, scope decision: same call as feedback, for
-- /admin/transaction-history and the Payment Information section of
-- /admin/document-requests (see migrations/20261011_add_transactions.sql).
-- One row per document_request, auto-created by a trigger on insert
-- (handle_new_document_request()) — the frontend never inserts a row
-- directly, only updates it (recordPayment).
transactions (
  id uuid PK, document_request_id uuid FK -> document_requests (unique, not null),
  amount numeric(10,2) not null default 0,
  status text not null default 'Unpaid' check (status in ('No Fee','Unpaid','Paid','Refunded')),
  method text, receipt_number text, paid_at timestamptz,
  recorded_by uuid FK -> profiles,
  created_at timestamptz not null default now()
)
```

## Migration history

`feedback` and `transactions` (above) were added via
`supabase/migrations/20261010_add_feedback.sql` and
`20261011_add_transactions.sql` (see `supabase/migrations/README.md` for how
they're run — Jasmin applies these herself from her phone via the Supabase
SQL Editor, since she's device-limited this week). **Both migrations were
applied and confirmed live on Oct 10 2026** — Jasmin ran them via the SQL
Editor and verified both tables in the Table Editor. `/feedback`,
`/admin/resident-feedback`, and `/admin/transaction-history` should now work
end-to-end against real data.

`profiles.is_active` (FR-06, see below) was added via
`supabase/migrations/20261010_add_profiles_is_active.sql` and confirmed
applied the same day — Jasmin ran it from the borrowed laptop ("Success. No
rows returned."). `/admin/staff-accounts` (create/deactivate staff
accounts) is pending her live-browser verification, same as the FR-17 and
calendar-dropdown fixes from this same pass — none of the three have been
clicked through in a real browser yet (this sandbox can't reach the live
Supabase project or run a browser).

`auth.users` is Supabase-managed, not part of our own design;
`profiles.owner_id` is the connection point. A `handle_new_user()` trigger
auto-creates the `profiles` row on signup, same transaction as the
`auth.users` insert.

## Staff/admin sign-in is a separate page, not a separate session type

`/staff-login` (new) is a standalone sign-in form for staff/admin, not
linked from any public nav — reached only by URL. The homepage form at
`/` is resident-only now: each form rejects (and signs back out) a login
whose `profiles.role` doesn't match what that page is for, rather than
one shared form silently branching by role like before.

Underneath, there is still exactly one `profiles` table and one Supabase
Auth session — `admin` in admin-store.jsx is just `user` from
barangay-store.jsx when its role is staff/admin (see `STAFF_ROLES`
check). Splitting the sign-in into two pages doesn't change that, and
doesn't need to: the ask was for a separate page/form people type
credentials into, not a separate backend auth mechanism. There is still
no self-registration for staff/admin on this page or anywhere else —
FR-06 (below) already covers how those accounts are created, admin-only.

## FR-06: how admin-created staff accounts actually get created

There's no backend server, so there's no privileged place to call
`auth.admin.createUser()` with a service-role key. `/admin/staff-accounts`
(admin-only — see `admin-nav.jsx`'s `roles: ["admin"]`) instead:
1. Runs the normal `auth.signUp()` flow (same one residents use at
   `/register`) through a **second, isolated Supabase client**
   (`src/lib/supabaseProvisionClient.js`, `persistSession`/
   `autoRefreshToken` off) — never the shared `supabase` client the admin
   is signed in on. Using the admin's own client would briefly switch
   *their* session to the new user and fire `onAuthStateChange`, which
   `barangay-store.jsx` listens to and would momentarily null out `admin`,
   bouncing the admin back to `/` mid-creation (see `__root.jsx`'s
   `PortalGate`). This was worked out by tracing the existing session-sync
   code, not hit as a live bug.
2. `handle_new_user()` always creates the resulting profile as
   `role: 'resident'`; immediately after, on the admin's own (already
   privileged) client, `createStaffAccount()` in `admin-store.jsx`
   promotes that profile to `'staff'`/`'admin'`. No RLS change was needed
   for this — the existing "staff update verification" policy already lets
   staff/admin update any `profiles` row.
3. Deactivation is `profiles.is_active = false`, checked in both
   `login()` and the session-restore path (`syncSession()`) in
   `barangay-store.jsx` — it blocks sign-in, it doesn't delete the account.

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

## Current state

The reconnect (Auth → `document_requests` → `problem_reports` → staff/admin
views) is done. `feedback`/`transactions`, FR-06 (staff accounts),
FR-17 (public announcements) are live and built.

Oct 10 pass, closing the remaining open FR/BR items found in the Notion
Backlog audit:
- **FR-19** (resident cancels own pending request) — `cancelRequest()` in
  barangay-store.jsx + `supabase/migrations/20261010_add_fr19_cancel_request.sql`
  (adds `'Cancelled'` status + a narrow resident-only RLS policy).
  **Confirmed applied live Oct 10 2026** (Jasmin ran it via the SQL Editor —
  "Success. No rows returned."), so cancelling a request should now work
  end-to-end against real data.
- **BR-08 / FR-27** (guardian linking document for minor requests) — a
  required file upload when "filed on behalf of a minor" is checked in
  request-document.jsx, stored as its own `proofs` row tagged
  `proof_type: "Guardian Linking Document"` (no schema change — reuses the
  existing `proofs` table). Surfaced on the admin side too: the document
  request detail view in DocumentRequestsWorkspace.jsx now shows a
  "Filed on behalf of a minor" banner naming the minor, since `isForMinor`/
  `minorName` were already fetched but never actually rendered anywhere.
- **FR-20** (in-system status notification) — the `NotificationBell`
  component already existed in ResidentShell but was wired to a hardcoded
  `notifications: []` / no-op `markNotificationsRead` in admin-store.jsx.
  Replaced with real notifications derived from the resident's own
  `documents`/`reports` (already fetched for any signed-in user via RLS)
  on notable status changes; "read" state is tracked client-side via
  localStorage (no schema column for it — see the code comment for why).
- **FR-24** (password recovery) — `requestPasswordReset()` now calls real
  `supabase.auth.resetPasswordForEmail()`; new `/reset-password` route
  finishes the flow with `supabase.auth.updateUser({ password })`. No
  Edge Function needed — this is Supabase Auth's built-in recovery email.
- **FR-26** (admin dashboard) — was already substantially built (5 live
  metrics, recent activity feed, quick actions); added 2 more metrics
  (Unpaid Transactions, New Feedback) so it reflects `feedback`/
  `transactions` too.
- **FR-25** (email notifications) — initially scoped out (see below), then
  **built on Oct 10 via a different approach** once Jasmin asked for it
  specifically, rather than left scoped out. Original reasoning still
  holds for the originally-considered approach: a Supabase Edge Function +
  a provider like Resend/SendGrid needs a secret API key and a real
  `supabase functions deploy` from the CLI — not a SQL-Editor paste, and
  risky to ship untested this close to the deadline. Built instead with
  **EmailJS** (`@emailjs/browser`), which sends email directly from the
  browser — no server, no Edge Function, no secret key — so it fits the
  existing no-backend-server architecture instead of fighting it:
  - `src/lib/email-notifications.js` (new) — `sendStatusEmail()` wraps
    `emailjs.send()`; reads `VITE_EMAILJS_SERVICE_ID`/`TEMPLATE_ID`/
    `PUBLIC_KEY` from env. If any are unset, it logs one console warning
    and no-ops rather than throwing — nothing else breaks while this is
    being configured. Also exports `documentStatusEmail()`,
    `reportStatusEmail()`, `verificationStatusEmail()` — small helpers
    that build the subject/message text for each of the three places
    below.
  - `admin-store.jsx` — `updateDocument()`, `updateReport()`, and
    `updateResident()` each call `sendStatusEmail()` right after a status
    change is saved and logged, alongside the existing FR-20 in-system
    notification (one event, two notification channels, not a
    replacement). The call isn't awaited into the main flow — a failed or
    unconfigured send never blocks the status update itself.
  - `.env.example` — documents the three new env vars and what they're
    for.
  - **EmailJS account created, Oct 10 (Jasmin)** — Service ID
    `service_4yyzjsg`, Template ID `template_wqu14pn`, Public Key
    `Tsyno4aF80qevE53B`, dropped into a local `.env`. **Not yet confirmed:**
    whether the EmailJS template actually uses the exact variable names
    the code sends — `{{to_email}}`, `{{to_name}}`, `{{subject}}`,
    `{{message}}` — if the template body uses different placeholder
    names, emails will send but arrive blank/wrong; check the template in
    the EmailJS dashboard against those four names. Also still needed:
    **these same three values added as environment variables on wherever
    this app is actually deployed/published** (Vercel/Cloudflare/Lovable
    publish settings, same place `VITE_SUPABASE_URL` already lives) —
    this sandbox's local `.env` only affects local dev, not the live
    site. Until the live deploy has them too, FR-20's in-system
    notification still works regardless; email just won't send on the
    live site yet.
  - **Known trade-off, accepted for a class demo:** EmailJS's "public
    key" is meant to be shipped in client code the same way Supabase's
    anon key already is — but it does mean the send call is technically
    callable from anyone's browser devtools, not just from a real status
    change. Same general trust model as the rest of this no-backend-server
    app; not worth a real backend just to close that gap before Oct 13.

  Removed the orphaned `simulateEmail` stub (admin-store.jsx) that nothing
  actually called, as part of this same pass.

Also fixed while touching the admin nav for this: `admin-nav.jsx`'s
status-filter sidebar links for Document Requests, Problem Reports,
Resident Verification, and Announcements used display labels that didn't
match the real DB enum values (e.g. "Pending"/"Under Review"/"Ready for
Pickup" vs. the real "Submitted"/"Under review"/"Ready for pickup") — most
of those filters silently returned an empty list when clicked. Fixed to
the real enums; dead options with no backing data at all ("Additional
Information Required", "Draft") were removed rather than implemented,
since neither corresponds to an actual stored state.

None of the above has been verified in a live browser yet (same sandbox
limitation as the rest of this file) — flag these to Hans alongside the
earlier FR-06/FR-17/calendar items for the live-testing pass.

## Staff/admin sign-in is a separate page, not a separate session type

Jasmin clarified FR-02/FR-03 intent: staff/admin must sign in on a page that
isn't publicly linked from the resident-facing site — hidden by omission
from nav, not secret (reachable by direct URL). This did **not** need a
second auth/session mechanism, since the architecture already has only one
`profiles` table and one Supabase Auth session; `admin` in admin-store.jsx
is just `user` filtered by role (`STAFF_ROLES.includes(user.role)`).

- `/staff-login` (new route) — same `login()` call as the resident form,
  but rejects (logs back out + shows an error) if the authenticated
  profile's role isn't `staff`/`admin`. Has a `robots: noindex, nofollow`
  meta tag and is linked from nowhere in the public nav.
- `/` (resident login, `index.jsx`) — now does the mirror check: if the
  authenticated profile *is* staff/admin, it logs them back out with "This
  sign-in is for residents only." instead of routing them into `/admin`.

So there are still two routes, one `login()` function, and one session —
only the UI/routing layer split, which is all this requirement actually
asked for.

## FR-13: certificate PDF generation (found missing, then built)

Re-checking the FR list against Jasmin's exact canonical wording (not the
paraphrased Notion titles) turned up a real gap: a `certificates` row was
being created when staff marked a request "Ready for pickup", but no PDF
was ever generated — `pdf_path` was always left null, and `pdf-lib` sat in
package.json unused. Fixed, fully client-side (fits the no-backend-server
constraint):
- `src/lib/certificate-pdf.js` (new) — `buildCertificatePdf()` builds the
  actual PDF with `pdf-lib`: reference number, applicant, minor banner
  when `isForMinor`, address, purpose, issue/valid-until dates, prepared-by,
  and the BR-06 disclaimer line ("not valid without the signature of the
  Punong Barangay and the official barangay dry seal").
- `src/lib/storage.js` — `uploadPdfBytes()` uploads the generated bytes to
  the `certificates` bucket at `${residentOwnerId}/certificate.pdf`
  (`upsert: true` so re-issuing overwrites rather than duplicating).
- `admin-store.jsx`'s `updateDocument()` — on transition to "Ready for
  pickup", generates the PDF (wrapped in try/catch so a PDF failure doesn't
  block the status update itself), uploads it, and records `pdf_path` on
  the `certificates` insert. `toDocument()` now also resolves a signed
  `certificateUrl` (reads `certificates(pdf_path)`, same 1:1-relation
  array-or-object shape as everywhere else).
- `barangay-store.jsx`'s `toRequest()` — same `certificateUrl` resolution
  for the resident's own view; this made it `async`, so all three call
  sites (`fetchMyRequests`, `addRequest`, `cancelRequest`) now `await` it.
- `DocumentRequestsWorkspace.jsx` (admin) and `my-requests.jsx` (resident)
  both show a "View / Download Certificate (PDF)" link once `certificateUrl`
  resolves, for "Ready for pickup" and "Released" requests; a short
  "being prepared" message otherwise.

Not yet verified in a live browser (same sandbox limitation). Flag to Hans
alongside the rest.

## FR-07: admin document-type management (found missing, then built)

Same exact-wording re-check found that FR-07 ("administrator shall allow...
defining document types... including required proofs, validity period,
and fee") had no admin-side UI at all — `document_types` was only ever
read from (by the resident-facing `request-document.jsx`); there was no
`/admin/document-types` route or equivalent. Built this pass, admin-only
(same gate as Staff Accounts — `roles: ["admin"]` in `admin-nav.jsx`):
- `supabase/migrations/20261010_add_document_types_admin_rls.sql` — adds
  admin-only insert/update RLS policies on `document_types` (it already
  had a resident-read policy from the original dashboard setup; this adds
  exactly the write policies that were missing, nothing else).
- `admin-store.jsx` — `documentTypes` state + `fetchDocumentTypes()`
  (admin-only, same `useEffect` gate as `fetchStaffAccounts`),
  `createDocumentType()` / `updateDocumentType()` (both coerce
  fee/validityDays/minimumResidencyMonths from form strings to numbers,
  and surface a friendly message on the unique-name constraint).
- `src/routes/admin.document-types.jsx` + `src/components/DocumentTypesPage.jsx`
  (new) — a table of existing types with inline edit, plus a form to add
  new ones; follows `StaffAccountsPage.jsx`'s layout.
- `admin-nav.jsx` — new "Document Types" entry, admin-only.

No delete/archive — `document_types` has no soft-delete column and
existing `document_requests` rows FK to it, so removing a type isn't in
scope here; only create and edit. **`20261010_add_document_types_admin_rls.sql`
confirmed applied live Oct 10 2026** (Jasmin ran it via the SQL Editor —
"Success. No rows returned."), so admin create/edit on `/admin/document-types`
should now work end-to-end against real data. Still not yet verified in a
live browser (same sandbox limitation as the rest of this file) — flag to
Hans alongside the rest.

## FR-11, FR-21, FR-09/BR-02/03/04, BR-05: four more gaps found re-checking exact wording, all built

Continuing the exact-wording re-check (after FR-13/FR-07):
- **FR-11** ("show staff a queue of pending requests, oldest first") —
  `fetchDocuments()` orders `submitted_at` descending everywhere (so the
  rest of the UI sees newest activity first), and nothing re-sorted the
  pending view. `DocumentRequestsWorkspace.jsx`'s `filtered` now reverses
  the (already-ordered) list specifically when the status filter is
  `"Submitted"` or `"Under review"` (`PENDING_QUEUE_STATUSES`) — oldest
  first for the actual pending queue, every other status filter unchanged.
- **FR-21** ("allow staff to record the fee paid and the official receipt
  number") — `recordPayment()` was auto-generating a fake `OR-######`
  receipt number and hardcoding `method: "Cash"` instead of letting staff
  enter the real ones. Now takes `{ method, receiptNumber, amount }`;
  `receiptNumber` is required on a "Paid" transition (returns
  `{ ok: false, error }` otherwise). `TransactionHistoryPage` (AdminPages.jsx)
  now shows amount/method/receipt inputs in the "Mark as Paid" confirmation
  instead of just a confirm button.
- **FR-09 / BR-02 / BR-03 / BR-04** (reject a submission when required
  proofs are missing, an eligibility rule isn't met, or the same type is
  already pending) — none of these were checked before insert in
  `request-document.jsx`; proofs were labeled "optional" even when
  `document_types.required_proofs` was non-empty, there was no residency-
  eligibility check against `document_types.minimum_residency_months`
  (BR-02's "resided... at least six months", generalized), and an
  already-pending request would only have surfaced as a raw Postgres
  unique-violation message, not a stated reason. `submit()` now checks all
  three before calling `addRequest()`.
- **BR-05** ("a rejected verification or request must state a reason") —
  document request rejection already required a reason
  (`DocumentRequestsWorkspace.jsx`'s `confirmReject`); resident-verification
  rejection (`ResidentVerificationPage`'s `decide("Rejected")`) didn't.
  Now requires non-empty Admin Remarks first, matching the same pattern.

All four lint/build clean. Not yet verified in a live browser (same
sandbox limitation as the rest of this file).

## FR-02: proof-of-residency upload — found NOT built, then built (Oct 10)

Re-checking FR-02 ("allow a registered resident to upload proof of
residency... and submit it for verification") against the exact wording
first found it was never actually built:

- `register.jsx`'s Step 3 ("Valid ID") only collected an ID **type and
  number as two text fields** (`idType`, `idNumber`) — no file/image
  upload existed anywhere in registration.
- Worse: `register()` in `barangay-store.jsx` didn't even send that typed
  ID type/number to Supabase at all — it was collected in the form and
  then silently dropped, never persisted.
- `ResidentVerificationPage` (AdminPages.jsx) explicitly said, in the UI
  itself: *"Valid ID and proof of residency are checked in person at the
  Barangay 902 office before an account is registered — the portal does
  not collect or store ID images,"* with a mock, data-free preview card.

This was initially flagged to Jasmin rather than silently fixed, since it
was a bigger/more disruptive change than the other gaps found that day and
reversed UI copy that read as a deliberate design choice. Jasmin confirmed
(Oct 10) to build it for real. Built as:

- `register.jsx` Step 3 — added a required file input (`proofFile`,
  image or PDF) alongside the existing ID type/number fields, with
  validation and a summary row on the review step.
- `barangay-store.jsx`'s `register()` — after `auth.signUp()`, while the
  session returned by signUp is still live (before the existing
  sign-out-the-new-account step), uploads the file via `uploadFile()` to
  the new `residency-proofs` bucket at `${auth uid}/...`, then updates the
  just-created `profiles` row with `id_type`, `id_number`, and
  `proof_of_residency_path`. Wrapped in try/catch so a storage hiccup
  doesn't block account creation itself — the account still needs to
  exist so staff can follow up. **Caveat, not yet confirmed either way:**
  this only works if Supabase Auth's "Confirm email" setting is off, so
  `signUp()` returns a session immediately — if it's on, there's no
  authenticated client available yet to upload with, and this upload
  would need to move to a one-time step after the resident's first
  sign-in instead. Not checked in the dashboard yet; flag to Hans.
- `supabase/migrations/20261010_add_fr02_residency_proof.sql` — adds
  `profiles.id_type`/`id_number`/`proof_of_residency_path`, a narrow
  resident-self-update RLS policy on `profiles` (row-level only, same
  frontend-trust-boundary caveat as the FR-19 cancel policy), the private
  `residency-proofs` Storage bucket, and its RLS (resident reads/writes
  only their own `${auth.uid()}/...` path; staff/admin read all).
- `admin-store.jsx`'s `toResident()` — now resolves `idType`, `idNumber`,
  and a signed `proofUrl` for the uploaded file (same signed-URL pattern
  as everywhere else); `fetchResidents()` is now `async`/`Promise.all`
  to match.
- `AdminPages.jsx`'s `ResidentVerificationPage` — replaced the mock
  "checked in person" copy with the real ID type/number and a "View
  uploaded proof of residency" link (signed URL, opens in a new tab); for
  any account that predates this (no file on record), shows a plain note
  that it wasn't collected and suggests an in-person check instead of
  claiming the system never does this.

**`20261010_add_fr02_residency_proof.sql` confirmed applied live Oct 10
2026**, and Supabase Auth's "Confirm email" setting has been turned off
(Jasmin, same day) — the Confirm-email caveat above no longer applies, the
upload-at-registration path is live, and FR-02 should now work end-to-end
against real data. Still not verified in a live browser (same sandbox
limitation as the rest of this file) — flag to Hans alongside the rest.

When embedding `profiles` from a table with more than one FK to it (e.g.
`document_requests.resident_id` and `.reviewed_by`), disambiguate the
PostgREST hint with the **column name**, not a guessed constraint name:
`resident:profiles!resident_id(...)`. A constraint-name hint
(`profiles!document_requests_resident_id_fkey(...)`) also works but assumes
Postgres's default naming, which isn't worth the risk when the column-name
form is equally valid and always correct.

## FR-01, FR-16, FR-23, NFR-11: four more gaps found by an independent audit, all built

After the FR-02 pass, had a fresh audit (not involved in building anything
above) re-check everything not yet re-verified against the exact wording.
It found four more real gaps, now fixed:

- **FR-01** ("register with... date residing in the barangay... and shall
  record the person's acceptance of a data privacy notice") — neither
  existed. `register.jsx` now has a required "Date You Started Residing
  Here" field (Step 2) and a required Data Privacy Notice checkbox
  (Step 4). `barangay-store.jsx`'s `register()` now sends the real typed
  date as `resident_since` instead of hardcoding `null`. **Follow-on
  fix, since BR-02's 6-month eligibility rule reads this same column:**
  this date is self-reported at signup, before any staff review, so
  `ResidentVerificationPage` now shows it as an editable field ("Resident
  Since (as typed at registration — confirm or correct against barangay
  records before approving)") that staff can correct before approving —
  same review moment as checking the uploaded proof of residency, so a
  resident can't just claim "6 months ago" to unlock a Certificate of
  Residency instantly. `updateResident()` in admin-store.jsx only
  auto-stamps today's date as a last-resort fallback now, not as the
  default. **Follow-up closed Oct 10:** `register()` now also writes a
  real timestamp to `profiles.privacy_consent_at` (previously unused)
  alongside the FR-02 proof upload, so privacy-notice acceptance is
  actually recorded with a *when*, not just gated by the checkbox.
- **FR-16** ("create, edit, and publish announcements") — only create
  existed; there was no way to edit a published announcement.
  `admin-store.jsx` gains `updateAnnouncement()`; `AnnouncementsPage`
  (AdminPages.jsx) now has an "Edit" button per announcement that reopens
  the same form pre-filled.
- **FR-23** ("update a problem report's status and refer it to another
  office") — staff could set status to "Referred," but nothing captured
  *which* office — only a generic internal remarks field. Added
  `problem_reports.referred_to` (new migration,
  `20261010_add_fr23_referred_to.sql`) and a required "Referred to office"
  field in `ProblemReportDetail.jsx`, shown only when status is
  "Referred"; surfaced in the case outcome banner and in the resident-side
  mapper (`barangay-store.jsx`'s `toReport()`).
- **NFR-11** ("the business rules... BR-02 to BR-05... shall have
  automated tests that pass before the demonstration") — there was no
  test framework and zero test files in the repo at all. Added `vitest`
  (`npm test`, config in `vitest.config.js` — plain Node environment, no
  jsdom needed since these are pure-function tests). Pulled the BR-02
  (residency eligibility), BR-03 (required proofs), BR-04 (duplicate
  pending request), and BR-05 (rejection must state a reason) checks out
  of their three separate inline implementations
  (`request-document.jsx`, `DocumentRequestsWorkspace.jsx`,
  `ResidentVerificationPage`) into one shared, tested module,
  `src/lib/business-rules.js` — the UI components now call these instead
  of re-implementing the checks, so the 19 tests in
  `business-rules.test.js` cover the actual logic that runs, not a
  parallel copy of it. All 19 pass (`npm test`).

**`20261010_add_fr23_referred_to.sql` still needs to be run** by Jasmin
via the SQL Editor before the "referred to office" field works against
real data — the rest of this pass (FR-01, FR-16, NFR-11) needed no schema
changes. Not yet verified in a live browser (same sandbox limitation as
the rest of this file).

## Realism pass: resident reopen for "Resolved" reports; claimant capture on "Released" documents

Jasmin asked whether status-tracking actually reflects real-world process
— using "Resolved" on a problem report as the concrete worry: how does the
system know a resolution is real, and does it just trust staff's word?

**The answer kept, not changed:** a tracking system has no sensor for
real-world physical state (whether the garbage was actually cleared) —
every real civic-tech system (NYC 311, SeeClickFix, DILG BIMS) relies on
staff self-attestation for exactly this kind of status, and that's already
backed by the app's existing "written rationale required" pattern (a
Resolved/Closed status already requires a non-empty remark, see
`ProblemReportDetail.jsx`). That part isn't a gap.

**The actual gap, now closed:** there was no resident-side check on that
attestation. Built the standard real-world mitigation — ticket reopening:

- **`problem_reports.reopen_reason`/`reopened_at`** (new columns) + a
  narrow resident-self-update RLS policy, same shape as FR-19's
  cancel-request policy — a resident can flip their own report from
  `'Resolved'` back to `'In Progress'`, and only together with a reason;
  `'Closed'` is deliberately NOT reopenable this way, since Closed means
  the case is fully done (e.g. after being Referred elsewhere), not "staff
  says it's fixed." See
  `supabase/migrations/20261011_add_reopen_and_claimant.sql`.
- `barangay-store.jsx` gains `reopenReport(reportId, reason)`, mirroring
  `cancelRequest()`'s shape exactly.
- `my-reports.jsx` shows a "This isn't actually resolved" action with a
  required reason textarea, only on reports currently `'Resolved'`.
  Reopening puts it back at `'In Progress'`, which naturally re-surfaces it
  in staff's existing active queue — deliberately not adding a separate
  audit_log entry or email notification for this action (scope
  containment; the status flip itself is the signal staff already watch).

Second, smaller gap found the same pass: marking a document request
`'Released'` was a single click with nothing captured — unlike every
other closing action in the app (rejecting a request requires a reason,
marking a transaction Paid requires a real receipt number). Fixed:

- **`document_requests.released_to`** (new column, same migration) — no
  RLS change needed, staff/admin already have full update access.
- `DocumentRequestsWorkspace.jsx`'s "Mark as Released" now opens a
  confirm dialog requiring a typed claimant name before the status
  change goes through, mirroring the existing "Mark as Paid" dialog
  pattern in `TransactionHistoryPage`. `admin-store.jsx`'s
  `updateDocument()` takes `releasedTo` alongside `status`/`remarks`.
- Surfaced read-only on both sides once released: the admin detail view's
  "closed" banner and the resident's `my-requests.jsx` card.

**`20261011_add_reopen_and_claimant.sql` still needs to be run** by
Jasmin via the SQL Editor before either of these works against real
data. Not yet verified in a live browser (same sandbox limitation as the
rest of this file).

## Where the rest of the context lives

This file covers code-level ground truth. Project management — why
decisions were made, open questions, sprint status, the full Decision Log —
lives in the team's Notion hub ("CCSFEN1L | DevCore Hub"), not here. For
anything beyond "what does the code/schema look like," that's the source of
truth, not this file's memory.
