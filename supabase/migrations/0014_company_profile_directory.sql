-- Let authenticated members see only the profiles of users who share one of their companies.
drop policy if exists profile_company_member_select on public.profiles;
create policy profile_company_member_select
on public.profiles
for select
to authenticated
using (
  id = auth.uid()
  or exists (
    select 1
      from public.memberships target_membership
     where target_membership.user_id = profiles.id
       and public.is_company_member(target_membership.company_id)
  )
);
