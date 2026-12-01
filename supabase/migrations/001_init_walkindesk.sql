begin;

create type public.user_role as enum ('owner', 'hr_manager', 'interviewer');

create type public.candidate_stage as enum (
  'checked_in', 'screening', 'interview', 'selected', 'on_hold', 'rejected'
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  city text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  onboarding_user_id uuid default auth.uid() references auth.users (id) on delete set null
);

create table public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.user_role not null,
  created_at timestamptz not null default now(),
  unique (company_id, user_id)
);

create table public.job_openings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  title text not null,
  slug text not null,
  department text,
  location text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, slug),
  unique (company_id, id)
);

create table public.candidates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  job_opening_id uuid,
  token_code text not null unique default gen_random_uuid()::text,
  full_name text not null,
  email text,
  phone text,
  total_experience_yrs numeric,
  current_ctc numeric,
  expected_ctc numeric,
  notice_period_days integer,
  skills text[] not null default '{}',
  resume_path text,
  consent_accepted boolean not null default false,
  consent_timestamp timestamptz,
  is_possible_duplicate boolean not null default false,
  stage public.candidate_stage not null default 'checked_in',
  rating numeric,
  hr_notes text,
  created_at timestamptz not null default now(),
  foreign key (company_id, job_opening_id)
    references public.job_openings (company_id, id) on delete set null (job_opening_id),
  check (resume_path is null or resume_path like 'walkins/' || company_id::text || '/_%')
);

create index candidates_company_created_at_idx
  on public.candidates (company_id, created_at desc);

create index candidates_company_phone_email_idx
  on public.candidates (company_id, phone, email);

alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.job_openings enable row level security;
alter table public.candidates enable row level security;

-- Keep policy helpers outside the schemas exposed by the Data API.
create schema walkindesk_private;
revoke all on schema walkindesk_private from public;
grant usage on schema walkindesk_private to authenticated;

-- Reading membership as the table owner avoids recursive RLS on company_members.
create function walkindesk_private.member_company_ids()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select company_id from public.company_members where user_id = (select auth.uid());
$$;

create function walkindesk_private.can_claim_owner(target_company_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.companies
    where id = target_company_id and onboarding_user_id = (select auth.uid())
  );
$$;

create function walkindesk_private.complete_company_onboarding()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.companies
  set onboarding_user_id = null
  where id = new.company_id and onboarding_user_id = new.user_id;
  return new;
end;
$$;

create trigger complete_company_onboarding
after insert on public.company_members
for each row when (new.role = 'owner')
execute function walkindesk_private.complete_company_onboarding();

create function walkindesk_private.stamp_candidate_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.consent_accepted then
    new.consent_timestamp := null;
  elsif new.consent_timestamp is null then
    new.consent_timestamp := now();
  end if;
  return new;
end;
$$;

create trigger stamp_candidate_consent
before insert or update on public.candidates
for each row execute function walkindesk_private.stamp_candidate_consent();

revoke all on all functions in schema walkindesk_private from public, anon, authenticated;
grant execute on function walkindesk_private.member_company_ids() to authenticated;
grant execute on function walkindesk_private.can_claim_owner(uuid) to authenticated;

-- Supabase projects can grant broad table access by default.
revoke all on public.companies, public.company_members, public.job_openings, public.candidates
  from public, anon, authenticated;
grant select (id, name, slug, logo_url, city, is_active, created_at)
  on public.companies to anon, authenticated;
grant insert (id, name, slug, logo_url, city, is_active),
  update (name, slug, logo_url, city, is_active), delete
  on public.companies to authenticated;
grant select, insert, update, delete
  on public.company_members, public.job_openings, public.candidates to authenticated;
grant select on public.job_openings to anon;
grant insert (
  company_id, job_opening_id, full_name, email, phone, total_experience_yrs,
  current_ctc, expected_ctc, notice_period_days, skills, resume_path, consent_accepted
) on public.candidates to anon;

create policy companies_public_read on public.companies
  for select to anon using (is_active);

create policy companies_member_read on public.companies
  for select to authenticated using (
    id in (select walkindesk_private.member_company_ids())
    or onboarding_user_id = (select auth.uid())
  );

create policy companies_onboarding_insert on public.companies
  for insert to authenticated with check (onboarding_user_id = (select auth.uid()));

create policy companies_member_update on public.companies
  for update to authenticated
  using (id in (select walkindesk_private.member_company_ids()))
  with check (id in (select walkindesk_private.member_company_ids()));

create policy companies_member_delete on public.companies
  for delete to authenticated using (id in (select walkindesk_private.member_company_ids()));

create policy company_members_tenant_access on public.company_members
  for all to authenticated
  using (company_id in (select walkindesk_private.member_company_ids()))
  with check (company_id in (select walkindesk_private.member_company_ids()));

-- Allow INSERT RETURNING for the first membership before it is visible to
-- the membership helper's statement snapshot.
create policy company_members_self_read on public.company_members
  for select to authenticated using (user_id = (select auth.uid()));

create policy company_members_onboarding_owner on public.company_members
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and role = 'owner'
    and walkindesk_private.can_claim_owner(company_id)
  );

create policy job_openings_member_access on public.job_openings
  for all to authenticated
  using (company_id in (select walkindesk_private.member_company_ids()))
  with check (company_id in (select walkindesk_private.member_company_ids()));

create policy job_openings_public_read on public.job_openings
  for select to anon using (
    is_active and exists (
      select 1 from public.companies where companies.id = job_openings.company_id
        and companies.is_active
    )
  );

create policy candidates_member_access on public.candidates
  for all to authenticated
  using (company_id in (select walkindesk_private.member_company_ids()))
  with check (company_id in (select walkindesk_private.member_company_ids()));

create policy candidates_public_insert on public.candidates
  for insert to anon with check (
    consent_accepted
    and exists (
      select 1 from public.companies where companies.id = candidates.company_id
        and companies.is_active
    )
    and (
      job_opening_id is null or exists (
        select 1 from public.job_openings
        where job_openings.id = candidates.job_opening_id
          and job_openings.company_id = candidates.company_id
          and job_openings.is_active
      )
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes', 'resumes', false, 5000000,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy resumes_public_upload on storage.objects
  for insert to anon with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = 'walkins'
    and lower(storage.extension(name)) in ('pdf', 'doc', 'docx')
    and exists (
      select 1 from public.companies
      where companies.id::text = (storage.foldername(objects.name))[2]
        and companies.is_active
    )
  );

create policy resumes_member_read on storage.objects
  for select to authenticated using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = 'walkins'
    and (storage.foldername(name))[2] in (
      select company_id::text
      from walkindesk_private.member_company_ids() as member_companies(company_id)
    )
  );

commit;
