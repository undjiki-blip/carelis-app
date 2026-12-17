-- 0019: supplier directory and controlled multi-currency purchase orders.
create table if not exists public.suppliers (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 code text not null,
 name text not null,
 tax_id text,
 email text,
 phone text,
 address text,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 unique(company_id,code),
 unique(id,company_id)
);
create table if not exists public.purchase_orders (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 order_number text not null,
 supplier_id uuid,
 supplier_name text not null,
 order_date date not null,
 expected_date date,
 currency text not null references public.currency_catalog(code),
 base_currency text not null references public.currency_catalog(code),
 fx_rate_to_base numeric(24,10) not null check(fx_rate_to_base>0),
 items jsonb not null default '[]'::jsonb check(jsonb_typeof(items)='array'),
 subtotal numeric(20,4) not null default 0 check(subtotal>=0),
 tax_amount numeric(20,4) not null default 0 check(tax_amount>=0),
 total_amount numeric(20,4) not null default 0 check(total_amount>=0),
 status text not null default 'draft' check(status in('draft','submitted','approved','rejected','received','cancelled')),
 cost_center_id uuid,
 notes text,
 created_by uuid references public.profiles(id),
 approved_by uuid references public.profiles(id),
 approved_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(company_id,order_number),
 unique(id,company_id),
 foreign key(supplier_id,company_id) references public.suppliers(id,company_id),
 foreign key(cost_center_id,company_id) references public.cost_centers(id,company_id)
);
alter table public.invoices add column if not exists purchase_order_id uuid;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='invoices_purchase_order_company_fk') then
  alter table public.invoices add constraint invoices_purchase_order_company_fk
  foreign key(purchase_order_id,company_id) references public.purchase_orders(id,company_id);
 end if;
end $$;
create index if not exists purchase_orders_company_date_idx on public.purchase_orders(company_id,order_date desc);
create index if not exists purchase_orders_company_status_idx on public.purchase_orders(company_id,status);
alter table public.suppliers enable row level security;
alter table public.purchase_orders enable row level security;
drop policy if exists tenant_select on public.suppliers;
create policy tenant_select on public.suppliers for select to authenticated using(public.is_company_member(company_id));
drop policy if exists tenant_insert on public.suppliers;
create policy tenant_insert on public.suppliers for insert to authenticated with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager','department_manager']::public.member_role[]));
drop policy if exists tenant_update on public.suppliers;
create policy tenant_update on public.suppliers for update to authenticated using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[])) with check(public.is_company_member(company_id));
drop policy if exists tenant_delete on public.suppliers;
create policy tenant_delete on public.suppliers for delete to authenticated using(public.has_company_role(company_id,array['owner','admin']::public.member_role[]));
drop policy if exists tenant_select on public.purchase_orders;
create policy tenant_select on public.purchase_orders for select to authenticated using(public.is_company_member(company_id));
drop policy if exists tenant_insert on public.purchase_orders;
create policy tenant_insert on public.purchase_orders for insert to authenticated with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager','department_manager']::public.member_role[]));
drop policy if exists tenant_update on public.purchase_orders;
create policy tenant_update on public.purchase_orders for update to authenticated using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[])) with check(public.is_company_member(company_id));
drop policy if exists tenant_delete on public.purchase_orders;
create policy tenant_delete on public.purchase_orders for delete to authenticated using(public.has_company_role(company_id,array['owner','admin']::public.member_role[]));
create or replace function public.carelis_validate_purchase_order()
returns trigger language plpgsql security invoker set search_path=public as $$
declare v_sum numeric(20,4);
begin
 if jsonb_typeof(new.items)<>'array' or jsonb_array_length(new.items)=0 then
  raise exception 'A purchase order must contain at least one line';
 end if;
 select coalesce(sum((line->>'line_total')::numeric),0) into v_sum from jsonb_array_elements(new.items) line;
 if abs(v_sum-new.subtotal)>0.01 then raise exception 'Purchase order lines do not match subtotal'; end if;
 if abs(new.subtotal+new.tax_amount-new.total_amount)>0.01 then raise exception 'Purchase order total is inconsistent'; end if;
 if new.expected_date is not null and new.expected_date<new.order_date then raise exception 'Expected date cannot precede order date'; end if;
 if tg_op='UPDATE' and old.status in('approved','received','cancelled') and
   (new.supplier_id is distinct from old.supplier_id or new.items is distinct from old.items or
    new.currency is distinct from old.currency or new.fx_rate_to_base is distinct from old.fx_rate_to_base or
    new.total_amount is distinct from old.total_amount) then
   raise exception 'Approved or closed purchase orders cannot be edited; create a revision';
 end if;
 if new.status='approved' and old.status is distinct from 'approved' then
  new.approved_at=now();
 end if;
 new.updated_at=now();
 return new;
end; $$;
drop trigger if exists carelis_purchase_order_guard on public.purchase_orders;
create trigger carelis_purchase_order_guard before insert or update on public.purchase_orders
for each row execute function public.carelis_validate_purchase_order();
