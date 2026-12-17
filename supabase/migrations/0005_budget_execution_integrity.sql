-- Keep expense-to-engagement links within the same company.
create or replace function public.validate_expense_engagement_company()
returns trigger language plpgsql security invoker set search_path=public as $$
declare engagement_company uuid;
begin
  if new.engagement_id is not null then
    select company_id into engagement_company from public.engagements where id=new.engagement_id;
    if engagement_company is null or engagement_company <> new.company_id then
      raise exception 'L’engagement associé doit appartenir à la même entreprise.';
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists expenses_engagement_company on public.expenses;
create trigger expenses_engagement_company before insert or update of engagement_id,company_id on public.expenses
for each row execute function public.validate_expense_engagement_company();

do $$ begin
  if not exists(select 1 from pg_constraint where conname='expenses_paid_amount_lte_amount') then
    alter table public.expenses add constraint expenses_paid_amount_lte_amount check(paid_amount<=amount) not valid;
  end if;
end $$;
alter table public.expenses validate constraint expenses_paid_amount_lte_amount;
