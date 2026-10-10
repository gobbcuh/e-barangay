-- FR-07: "The administrator shall allow... defining document types...
-- including required proofs, validity period, and fee." document_types
-- already exists (residents already read it in request-document.jsx), but
-- it was created directly in the Supabase dashboard before this
-- migrations/ folder existed, so its RLS is not tracked here and — per the
-- grep in CLAUDE.md's FR-07 note — nothing on the admin side has ever
-- inserted or updated a row, so there was never a reason to add write
-- policies for it. This adds exactly those, admin-only (not staff), to
-- match FR-06's "administrator" wording and the Staff Accounts page's
-- existing admin-only precedent.
--
-- Does NOT touch the existing select policy that lets residents read
-- document_types for the request-document.jsx dropdown — this only adds
-- insert/update for admins.

create policy "admin insert document types"
  on document_types for insert
  with check (
    exists (
      select 1 from profiles p
      where p.owner_id = auth.uid() and p.role = 'admin'
    )
  );

create policy "admin update document types"
  on document_types for update
  using (
    exists (
      select 1 from profiles p
      where p.owner_id = auth.uid() and p.role = 'admin'
    )
  );
