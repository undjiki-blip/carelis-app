create table if not exists public.risk_indicators(
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 risk_id uuid not null references public.risks(id) on delete cascade,
 indicator_name text not null,
 unit text not null default '',
 current_value numeric not null,
 threshold_value numeric not null,
 threshold_direction text not null check(threshold_direction in ('above','below')),
 severity text not null default 'warning' check(severity in ('info','warning','critical')),
 frequency text not null default 'weekly',
 last_measured_on date not null default current_date,
 is_active boolean not null default true,
 notes text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists risk_indicators_company_risk_idx on public.risk_indicators(company_id,risk_id,is_active);
alter table public.risk_indicators enable row level security;
create policy risk_indicators_select on public.risk_indicators for select using(public.is_company_member(company_id));
create policy risk_indicators_insert on public.risk_indicators for insert with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager','department_manager']::public.member_role[]));
create policy risk_indicators_update on public.risk_indicators for update using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager','department_manager']::public.member_role[])) with check(public.is_company_member(company_id));
create policy risk_indicators_delete on public.risk_indicators for delete using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[]));
