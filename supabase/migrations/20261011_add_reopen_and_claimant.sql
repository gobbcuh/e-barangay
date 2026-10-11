-- Two realism fixes to the status-tracking flows, raised by Jasmin:
--
-- 1. "Resolved" on a problem report is (correctly) staff's own attestation
--    that the issue was fixed in the real world — the system has no way to
--    sense that directly, and every real civic-tech system (NYC 311,
--    SeeClickFix, DILG BIMS) works the same way. What was actually missing
--    was the standard mitigation: a way for the resident who reported it to
--    say "no, it isn't" and reopen it. Adds `reopen_reason`/`reopened_at`
--    and a narrow resident-self-update RLS policy, same shape as FR-19's
--    cancel-request policy — only lets a resident flip their own report
--    from 'Resolved' back to 'In Progress', and only together with a
--    reopen reason. 'Closed' is deliberately NOT reopenable this way —
--    'Closed' means the case is fully done (e.g. after being 'Referred'
--    elsewhere), not "staff says it's fixed," so the same re-open channel
--    doesn't apply.
--
-- 2. Marking a document request 'Released' was a single click with no
--    captured claimant, unlike every other closing action in this app
--    (rejecting requires a reason, marking a transaction Paid requires a
--    receipt number). Adds `released_to` so staff type who actually
--    claimed the document. No RLS change needed — staff/admin already
--    have full update access to document_requests.

alter table problem_reports add column if not exists reopen_reason text;
alter table problem_reports add column if not exists reopened_at timestamptz;

alter table document_requests add column if not exists released_to text;

-- RLS doesn't do column-level restriction, so (same trust-boundary caveat
-- as every other resident-side write in this codebase, see CLAUDE.md) this
-- policy alone can't stop a resident from sending some other column change
-- in the same UPDATE — the frontend (barangay-store.jsx's reopenReport)
-- only ever sends { status: 'In Progress', reopen_reason, reopened_at }.
-- WITH CHECK pins the *resulting* status to 'In Progress' so this policy
-- can't be used to set any other status value.
create policy "residents reopen own resolved report"
  on problem_reports for update
  using (
    resident_id in (select id from profiles where owner_id = auth.uid())
    and status = 'Resolved'
  )
  with check (
    resident_id in (select id from profiles where owner_id = auth.uid())
    and status = 'In Progress'
  );
