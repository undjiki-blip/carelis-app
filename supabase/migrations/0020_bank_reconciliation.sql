-- 0020: bank accounts and statement reconciliation.
create table if not exists public.bank_accounts (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 account_name text not null,
 bank_name text not null,
 account_number_masked text,
 currency text not null references public.currency_catalog(code),
 opening_balance numeric(20,4) not null default 0,
 opening_balance_date date not null default current_date,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 unique(id,company_id)
);
create table if not exists public.bank_statement_lines (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 bank_account_id uuid not null,
 import_batch text not null,
 transaction_date date not null,
 value_date date,
 description text not null,
 reference text,
 amount numeric(20,4) not null,
 currency text not null references public.currency_catalog(code),
 status text not null default 'unmatched' check(status in ('unmatched','matched','ignored')),
 matched_transaction_id uuid,
 matched_at timestamptz,
 created_at timestamptz not null default now(),
 unique(id,company_id),
 foreign key(bank_account_id,company_id) references public.bank_accounts(id,company_id)
);
alter table public.transactions add column if not exists bank_account_id uuid;
alter table public.transactions add column if not exists reconciled_at timestamptz;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='transactions_bank_account_company_fk') then
  alter table public.transactions add constraint transactions_bank_account_company_fk
   foreign key(bank_account_id,company_id) references public.bank_accounts(id,company_id);
 end if;
 if not exists(select 1 from pg_constraint where conname='bank_statement_lines_matched_transaction_fk') then
  alter table public.bank_statement_lines add constraint bank_statement_lines_matched_transaction_fk
   foreign key(matched_transaction_id) references public.transactions(id) on delete set null;
 end if;
end $$;
create index if not exists bank_accounts_company_idx on public.bank_accounts(company_id,is_active);
create index if not exists bank_statement_lines_account_date_idx on public.bank_statement_lines(bank_account_id,transaction_date desc);
create index if not exists bank_statement_lines_status_idx on public.bank_statement_lines(company_id,status);
alter table public.bank_accounts enable row level security;
alter table public.bank_statement_lines enable row level security;
drop policy if exists tenant_select on public.bank_accounts;
create policy tenant_select on public.bank_accounts for select to authenticated using(public.is_company_member(company_id));
drop policy if exists tenant_insert on public.bank_accounts;
create policy tenant_insert on public.bank_accounts for insert to authenticated with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[]));
drop policy if exists tenant_update on public.bank_accounts;
create policy tenant_update on public.bank_accounts for update to authenticated using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[])) with check(public.is_company_member(company_id));
drop policy if exists tenant_delete on public.bank_accounts;
create policy tenant_delete on public.bank_accounts for delete to authenticated using(public.has_company_role(company_id,array['owner','admin']::public.member_role[]));
drop policy if exists tenant_select on public.bank_statement_lines;
create policy tenant_select on public.bank_statement_lines for select to authenticated using(public.is_company_member(company_id));
drop policy if exists tenant_insert on public.bank_statement_lines;
create policy tenant_insert on public.bank_statement_lines for insert to authenticated with check(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[]));
drop policy if exists tenant_update on public.bank_statement_lines;
create policy tenant_update on public.bank_statement_lines for update to authenticated using(public.has_company_role(company_id,array['owner','admin','controller','finance_manager']::public.member_role[])) with check(public.is_company_member(company_id));
drop policy if exists tenant_delete on public.bank_statement_lines;
create policy tenant_delete on public.bank_statement_lines for delete to authenticated using(public.has_company_role(company_id,array['owner','admin']::public.member_role[]));