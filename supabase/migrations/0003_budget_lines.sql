
-- Tenant-scoped budget workspace extension.
-- The base schema creates budget_lines with company_id and budget_id.
alter table public.budget_lines alter column budget_id drop not null;
alter table public.budget_lines add column if not exists code text;
alter table public.budget_lines add column if not exists label text;
alter table public.budget_lines add column if not exists cost_center text not null default '';
alter table public.budget_lines add column if not exists fiscal_year integer;
alter table public.budget_lines add column if not exists initial_amount numeric(18,2) not null default 0 check(initial_amount>=0);
alter table public.budget_lines add column if not exists revised_amount numeric(18,2) not null default 0 check(revised_amount>=0);
alter table public.budget_lines add column if not exists actual_amount numeric(18,2) not null default 0 check(actual_amount>=0);
alter table public.budget_lines add column if not exists notes text not null default '';
alter table public.budget_lines add column if not exists updated_at timestamptz not null default now();
update public.budget_lines set code=coalesce(code,'BUD-'||left(id::text,8)), label=coalesce(label,description,'Ligne budgétaire'), fiscal_year=coalesce(fiscal_year,extract(year from current_date)::int);
alter table public.budget_lines alter column code set not null;
alter table public.budget_lines alter column label set not null;
alter table public.budget_lines alter column fiscal_year set not null;
create unique index if not exists budget_lines_company_code_year_uidx on public.budget_lines(company_id,code,fiscal_year);
create index if not exists budget_lines_company_year_idx on public.budget_lines(company_id,fiscal_year);
create or replace function public.set_budget_lines_updated_at() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end; $$;
drop trigger if exists budget_lines_updated_at on public.budget_lines;
create trigger budget_lines_updated_at before update on public.budget_lines for each row execute function public.set_budget_lines_updated_at();
