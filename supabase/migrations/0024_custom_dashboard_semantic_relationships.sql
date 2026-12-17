-- 0024: user-defined semantic relationships for Carelis dashboards.
-- Supports declared FK paths and manual common-column mappings.
create table if not exists public.custom_dashboard_relationships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
  left_table text not null check (left_table ~ '^[a-z][a-z0-9_]{0,62}$'),
  left_column text not null check (left_column ~ '^[a-z][a-z0-9_]{0,62}$'),
  right_table text not null check (right_table ~ '^[a-z][a-z0-9_]{0,62}$'),
  right_column text not null check (right_column ~ '^[a-z][a-z0-9_]{0,62}$'),
  cardinality text not null default 'many_to_one' check (cardinality in ('one_to_one','many_to_one','one_to_many','many_to_many')),
  filter_direction text not null default 'single' check (filter_direction in ('single','both')),
  relationship_origin text not null default 'manual' check (relationship_origin in ('foreign_key','manual')),
  is_active boolean not null default true,
  validation_status text not null default 'pending' check (validation_status in ('pending','valid','warning','invalid')),
  validation_details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custom_dashboard_relationship_not_self check (left_table <> right_table or left_column <> right_column)
);
create unique index if not exists custom_dashboard_relationship_unique on public.custom_dashboard_relationships(company_id,left_table,left_column,right_table,right_column);
create index if not exists custom_dashboard_relationships_company_idx on public.custom_dashboard_relationships(company_id,is_active);
drop trigger if exists custom_dashboard_relationships_updated_at on public.custom_dashboard_relationships;
create trigger custom_dashboard_relationships_updated_at before update on public.custom_dashboard_relationships for each row execute function public.set_custom_dashboards_updated_at();
alter table public.custom_dashboard_relationships enable row level security;
drop policy if exists custom_dashboard_relationships_select on public.custom_dashboard_relationships;
create policy custom_dashboard_relationships_select on public.custom_dashboard_relationships for select to authenticated using (public.is_company_member(company_id));
drop policy if exists custom_dashboard_relationships_insert on public.custom_dashboard_relationships;
create policy custom_dashboard_relationships_insert on public.custom_dashboard_relationships for insert to authenticated with check (created_by = (select auth.uid()) and public.has_company_role(company_id,array['owner','admin','controller','finance_manager','department_manager']::public.member_role[]));
drop policy if exists custom_dashboard_relationships_update on public.custom_dashboard_relationships;
create policy custom_dashboard_relationships_update on public.custom_dashboard_relationships for update to authenticated using (public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[])) with check (public.is_company_member(company_id));
drop policy if exists custom_dashboard_relationships_delete on public.custom_dashboard_relationships;
create policy custom_dashboard_relationships_delete on public.custom_dashboard_relationships for delete to authenticated using (public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[]));
grant select,insert,update,delete on public.custom_dashboard_relationships to authenticated;
