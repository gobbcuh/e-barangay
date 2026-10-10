-- FR-19: "Resident cancels own pending request."
--
-- Adds a `Cancelled` status to document_requests and a narrow RLS policy
-- letting a resident flip their own request to that status, but only while
-- it's still pending (before staff has started acting on it). Once staff
-- moves it to 'Approved'/'Rejected'/'Ready for pickup'/'Released', the
-- resident can no longer touch it — the USING clause enforces that by only
-- matching rows that are still 'Submitted' or 'Under review'.
--
-- RLS doesn't do column-level restriction, so this policy alone can't stop
-- a resident from sending some other column change in the same UPDATE —
-- the frontend (barangay-store.jsx's cancelRequest) only ever sends
-- { status: 'Cancelled' }, same trust boundary already relied on for every
-- other resident-side write in this codebase (see CLAUDE.md's RLS pattern
-- note). WITH CHECK still pins the *resulting* status to 'Cancelled' so a
-- resident can't use this policy to set any other status value.

alter table document_requests drop constraint if exists document_requests_status_check;
alter table document_requests add constraint document_requests_status_check
  check (status in ('Submitted', 'Under review', 'Approved', 'Rejected', 'Ready for pickup', 'Released', 'Cancelled'));

create policy "residents cancel own pending request"
  on document_requests for update
  using (
    resident_id in (select id from profiles where owner_id = auth.uid())
    and status in ('Submitted', 'Under review')
  )
  with check (
    resident_id in (select id from profiles where owner_id = auth.uid())
    and status = 'Cancelled'
  );
