-- Persist admin-selected result card template and seasonal theme.
begin;

alter table public.admin_portal
  add column if not exists result_template text not null default 'heritage',
  add column if not exists result_season text not null default 'christmas';

commit;
