-- 0023: tenant-scoped custom dashboard definitions and personal undo/redo journal.
-- Dashboard widgets store source, fields, aggregation, filters and layout as JSON.
-- Cross-table visualization must use verified PostgreSQL foreign-key paths.
create table if not exists public.custom_dashboards (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
  name text not null check (char_length(trim(name)) between 2 and 120),
  description text not null default '',
  definition jsonb not null default '{"version":1,"widgets":[]}'::jsonb,
  is_default boolean not null default false,
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custom_dashboards_definition_object check (jsonb_typeof(definition) = 'object'),
  constraint custom_dashboards_widgets_array check (jsonb_typeof(definition->'widgets') = 'array')
);
create index if not exists custom_dashboards_company_updated_idx on public.custom_dashboards(company_id, updated_at desc);
create unique index if not exists custom_dashboards_one_default_per_company on public.custom_dashboards(company_id) where is_default;
create or replace function public.set_custom_dashboards_updated_at()
returns trigger language plpgsql set search_path=public as $$
begin new.updated_at = now(); return new; end; $$;
drop trigger if exists custom_dashboards_updated_at on public.custom_dashboards;
create trigger custom_dashboards_updated_at before update on public.custom_dashboards for each row execute function public.set_custom_dashboards_updated_at();
alter table public.custom_dashboards enable row level security;
drop policy if exists custom_dashboards_select on public.custom_dashboards;
create policy custom_dashboards_select on public.custom_dashboards for select to authenticated
using (public.is_company_member(company_id) and (is_shared or created_by = (select auth.uid()) or public.has_company_role(company_id, array['owner','admin','controller','finance_manager']::public.member_role[])));
drop policy if exists custom_dashboards_insert on public.custom_dashboards;
create policy custom_dashboards_insert on public.custom_dashboards for insert to authenticated
with check (created_by = (select auth.uid()) and public.has_company_role(company_id, array['owner','admin','controller','finance_manager','department_manager']::public.member_role[]));
drop policy if exists custom_dashboards_update on public.custom_dashboards;
create policy custom_dashboards_update on public.custom_dashboards for update to authenticated
using (public.is_company_member(company_id) and (created_by = (select auth.uid()) or public.has_company_role(company_id, array['owner','admin','controller','finance_manager']::public.member_role[])))
with check (public.is_company_member(company_id));
drop policy if exists custom_dashboards_delete on public.custom_dashboards;
create policy custom_dashboards_delete on public.custom_dashboards for delete to authenticated
using (public.has_company_role(company_id, array['owner','admin','controller','finance_manager']::public.member_role[]) or created_by = (select auth.uid()));
grant select, insert, update, delete on public.custom_dashboards to authenticated;

create table if not exists public.carelis_undo_history (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  table_name text not null,
  record_id uuid not null,
  operation text not null check (operation in ('insert','update','delete')),
  before_data jsonb,
  after_data jsonb,
  undone_at timestamptz,
  redone_at timestamptz,
  created_at timestamptz not null default now(),
  constraint carelis_undo_history_payload check (
    (operation = 'insert' and before_data is null and after_data is not null)
    or (operation = 'update' and before_data is not null and after_data is not null)
    or (operation = 'delete' and before_data is not null and after_data is null)
  )
);
create index if not exists carelis_undo_history_user_idx on public.carelis_undo_history(company_id, user_id, created_at desc);
alter table public.carelis_undo_history enable row level security;
drop policy if exists carelis_undo_history_select on public.carelis_undo_history;
create policy carelis_undo_history_select on public.carelis_undo_history for select to authenticated
using (user_id = (select auth.uid()) and public.is_company_member(company_id));
drop policy if exists carelis_undo_history_insert on public.carelis_undo_history;
create policy carelis_undo_history_insert on public.carelis_undo_history for insert to authenticated
with check (user_id = (select auth.uid()) and public.has_company_role(company_id, array['owner','admin','controller','finance_manager','department_manager']::public.member_role[]));
drop policy if exists carelis_undo_history_update on public.carelis_undo_history;
create policy carelis_undo_history_update on public.carelis_undo_history for update to authenticated
using (user_id = (select auth.uid()) and public.is_company_member(company_id))
with check (user_id = (select auth.uid()) and public.is_company_member(company_id));
grant select, insert, update on public.carelis_undo_history to authenticated;
