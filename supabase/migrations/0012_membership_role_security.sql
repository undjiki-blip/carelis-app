-- Protect tenant membership administration against privilege escalation.
create or replace function public.guard_membership_mutations()
returns trigger
language plpgsql
security invoker
set search_path = public
as $function$
declare
  actor_role public.member_role;
begin
  select m.role
    into actor_role
    from public.memberships m
   where m.company_id = old.company_id
     and m.user_id = auth.uid()
     and m.is_active = true;

  if actor_role is null or actor_role not in ('owner'::public.member_role, 'admin'::public.member_role) then
    raise exception 'Only an owner or administrator may manage company memberships'
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    if old.role = 'owner'::public.member_role then
      raise exception 'The company owner membership cannot be deleted'
        using errcode = '42501';
    end if;
    if old.user_id = auth.uid() then
      raise exception 'You cannot remove your own membership'
        using errcode = '42501';
    end if;
    if actor_role = 'admin'::public.member_role and old.role = 'admin'::public.member_role then
      raise exception 'An administrator cannot remove another administrator'
        using errcode = '42501';
    end if;
    return old;
  end if;

  if new.company_id is distinct from old.company_id
     or new.user_id is distinct from old.user_id then
    raise exception 'Membership tenant and user identifiers are immutable'
      using errcode = '42501';
  end if;

  if old.role = 'owner'::public.member_role
     and (new.role is distinct from old.role or new.is_active is distinct from old.is_active) then
    raise exception 'The company owner role and access cannot be changed here'
      using errcode = '42501';
  end if;

  if old.user_id = auth.uid()
     and (new.role is distinct from old.role or new.is_active is distinct from old.is_active) then
    raise exception 'You cannot change your own role or membership status'
      using errcode = '42501';
  end if;

  if actor_role = 'admin'::public.member_role then
    if old.role = 'admin'::public.member_role
       or new.role in ('owner'::public.member_role, 'admin'::public.member_role) then
      raise exception 'Administrators cannot modify owner or administrator privileges'
        using errcode = '42501';
    end if;
  end if;

  if new.role = 'owner'::public.member_role and old.role <> 'owner'::public.member_role then
    raise exception 'The owner role cannot be reassigned'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;

drop trigger if exists guard_membership_mutations on public.memberships;
create trigger guard_membership_mutations
before update or delete on public.memberships
for each row execute function public.guard_membership_mutations();

drop policy if exists tenant_insert on public.memberships;
create policy tenant_insert on public.memberships
for insert to authenticated
with check (public.has_company_role(company_id, array['owner'::public.member_role, 'admin'::public.member_role]));

drop policy if exists tenant_update on public.memberships;
create policy tenant_update on public.memberships
for update to authenticated
using (public.has_company_role(company_id, array['owner'::public.member_role, 'admin'::public.member_role]))
with check (public.has_company_role(company_id, array['owner'::public.member_role, 'admin'::public.member_role]));
