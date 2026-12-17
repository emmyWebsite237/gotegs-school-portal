-- Add Government, Financial Accounting, and Commerce columns to SSS results.
-- Non-destructive: adds nullable numeric columns only.

begin;

alter table public.sss_students
  add column if not exists govt_mtt numeric,
  add column if not exists govt_exam numeric,
  add column if not exists finacc_mtt numeric,
  add column if not exists finacc_exam numeric,
  add column if not exists comme_mtt numeric,
  add column if not exists comme_exam numeric;

commit;
