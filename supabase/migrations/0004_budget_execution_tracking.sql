-- Advanced budget execution: commitments, expense validation and payment tracking.
alter table public.engagements
  add column if not exists budget_line_id uuid references public.budget_lines(id) on delete set null,
  add column if not exists period_id uuid references public.fiscal_periods(id) on delete set null,
  add column if not exists due_on date,
  add column if not exists supplier_name text not null default '',
  add column if not exists notes text not null default '',
  add column if not exists updated_at timestamptz not null default now();

alter table public.expenses
  add column if not exists budget_line_id uuid references public.budget_lines(id) on delete set null,
  add column if not exists period_id uuid references public.fiscal_periods(id) on delete set null,
  add column if not exists supplier_name text not null default '',
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','partial','paid')),
  add column if not exists paid_amount numeric(20,2) not null default 0
    check (paid_amount >= 0),
  add column if not exists paid_on date,
  add column if not exists payment_reference text not null default '',
  add column if not exists notes text not null default '',
  add column if not exists updated_at timestamptz not null default now();

create index if not exists engagements_company_budget_line_idx on public.engagements(company_id,budget_line_id,engaged_on);
create index if not exists expenses_company_budget_line_idx on public.expenses(company_id,budget_line_id,expense_date);
create index if not exists expenses_company_payment_idx on public.expenses(company_id,payment_status,expense_date);

create or replace function public.set_budget_execution_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end; $$;
drop trigger if exists engagements_updated_at on public.engagements;
create trigger engagements_updated_at before update on public.engagements for each row execute function public.set_budget_execution_updated_at();
drop trigger if exists expenses_updated_at on public.expenses;
create trigger expenses_updated_at before update on public.expenses for each row execute function public.set_budget_execution_updated_at();

create or replace function public.validate_budget_execution_line_company()
returns trigger language plpgsql security invoker set search_path=public as $$
declare line_company uuid;
begin
  if new.budget_line_id is not null then
    select company_id into line_company from public.budget_lines where id=new.budget_line_id;
    if line_company is null or line_company <> new.company_id then
      raise exception 'La ligne budgétaire doit appartenir à la même entreprise.';
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists engagements_budget_line_company on public.engagements;
create trigger engagements_budget_line_company before insert or update of budget_line_id,company_id on public.engagements for each row execute function public.validate_budget_execution_line_company();
drop trigger if exists expenses_budget_line_company on public.expenses;
create trigger expenses_budget_line_company before insert or update of budget_line_id,company_id on public.expenses for each row execute function public.validate_budget_execution_line_company();
