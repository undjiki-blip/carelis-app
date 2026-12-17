-- Provision the first tenant when signup metadata contains company_name.
create or replace function public.on_auth_user_created()
returns trigger language plpgsql security definer set search_path=public as $$
declare cid uuid; fy int := extract(year from current_date)::int; cname text := nullif(trim(coalesce(new.raw_user_meta_data->>'company_name','')),'');
begin
  insert into public.profiles(id,email,full_name) values(new.id,new.email,coalesce(new.raw_user_meta_data->>'full_name','')) on conflict(id) do nothing;
  if cname is not null then
    insert into public.companies(name) values(cname) returning id into cid;
    insert into public.memberships(company_id,user_id,role) values(cid,new.id,'owner');
    insert into public.entities(company_id,code,name) values(cid,'HQ',cname);
    insert into public.fiscal_periods(company_id,name,starts_on,ends_on) values(cid,fy::text,make_date(fy,1,1),make_date(fy,12,31));
  end if;
  return new;
end; $$;
