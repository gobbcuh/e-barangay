-- Team testing turned up a real gap: the Announcements composer only ever
-- accepted plain text, with no way to attach a file (a flyer image, a PDF
-- advisory, etc.) to a published announcement.
--
-- Unlike every other Storage bucket in this app (signatures, proofs,
-- photos, certificates, residency-proofs — all private resident records,
-- see CLAUDE.md "File handling"), announcement attachments are meant for
-- everyone, including unauthenticated visitors on the public
-- /announcements page and the homepage preview. So this bucket is public
-- (public = true) rather than private + signed URLs: there is no resident
-- data in it, same trust level as the announcement text itself.

alter table announcements add column if not exists attachment_path text;
alter table announcements add column if not exists attachment_name text;

insert into storage.buckets (id, name, public)
values ('announcement-attachments', 'announcement-attachments', true)
on conflict (id) do nothing;

-- Only staff/admin can create/edit announcements (same actors who already
-- write to the announcements table itself), so only they can
-- upload/replace/remove attachment files. Public read doesn't need a
-- storage.objects SELECT policy — a public bucket serves objects via its
-- public URL without an RLS check.
create policy "staff/admin manage announcement attachments"
  on storage.objects for all
  using (
    bucket_id = 'announcement-attachments'
    and exists (
      select 1 from profiles p
      where p.owner_id = auth.uid() and p.role in ('staff', 'admin')
    )
  )
  with check (
    bucket_id = 'announcement-attachments'
    and exists (
      select 1 from profiles p
      where p.owner_id = auth.uid() and p.role in ('staff', 'admin')
    )
  );
