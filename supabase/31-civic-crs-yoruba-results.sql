-- Ensure JSS Civic Education, JSS C.R.S, and JSS/SSS Yoruba columns exist for result uploads.
-- Non-destructive: only adds missing nullable numeric score columns and refreshes ordered views.

begin;

alter table public.jss_students
  add column if not exists civic_mtt numeric,
  add column if not exists civic_exam numeric,
  add column if not exists crs_mtt numeric,
  add column if not exists crs_exam numeric,
  add column if not exists yoruba_mtt numeric,
  add column if not exists yoruba_exam numeric;

alter table public.sss_students
  add column if not exists yoruba_mtt numeric,
  add column if not exists yoruba_exam numeric;

commit;
