begin;

alter type public.candidate_stage add value if not exists 'no_show';

alter table public.candidates
  add column disposition_reason text check (disposition_reason in (
    'Salary Mismatch', 'Shift Availability', 'Lacks Experience',
    'Failed Assessment', 'No-Show / Walked Away', 'Strong Fit'
  )),
  add column screening_at timestamptz,
  add column in_interview_at timestamptz,
  add column completed_at timestamptz;

create function walkindesk_private.stamp_candidate_stage()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.screening_at := old.screening_at;
    new.in_interview_at := old.in_interview_at;
    new.completed_at := old.completed_at;
    if new.stage = old.stage then
      return new;
    end if;
  end if;

  case new.stage::text
    when 'screening' then new.screening_at := coalesce(new.screening_at, statement_timestamp());
    when 'interview' then new.in_interview_at := coalesce(new.in_interview_at, statement_timestamp());
    when 'selected', 'rejected', 'no_show' then
      new.completed_at := coalesce(new.completed_at, statement_timestamp());
    else null;
  end case;
  return new;
end;
$$;

create trigger stamp_candidate_stage
before insert or update on public.candidates
for each row execute function walkindesk_private.stamp_candidate_stage();

revoke all on function walkindesk_private.stamp_candidate_stage() from public, anon, authenticated;

create function walkindesk_private.company_ids_for_roles(allowed_roles public.user_role[])
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select company_id from public.company_members
  where user_id = (select auth.uid()) and role = any(allowed_roles);
$$;

revoke all on function walkindesk_private.company_ids_for_roles(public.user_role[]) from public, anon, authenticated;
grant execute on function walkindesk_private.company_ids_for_roles(public.user_role[]) to authenticated;

alter policy candidates_member_access on public.candidates
  using (company_id in (select walkindesk_private.company_ids_for_roles(array['owner', 'hr_manager']::public.user_role[])))
  with check (company_id in (select walkindesk_private.company_ids_for_roles(array['owner', 'hr_manager']::public.user_role[])));

alter policy resumes_member_read on storage.objects
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = 'walkins'
    and (storage.foldername(name))[2] in (
      select company_id::text from walkindesk_private.company_ids_for_roles(
        array['owner', 'hr_manager']::public.user_role[]
      ) as company_ids(company_id)
    )
  );

-- Keep members from granting themselves HR access. The onboarding policy still
-- permits the initial owner to claim a newly created company.
drop policy company_members_tenant_access on public.company_members;
create policy company_members_tenant_read on public.company_members
  for select to authenticated using (company_id in (select walkindesk_private.member_company_ids()));
create policy company_members_owner_access on public.company_members
  for all to authenticated
  using (company_id in (select walkindesk_private.company_ids_for_roles(array['owner']::public.user_role[])))
  with check (company_id in (select walkindesk_private.company_ids_for_roles(array['owner']::public.user_role[])));

-- Pass IDs in a POST body so large selections fit in a single update.
create function public.update_candidate_drive(
  target_company_id uuid,
  candidate_ids uuid[],
  target_stage public.candidate_stage,
  reason text default null,
  only_waiting boolean default false
)
returns integer
language plpgsql security invoker
set search_path = ''
as $$
declare
  updated_count integer;
begin
  if only_waiting and target_stage::text not in ('no_show', 'on_hold') then
    raise exception 'Invalid drive wrap-up stage';
  end if;

  update public.candidates
  set stage = target_stage,
      disposition_reason = coalesce(reason, disposition_reason)
  where company_id = target_company_id
    and id = any(candidate_ids)
    and (not only_waiting or stage in ('checked_in', 'screening'));

  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

revoke all on function public.update_candidate_drive(uuid, uuid[], public.candidate_stage, text, boolean)
  from public, anon, authenticated;
grant execute on function public.update_candidate_drive(uuid, uuid[], public.candidate_stage, text, boolean)
  to authenticated;

commit;
