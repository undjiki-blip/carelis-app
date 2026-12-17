-- 0018: enforce payment allocation limits and calculate FX differences server-side.
create or replace function public.carelis_validate_invoice_payment()
returns trigger language plpgsql security invoker set search_path=public as $$
declare v_total numeric(20,4); v_invoice_rate numeric(24,10); v_type text; v_paid numeric(20,4);
begin
 select total_amount,fx_rate_to_base,invoice_type into v_total,v_invoice_rate,v_type
 from public.invoices where id=new.invoice_id and company_id=new.company_id for update;
 if not found then raise exception 'Invoice not found in this company'; end if;
 if new.base_currency <> (select currency from public.companies where id=new.company_id) then
   raise exception 'Payment base currency must match the company functional currency';
 end if;
 select coalesce(sum(applied_amount_invoice_currency),0) into v_paid
 from public.invoice_payments where invoice_id=new.invoice_id and company_id=new.company_id and id<>new.id;
 if v_paid + new.applied_amount_invoice_currency > v_total + 0.0001 then
   raise exception 'Payment allocation exceeds the outstanding invoice balance';
 end if;
 new.amount_in_base := round(new.amount * new.fx_rate_to_base,4);
 if v_type='sales' then
   new.realized_fx_gain_loss_base := round(new.amount_in_base - new.applied_amount_invoice_currency * v_invoice_rate,4);
 else
   new.realized_fx_gain_loss_base := round(new.applied_amount_invoice_currency * v_invoice_rate - new.amount_in_base,4);
 end if;
 return new;
end; $$;
drop trigger if exists carelis_invoice_payment_guard on public.invoice_payments;
create trigger carelis_invoice_payment_guard before insert or update on public.invoice_payments
for each row execute function public.carelis_validate_invoice_payment();