create or replace function public.carelis_invoice_payment_totals(p_invoice_id uuid,p_company_id uuid)
returns table(paid_invoice_currency numeric,paid_base_currency numeric)
language sql stable security invoker set search_path=public as $$
 select coalesce(sum(applied_amount_invoice_currency),0),coalesce(sum(amount_in_base),0)
 from public.invoice_payments
 where invoice_id=p_invoice_id and company_id=p_company_id and public.is_company_member(p_company_id);
$$;
revoke all on function public.carelis_invoice_payment_totals(uuid,uuid) from public;
grant execute on function public.carelis_invoice_payment_totals(uuid,uuid) to authenticated;