-- Serialize stock movements per product and enforce non-negative on-hand quantity.
create or replace function public.enforce_nonnegative_stock()
returns trigger
language plpgsql
security invoker
set search_path = public
as $function$
declare
  current_quantity numeric := 0;
  delta_quantity numeric := 0;
begin
  perform 1
    from public.products p
   where p.id = new.product_id
     and p.company_id = new.company_id
   for update;

  if not found then
    raise exception 'The product does not belong to this company'
      using errcode = '23503';
  end if;

  if tg_op = 'UPDATE' then
    if new.company_id is distinct from old.company_id
       or new.product_id is distinct from old.product_id then
      raise exception 'A stock movement cannot be reassigned to another company or product'
        using errcode = '42501';
    end if;

    select coalesce(sum(
      case
        when movement_type = 'in' then abs(quantity)
        when movement_type = 'out' then -abs(quantity)
        when movement_type = 'adjustment' then quantity
        else 0
      end
    ), 0)
      into current_quantity
      from public.stock_movements
     where company_id = new.company_id
       and product_id = new.product_id
       and id <> old.id;
  else
    select coalesce(sum(
      case
        when movement_type = 'in' then abs(quantity)
        when movement_type = 'out' then -abs(quantity)
        when movement_type = 'adjustment' then quantity
        else 0
      end
    ), 0)
      into current_quantity
      from public.stock_movements
     where company_id = new.company_id
       and product_id = new.product_id;
  end if;

  delta_quantity := case
    when new.movement_type = 'in' then abs(new.quantity)
    when new.movement_type = 'out' then -abs(new.quantity)
    when new.movement_type = 'adjustment' then new.quantity
    else 0
  end;

  if current_quantity + delta_quantity < 0 then
    raise exception 'Stock insuffisant : ce mouvement rendrait le stock négatif (disponible %, mouvement %)',
      current_quantity, delta_quantity
      using errcode = '23514';
  end if;

  return new;
end;
$function$;

drop trigger if exists enforce_nonnegative_stock on public.stock_movements;
create trigger enforce_nonnegative_stock
before insert or update on public.stock_movements
for each row execute function public.enforce_nonnegative_stock();
