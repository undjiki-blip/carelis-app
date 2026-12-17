-- Carelis 0008: enforce company consistency for allocation journal lines.
alter table public.allocation_runs add constraint allocation_runs_id_company_unique unique(id,company_id);
alter table public.allocation_run_lines drop constraint if exists allocation_run_lines_allocation_run_id_fkey;
alter table public.allocation_run_lines add constraint allocation_run_lines_run_company_fkey
 foreign key(allocation_run_id,company_id) references public.allocation_runs(id,company_id) on delete cascade;
