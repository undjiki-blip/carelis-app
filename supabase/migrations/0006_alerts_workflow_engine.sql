create table if not exists public.automation_rules (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 module_key text not null, rule_key text not null, title text not null, description text not null default '',
 severity text not null default 'warning' check (severity in ('info','warning','critical')), is_enabled boolean not null default true,
 threshold numeric, config jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(company_id,module_key,rule_key)
);
create table if not exists public.app_alerts (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 module_key text not null, rule_key text not null, source_table text, source_id uuid,
 severity text not null check (severity in ('info','warning','critical')), title text not null, detail text not null default '',
 suggested_action text not null default '', status text not null default 'open' check (status in ('open','acknowledged','resolved','dismissed')),
 assigned_to uuid references public.profiles(id) on delete set null, due_on date, fingerprint text not null,
 first_seen_at timestamptz not null default now(), last_seen_at timestamptz not null default now(), resolved_at timestamptz,
 created_at timestamptz not null default now(), unique(company_id,fingerprint)
);
create table if not exists public.alert_events (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 alert_id uuid not null references public.app_alerts(id) on delete cascade,
 event_type text not null check(event_type in ('created','acknowledged','resolved','reopened','assigned','commented')),
 note text not null default '', actor_id uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now()
);
create index if not exists app_alerts_company_status_idx on public.app_alerts(company_id,status,severity,last_seen_at desc);
create index if not exists app_alerts_source_idx on public.app_alerts(company_id,module_key,source_id);
create index if not exists alert_events_alert_idx on public.alert_events(alert_id,created_at desc);
create index if not exists automation_rules_company_idx on public.automation_rules(company_id,module_key);
alter table public.automation_rules enable row level security;
alter table public.app_alerts enable row level security;
alter table public.alert_events enable row level security;
create policy tenant_select on public.automation_rules for select using (public.is_company_member(company_id));
create policy tenant_insert on public.automation_rules for insert with check (public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[]));
create policy tenant_update on public.automation_rules for update using (public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[])) with check (public.is_company_member(company_id));
create policy tenant_delete on public.automation_rules for delete using (public.has_company_role(company_id,array['owner','admin']::public.member_role[]));
create policy tenant_select on public.app_alerts for select using (public.is_company_member(company_id));
create policy tenant_insert on public.app_alerts for insert with check (public.has_company_role(company_id,array['owner','admin','controller','finance_manager','department_manager']::public.member_role[]));
create policy tenant_update on public.app_alerts for update using (public.is_company_member(company_id)) with check (public.is_company_member(company_id));
create policy tenant_select on public.alert_events for select using (public.is_company_member(company_id));
create policy tenant_insert on public.alert_events for insert with check (public.is_company_member(company_id));