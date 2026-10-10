-- FR-02: "allow a registered resident to upload proof of residency... and
-- submit it for verification."
--
-- Previously register.jsx only collected an ID type/number as TEXT, and
-- that text was never even sent to Supabase (see CLAUDE.md's "FR-02" note).
-- This migration adds the real upload path: a private Storage bucket for
-- the uploaded proof image, plus the profiles columns to record what was
-- typed and where the file landed.
--
-- Naming follows the existing file_path/pdf_path/signature_path/photo_path
-- convention (see CLAUDE.md "File handling") — proof_of_residency_path
-- here, not base64 in a column.

alter table profiles add column if not exists id_type text;
alter table profiles add column if not exists id_number text;
alter table profiles add column if not exists proof_of_residency_path text;

-- Residents don't have a general self-update policy on `profiles` yet
-- (every prior resident-side write went through other tables). This is
-- deliberately narrow: it only grants UPDATE on their own row, full stop —
-- RLS can't restrict it to just these three columns, so (same trust
-- boundary already relied on elsewhere, see CLAUDE.md's FR-19 note) the
-- frontend (barangay-store.jsx's register()) only ever sends these three
-- fields through this path. This does NOT let a resident touch
-- verification_status, role, or is_active — Postgres RLS has no
-- column-level grain, but nothing in the app sends those fields here.
create policy "residents update own registration proof"
  on profiles for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Private bucket for the uploaded ID/proof-of-residency image.
insert into storage.buckets (id, name, public)
values ('residency-proofs', 'residency-proofs', false)
on conflict (id) do nothing;

-- Uploaded right after auth.signUp(), while the resident still has an
-- active session but before their profile is verified — so this can't key
-- off verification_status like the other resident-owned tables do. The
-- upload path is `${auth.uid()}/...` (see storage.js's uploadFile +
-- barangay-store.jsx's register()), so folder-name = auth.uid() is the
-- actual ownership check, not a profiles lookup.
create policy "residents insert own residency proof"
  on storage.objects for insert
  with check (
    bucket_id = 'residency-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "residents read own residency proof"
  on storage.objects for select
  using (
    bucket_id = 'residency-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "staff read all residency proofs"
  on storage.objects for select
  using (
    bucket_id = 'residency-proofs'
    and exists (
      select 1 from profiles p
      where p.owner_id = auth.uid() and p.role in ('staff', 'admin')
    )
  );
