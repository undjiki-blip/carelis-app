-- Carelis 0009: freeze posted allocation journal headers and lines.
create or replace function public.guard_allocation_run_header()
returns trigger language plpgsql set search_path=public as $$
begin
 if tg_op='DELETE' then
  if old.status='posted' then raise exception 'A posted allocation journal is immutable.'; end if;
  return old;
 end if;
 if old.status='posted' then raise exception 'A posted allocation journal is immutable.'; end if;
 return new;
end;
$$;
create or replace function public.guard_allocation_run_line()
returns trigger language plpgsql set search_path=public as $$
declare v_run_id uuid; v_status text;
begin
 v_run_id:=case when tg_op='DELETE' then old.allocation_run_id else new.allocation_run_id end;
 select status into v_status from public.allocation_runs where id=v_run_id;
 if tg_op='INSERT' then
  if v_status is distinct from 'draft' then raise exception 'Lines can only be added to a draft allocation journal.'; end if;
  return new;
 end if;
 if v_status='posted' then raise exception 'Lines of a posted allocation journal are immutable.'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end;
$$;
drop trigger if exists allocation_run_header_guard on public.allocation_runs;
create trigger allocation_run_header_guard before update or delete on public.allocation_runs for each row execute function public.guard_allocation_run_header();
drop trigger if exists allocation_run_line_guard on public.allocation_run_lines;
create trigger allocation_run_line_guard before insert or update or delete on public.allocation_run_lines for each row execute function public.guard_allocation_run_line();
revoke all on function public.guard_allocation_run_header() from public,anon,authenticated;
revoke all on function public.guard_allocation_run_line() from public,anon,authenticated;
