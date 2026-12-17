create or replace function public.carelis_dashboard_discover(p_company_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from public.memberships m
    where m.company_id=p_company_id and m.user_id=auth.uid() and m.is_active=true
  ) then
    raise exception 'Accès refusé à cet espace entreprise' using errcode='42501';
  end if;

  with eligible as (
    select t.table_name
    from information_schema.tables t
    join pg_catalog.pg_class c on c.relname=t.table_name
    join pg_catalog.pg_namespace n on n.oid=c.relnamespace and n.nspname='public'
    where t.table_schema='public' and t.table_type='BASE TABLE'
      and c.relrowsecurity=true and c.relkind in ('r','p')
      and exists(select 1 from information_schema.columns cc where cc.table_schema='public' and cc.table_name=t.table_name and cc.column_name='company_id' and cc.data_type='uuid')
      and t.table_name not in ('memberships','user_invitations','attachments','audit_logs','import_jobs','custom_dashboards','carelis_undo_history','custom_dashboard_relationships','automation_rules','app_alerts','alert_events','forecast_runs')
  ),
  unique_cols as (
    select distinct tbl.relname table_name,att.attname column_name
    from pg_catalog.pg_index ix
    join pg_catalog.pg_class tbl on tbl.oid=ix.indrelid
    join pg_catalog.pg_namespace ns on ns.oid=tbl.relnamespace and ns.nspname='public'
    join pg_catalog.unnest(ix.indkey) with ordinality k(attnum,ord) on true
    join pg_catalog.pg_attribute att on att.attrelid=tbl.oid and att.attnum=k.attnum
    where ix.indisunique and ix.indisvalid and ix.indpred is null and ix.indexprs is null and ix.indnkeyatts=1
  ),
  table_json as (
    select e.table_name,jsonb_build_object(
      'name',e.table_name,'label',initcap(replace(e.table_name,'_',' ')),
      'primary_keys',coalesce((select jsonb_agg(a.attname order by k.ord) from pg_catalog.pg_index ix join pg_catalog.unnest(ix.indkey) with ordinality k(attnum,ord) on true join pg_catalog.pg_attribute a on a.attrelid=ix.indrelid and a.attnum=k.attnum where ix.indrelid=('public.'||e.table_name)::regclass and ix.indisprimary),'[]'::jsonb),
      'unique_columns',coalesce((select jsonb_agg(u.column_name order by u.column_name) from unique_cols u where u.table_name=e.table_name),'[]'::jsonb),
      'columns',coalesce((select jsonb_agg(jsonb_build_object('name',c.column_name,'data_type',c.data_type,'udt_name',c.udt_name,'is_nullable',c.is_nullable='YES') order by c.ordinal_position) from information_schema.columns c where c.table_schema='public' and c.table_name=e.table_name and c.column_name<>'company_id'),'[]'::jsonb)
    ) payload from eligible e
  ),
  fk_json as (
    select coalesce(jsonb_agg(jsonb_build_object('source_table',src.relname,'source_column',sa.attname,'target_table',dst.relname,'target_column',da.attname,'origin','foreign_key','confidence','high')),'[]'::jsonb) payload
    from pg_catalog.pg_constraint con
    join pg_catalog.pg_class src on src.oid=con.conrelid join pg_catalog.pg_namespace sn on sn.oid=src.relnamespace and sn.nspname='public'
    join pg_catalog.pg_class dst on dst.oid=con.confrelid join pg_catalog.pg_namespace dn on dn.oid=dst.relnamespace and dn.nspname='public'
    join eligible se on se.table_name=src.relname join eligible de on de.table_name=dst.relname
    cross join lateral pg_catalog.unnest(con.conkey) with ordinality sk(attnum,ord)
    join lateral pg_catalog.unnest(con.confkey) with ordinality dk(attnum,ord) on dk.ord=sk.ord
    join pg_catalog.pg_attribute sa on sa.attrelid=src.oid and sa.attnum=sk.attnum
    join pg_catalog.pg_attribute da on da.attrelid=dst.oid and da.attnum=dk.attnum
    where con.contype='f' and sa.attname<>'company_id' and da.attname<>'company_id'
  ),
  common_json as (
    select coalesce(jsonb_agg(jsonb_build_object('source_table',sc.table_name,'source_column',sc.column_name,'target_table',tc.table_name,'target_column',tc.column_name,'origin','common_column','confidence','candidate')),'[]'::jsonb) payload
    from information_schema.columns sc join eligible se on se.table_name=sc.table_name
    join information_schema.columns tc on tc.table_schema='public' and tc.column_name=sc.column_name and tc.data_type=sc.data_type and tc.table_name<>sc.table_name
    join eligible te on te.table_name=tc.table_name join unique_cols uq on uq.table_name=tc.table_name and uq.column_name=tc.column_name
    where sc.table_schema='public' and sc.column_name not in ('id','company_id','created_at','updated_at','status','name','description','amount','currency')
      and (sc.column_name ~ '(_id|_code|_number|_reference)$' or sc.column_name in ('code','sku','reference','account_code','tax_id'))
  ),
  alias_json as (
    select coalesce(jsonb_agg(jsonb_build_object('source_table',sc.table_name,'source_column',sc.column_name,'target_table',te.table_name,'target_column',tc.column_name,'origin','common_column','confidence','candidate')),'[]'::jsonb) payload
    from eligible se
    join information_schema.columns sc on sc.table_schema='public' and sc.table_name=se.table_name
    join eligible te on te.table_name<>se.table_name
    join information_schema.columns tc on tc.table_schema='public' and tc.table_name=te.table_name
    where
      ((sc.column_name=(
        case when te.table_name like '%ies' then left(te.table_name,length(te.table_name)-3)||'y'
             when te.table_name like '%s' then left(te.table_name,length(te.table_name)-1)
             else te.table_name end
        )||'_id' and tc.column_name='id')
      or (sc.column_name=(
        case when te.table_name like '%ies' then left(te.table_name,length(te.table_name)-3)||'y'
             when te.table_name like '%s' then left(te.table_name,length(te.table_name)-1)
             else te.table_name end
        )||'_code' and tc.column_name='code')
      or (sc.column_name=(
        case when te.table_name like '%ies' then left(te.table_name,length(te.table_name)-3)||'y'
             when te.table_name like '%s' then left(te.table_name,length(te.table_name)-1)
             else te.table_name end
        )||'_name' and tc.column_name='name')
      or (sc.column_name=(
        case when te.table_name like '%ies' then left(te.table_name,length(te.table_name)-3)||'y'
             when te.table_name like '%s' then left(te.table_name,length(te.table_name)-1)
             else te.table_name end
        )||'_sku' and tc.column_name='sku'))
      and sc.data_type=tc.data_type
  )
  select jsonb_build_object(
    'tables',coalesce((select jsonb_agg(payload order by table_name) from table_json),'[]'::jsonb),
    'relationships',(select payload from fk_json)||(select payload from common_json)||(select payload from alias_json)
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function public.carelis_dashboard_discover(uuid) from public;
revoke all on function public.carelis_dashboard_discover(uuid) from anon;
grant execute on function public.carelis_dashboard_discover(uuid) to authenticated;