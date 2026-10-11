# Migrations

This project's schema lives in the Supabase dashboard, not in migration
history (see CLAUDE.md). These `.sql` files are one-off scripts for schema
changes the team decided on — run them manually, in filename order, through
the Supabase dashboard's SQL Editor (works fine from a phone browser):

1. Open your project at supabase.com → **SQL Editor** → **New query**.
2. Paste the full contents of the file.
3. Run it.
4. Repeat for the next file, in order (the filenames are dated so the order
   is obvious).

After running a migration here, update `CLAUDE.md`'s schema section to
match (or ask Claude to) so the documented schema stays the source of
truth.

| File | Adds |
|---|---|
| `20261010_add_feedback.sql` | `feedback` table + RLS |
| `20261010_add_profiles_is_active.sql` | `profiles.is_active` column (FR-06 deactivation) |
| `20261011_add_transactions.sql` | `transactions` table + RLS + auto-create trigger |
| `20261010_add_fr19_cancel_request.sql` | `document_requests.status` gains `'Cancelled'`; resident-cancel RLS policy (FR-19) |
| `20261010_add_document_types_admin_rls.sql` | Admin-only insert/update RLS policies on `document_types` (FR-07) |
| `20261010_add_fr02_residency_proof.sql` | `profiles.id_type`/`id_number`/`proof_of_residency_path` columns, resident self-update RLS policy, `residency-proofs` Storage bucket + RLS (FR-02) |
| `20261010_add_fr23_referred_to.sql` | `problem_reports.referred_to` column (FR-23) |
| `20261011_add_reopen_and_claimant.sql` | `problem_reports.reopen_reason`/`reopened_at` + resident-reopen RLS; `document_requests.released_to` column |
