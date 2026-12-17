alter table public.risks
 add column if not exists residual_probability integer check(residual_probability between 1 and 5),
 add column if not exists residual_impact integer check(residual_impact between 1 and 5),
 add column if not exists risk_owner_id uuid references public.profiles(id) on delete set null,
 add column if not exists risk_velocity text not null default 'medium' check(risk_velocity in ('slow','medium','fast')),
 add column if not exists risk_appetite text not null default 'moderate' check(risk_appetite in ('low','moderate','high')),
 add column if not exists review_due_on date,
 add column if not exists cost_center_id uuid references public.cost_centers(id) on delete set null,
 add column if not exists process_name text,
 add column if not exists early_warning_indicator text,
 add column if not exists trigger_threshold numeric;

create table if not exists public.risk_relationships(
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 source_risk_id uuid not null references public.risks(id) on delete cascade,
 target_risk_id uuid not null references public.risks(id) on delete cascade,
 relationship_type text not null check(relationship_type in ('cause','consequence','correlated','dependency','amplifies')),
 description text not null default '',
 created_at timestamptz not null default now(),
 constraint risk_relationships_no_self check(source_risk_id<>target_risk_id),
 constraint risk_relationships_unique unique(company_id,source_risk_id,target_risk_id,relationship_type)
);
create table if not exists public.risk_costs(
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 risk_id uuid not null references public.risks(id) on delete cascade,
 cost_type text not null check(cost_type in ('prevention','detection','mitigation','transfer','contingency','loss','recovery')),
 description text not null,
 amount numeric(18,2) not null check(amount>=0),
 currency text not null default 'XAF',
 cost_center_id uuid references public.cost_centers(id) on delete set null,
 budget_line_id uuid references public.budget_lines(id) on delete set null,
 incurred_on date not null default current_date,
 is_recurring boolean not null default false,
 notes text not null default '',
 created_at timestamptz not null default now()
);
create table if not exists public.risk_assessments(
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 risk_id uuid not null references public.risks(id) on delete cascade,
 assessed_on date not null default current_date,
 inherent_probability integer not null check(inherent_probability between 1 and 5),
 inherent_impact integer not null check(inherent_impact between 1 and 5),
 residual_probability integer check(residual_probability between 1 and 5),
 residual_impact integer check(residual_impact between 1 and 5),
 control_effectiveness numeric(5,2) check(control_effectiveness between 0 and 100),
 trend text not null default 'stable' check(trend in ('improving','stable','worsening')),
 assumptions text not null default '',
 assessed_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);
create table if not exists public.forecast_runs(
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 module_key text not null,
 metric_key text not null,
 method text not null check(method in ('moving_average','weighted_moving_average','exponential_smoothing','linear_trend','scenario')),
 scenario text not null default 'base' check(scenario in ('base','optimistic','pessimistic','stress')),
 horizon integer not null check(horizon between 1 and 36),
 granularity text not null default 'month' check(granularity in ('week','month','quarter')),
 input_series jsonb not null default '[]'::jsonb,
 forecast_values jsonb not null default '[]'::jsonb,
 assumptions text not null default '',
 accuracy_metrics jsonb not null default '{}'::jsonb,
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);
create index if not exists risk_relationships_company_idx on public.risk_relationships(company_id,source_risk_id);
create index if not exists risk_costs_company_risk_date_idx on public.risk_costs(company_id,risk_id,incurred_on desc);
create index if not exists risk_assessments_company_risk_date_idx on public.risk_assessments(company_id,risk_id,assessed_on desc);
create index if not exists forecast_runs_company_created_idx on public.forecast_runs(company_id,created_at desc);

alter table public.risk_relationships enable row level security;
alter table public.risk_costs enable row level security;
alter table public.risk_assessments enable row level security;
alter table public.forecast_runs enable row level security;
create policy risk_relationships_select on public.risk_relationships for select using(public.is_company_member(company_id));
create policy risk_relationships_insert on public.risk_relationships for insert with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager','department_manager']::public.member_role[]));
create policy risk_relationships_delete on public.risk_relationships for delete using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[]));
create policy risk_costs_select on public.risk_costs for select using(public.is_company_member(company_id));
create policy risk_costs_insert on public.risk_costs for insert with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager','department_manager']::public.member_role[]));
create policy risk_costs_update on public.risk_costs for update using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[])) with check(public.is_company_member(company_id));
create policy risk_costs_delete on public.risk_costs for delete using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[]));
create policy risk_assessments_select on public.risk_assessments for select using(public.is_company_member(company_id));
create policy risk_assessments_insert on public.risk_assessments for insert with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager','department_manager']::public.member_role[]));
create policy forecast_runs_select on public.forecast_runs for select using(public.is_company_member(company_id));
create policy forecast_runs_insert on public.forecast_runs for insert with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[]));
