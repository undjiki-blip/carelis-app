-- Carelis 0011: preserve company_id on composite FK delete actions.
alter table public.allocation_run_lines drop constraint if exists allocation_run_lines_allocation_company_fkey;
alter table public.allocation_run_lines drop constraint if exists allocation_run_lines_source_center_company_fkey;
alter table public.allocation_run_lines drop constraint if exists allocation_run_lines_target_center_company_fkey;
alter table public.allocation_run_lines add constraint allocation_run_lines_allocation_company_fkey foreign key(allocation_id,company_id) references public.allocations(id,company_id) on delete set null (allocation_id);
alter table public.allocation_run_lines add constraint allocation_run_lines_source_center_company_fkey foreign key(source_cost_center_id,company_id) references public.cost_centers(id,company_id) on delete set null (source_cost_center_id);
alter table public.allocation_run_lines add constraint allocation_run_lines_target_center_company_fkey foreign key(target_cost_center_id,company_id) references public.cost_centers(id,company_id) on delete set null (target_cost_center_id);
