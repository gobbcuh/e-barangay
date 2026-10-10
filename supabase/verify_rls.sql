-- READ-ONLY verification script — does not change anything.
--
-- Several requirements (FR-04, FR-15, BR-07, NFR-04) depend on database
-- permission rules (Row Level Security / RLS policies) that were set up
-- directly in the Supabase dashboard when this project started — they're
-- not in any .sql file in this repo's migrations folder, so Claude can't
-- see them from the code alone. Run this once in the SQL Editor and paste
-- the result back so they can actually be checked against what CLAUDE.md
-- says should be there, instead of just assumed.

select
  tablename,
  policyname,
  cmd as applies_to,      -- select / insert / update / delete
  qual as using_clause,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles', 'document_requests', 'problem_reports', 'audit_log', 'announcements')
order by tablename, cmd;

-- Also worth checking: is RLS actually turned ON for these tables at all?
-- (a table with no RLS enabled ignores every policy above and is wide open)
select relname as tablename, relrowsecurity as rls_enabled
from pg_class
where relname in ('profiles', 'document_requests', 'problem_reports', 'audit_log', 'announcements');
