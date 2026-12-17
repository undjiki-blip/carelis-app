-- Carelis 0010: enforce tenant ownership for referenced allocation rules and centers.
alter table public.cost_centers add constraint cost_centers_id_company_unique unique(id,company_id);
alter table public.allocations add constraint allocations_id_company_unique unique(id,company_id);
alter table public.allocation_run_lines drop constraint if exists allocation_run_lines_allocation_id_fkey;
alter table public.allocation_run_lines drop constraint if exists allocation_run_lines_source_cost_center_id_fkey;
alter table public.allocation_run_lines drop constraint if exists allocation_run_lines_target_cost_center_id_fkey;
alter table public.allocation_run_lines add constraint allocation_run_lines_allocation_company_fkey foreign key(allocation_id,company_id) references public.allocations(id,company_id) on delete set null;
alter table public.allocation_run_lines add constraint allocation_run_lines_source_center_company_fkey foreign key(source_cost_center_id,company_id) references public.cost_centers(id,company_id) on delete set null;
alter table public.allocation_run_lines add constraint allocation_run_lines_target_center_company_fkey foreign key(target_cost_center_id,company_id) references public.cost_centers(id,company_id) on delete set null;
drop policy if exists allocation_runs_update on public.allocation_runs;
create policy allocation_runs_update on public.allocation_runs for update using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[])) with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[]));
