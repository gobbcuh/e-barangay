-- Adds the `transactions` table (FR/UI: /admin/transaction-history, and the
-- Payment Information section of /admin/document-requests).
--
-- Decision (Oct 10, 2026): same call as feedback.sql — add a real table
-- instead of cutting this screen. One transaction per document request,
-- same shape as `certificates` (unique FK to document_requests), per
-- CLAUDE.md's existing pattern for per-request records.
--
-- A trigger auto-creates the transaction row the moment a document_request
-- is inserted (mirrors the handle_new_user() pattern in CLAUDE.md), so the
-- frontend never has to remember to create one — it just reads/updates it.
-- Fee amount and "No Fee" vs "Unpaid" starting status are derived from
-- document_types.fee at request time.

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  document_request_id uuid not null unique references document_requests(id),
  amount numeric(10, 2) not null default 0,
  status text not null default 'Unpaid'
    check (status in ('No Fee', 'Unpaid', 'Paid', 'Refunded')),
  method text,
  receipt_number text,
  paid_at timestamptz,
  recorded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

alter table transactions enable row level security;

create or replace function handle_new_document_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  doc_fee numeric(10, 2);
begin
  select fee into doc_fee from document_types where id = new.document_type_id;
  insert into transactions (document_request_id, amount, status)
  values (
    new.id,
    coalesce(doc_fee, 0),
    case when coalesce(doc_fee, 0) = 0 then 'No Fee' else 'Unpaid' end
  );
  return new;
end;
$$;

drop trigger if exists on_document_request_created on document_requests;
create trigger on_document_request_created
  after insert on document_requests
  for each row execute function handle_new_document_request();

-- RLS: residents read their own transactions (via the document_request they
-- own); staff/admin read/update all. Nobody but staff/admin writes directly
-- — residents never insert/update transactions themselves, the trigger and
-- staff actions (recordPayment) are the only writers.

create policy "residents read own transactions"
  on transactions for select
  using (
    document_request_id in (
      select dr.id from document_requests dr
      join profiles p on p.id = dr.resident_id
      where p.owner_id = auth.uid()
    )
  );

create policy "staff read all transactions"
  on transactions for select
  using (
    exists (
      select 1 from profiles p
      where p.owner_id = auth.uid() and p.role in ('staff', 'admin')
    )
  );

create policy "staff update all transactions"
  on transactions for update
  using (
    exists (
      select 1 from profiles p
      where p.owner_id = auth.uid() and p.role in ('staff', 'admin')
    )
  );
