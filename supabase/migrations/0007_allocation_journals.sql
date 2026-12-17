-- Carelis 0007: immutable allocation journals
create table if not exists public.allocation_runs (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 run_reference text not null, title text not null, period_start date not null, period_end date not null,
 status text not null default 'draft' check(status in ('draft','posted','error')),
 total_base_amount numeric(18,2) not null default 0, total_allocated_amount numeric(18,2) not null default 0,
 line_count integer not null default 0, error_message text, created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(), posted_at timestamptz,
 constraint allocation_runs_period_check check(period_end>=period_start),
 constraint allocation_runs_company_reference_unique unique(company_id,run_reference)
);
create table if not exists public.allocation_run_lines (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 allocation_run_id uuid not null references public.allocation_runs(id) on delete cascade,
 allocation_id uuid references public.allocations(id) on delete set null,
 source_cost_center_id uuid references public.cost_centers(id) on delete set null,
 target_cost_center_id uuid references public.cost_centers(id) on delete set null,
 source_code_snapshot text not null default '', source_name_snapshot text not null default '',
 target_code_snapshot text not null default '', target_name_snapshot text not null default '',
 allocation_key text not null, rate numeric(12,6) not null check(rate>0 and rate<=1),
 base_amount numeric(18,2) not null check(base_amount>=0), allocated_amount numeric(18,2) not null check(allocated_amount>=0),
 created_at timestamptz not null default now()
);
create index if not exists allocation_runs_company_period_idx on public.allocation_runs(company_id,period_start,period_end);
create index if not exists allocation_run_lines_run_idx on public.allocation_run_lines(company_id,allocation_run_id);
alter table public.allocation_runs enable row level security;
alter table public.allocation_run_lines enable row level security;
create policy allocation_runs_select on public.allocation_runs for select using(public.is_company_member(company_id));
create policy allocation_runs_insert on public.allocation_runs for insert with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[]));
create policy allocation_runs_update on public.allocation_runs for update using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[])) with check(public.is_company_member(company_id));
create policy allocation_runs_delete on public.allocation_runs for delete using(public.has_company_role(company_id,array['owner','admin']::public.member_role[]));
create policy allocation_run_lines_select on public.allocation_run_lines for select using(public.is_company_member(company_id));
create policy allocation_run_lines_insert on public.allocation_run_lines for insert with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[]));
create policy allocation_run_lines_update on public.allocation_run_lines for update using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[])) with check(public.is_company_member(company_id));
create policy allocation_run_lines_delete on public.allocation_run_lines for delete using(public.has_company_role(company_id,array['owner','admin']::public.member_role[]));
