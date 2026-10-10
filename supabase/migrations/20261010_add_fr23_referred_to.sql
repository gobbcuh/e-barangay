-- FR-23: "allow staff to update a problem report's status and refer it to
-- another office." Staff could already set status to 'Referred', but
-- there was no field naming which office it was referred to — only the
-- generic internal `remarks` column, so "refer to another office" wasn't
-- actually capturing the one piece of information that makes it a
-- referral (which office). Adds that as its own column rather than
-- overloading `remarks`.

alter table problem_reports add column if not exists referred_to text;
