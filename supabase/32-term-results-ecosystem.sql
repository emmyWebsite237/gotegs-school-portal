-- Dedicated Results Broadsheet & Multi-Term Ecosystem schema.
-- Non-destructive: retains all existing columns and marks in jss_students & sss_students.

begin;

alter table public.admin_portal
  add column if not exists active_term text not null default 'First Term';

update public.admin_portal
set active_term = 'First Term'
where active_term is null or trim(active_term) = '';

create table if not exists public.student_term_results (
  id bigserial primary key,
  section text not null check (section in ('jss_students', 'sss_students')),
  student_ref bigint not null,
  student_id text not null,
  school_year text not null,
  term text not null check (term in ('First Term', 'Second Term', 'Third Term')),
  scores jsonb not null default '{}'::jsonb,
  opened numeric,
  present numeric,
  teacher_remark text,
  principal_remark text,
  updated_at timestamptz not null default now(),
  unique (section, student_ref, school_year, term)
);

create index if not exists student_term_results_lookup_idx
  on public.student_term_results (section, school_year, term, student_ref);

alter table public.student_term_results enable row level security;

commit;
