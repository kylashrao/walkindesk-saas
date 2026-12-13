begin;

alter table public.companies
  add column if not exists plan_tier text not null default 'starter',
  add column if not exists billing_region text not null default 'US',
  add column if not exists plan_status text not null default 'trialing',
  add column if not exists event_pass_expires_at timestamptz,
  add column if not exists monthly_checkin_limit int default 25,
  add column if not exists max_active_qrs int default 1,
  add column if not exists max_locations int default 1;

alter table public.companies
  drop constraint if exists companies_plan_tier_check,
  drop constraint if exists companies_billing_region_check,
  drop constraint if exists companies_plan_status_check,
  add constraint companies_plan_tier_check check (plan_tier in ('starter','event_pass','growth','multi_site')),
  add constraint companies_billing_region_check check (billing_region in ('US','IN')),
  add constraint companies_plan_status_check check (plan_status in ('trialing','active','expired'));

grant select (plan_tier, billing_region, plan_status, event_pass_expires_at,
  monthly_checkin_limit, max_active_qrs, max_locations) on public.companies to authenticated;

alter table public.job_openings
  add column if not exists custom_questions jsonb not null default '[]';

alter table public.job_openings
  drop constraint if exists job_openings_custom_questions_check,
  add constraint job_openings_custom_questions_check
    check (jsonb_typeof(custom_questions) = 'array' and jsonb_array_length(custom_questions) <= 5);

alter table public.candidates
  add column if not exists resume_text_preview varchar(600),
  add column if not exists is_locked_overage boolean not null default false,
  add column if not exists screening_answers jsonb not null default '{}',
  add column if not exists sms_consent boolean not null default false,
  add column if not exists sms_consented_at timestamptz;

-- Keep the realtime row safe even for clients querying candidates directly.
create table if not exists walkindesk_private.locked_contacts (
  company_id uuid not null,
  candidate_id uuid primary key,
  check_in_date date not null,
  full_name text not null,
  email text,
  phone text,
  resume_path text check (resume_path is null or resume_path like 'walkins/' || company_id::text || '/_%'),
  resume_text_preview text,
  screening_answers jsonb not null
);

-- Release the draft's dependent foreign key before rebuilding its unique key.
alter table walkindesk_private.locked_contacts
  drop constraint if exists locked_contacts_company_id_candidate_id_fkey;

alter table public.candidates
  drop constraint if exists candidates_screening_answers_check,
  drop constraint if exists candidates_company_id_id_key,
  add constraint candidates_screening_answers_check check (jsonb_typeof(screening_answers) = 'object'),
  add constraint candidates_company_id_id_key unique (company_id, id);

alter table walkindesk_private.locked_contacts
  add constraint locked_contacts_company_id_candidate_id_fkey
    foreign key (company_id, candidate_id) references public.candidates(company_id, id)
    on delete cascade deferrable initially deferred;

alter table walkindesk_private.locked_contacts enable row level security;
revoke all on walkindesk_private.locked_contacts from public, anon, authenticated;
create index if not exists locked_daily on walkindesk_private.locked_contacts(company_id, check_in_date);

alter policy resumes_member_read on storage.objects using (
  bucket_id = 'resumes' and exists (
    select 1 from public.candidates c where c.resume_path = objects.name and not c.is_locked_overage
      and walkindesk_private.manages_company(c.company_id::text)
  )
);

revoke update on public.candidates from authenticated;
grant update (stage, rating, hr_notes, disposition_reason, last_notified_at, last_notification_type)
  on public.candidates to authenticated;

create or replace function public.select_company_plan(p_plan_tier text, p_billing_region text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  tenant uuid;
begin
  -- Same active membership ordering as AuthContext.
  select company_id into tenant from public.company_members
    where user_id = auth.uid() order by created_at, id limit 1;
  if tenant is null or not walkindesk_private.manages_company(tenant::text) then
    raise exception 'HR membership required';
  end if;
  update public.companies set plan_tier = p_plan_tier, billing_region = p_billing_region,
    plan_status = 'trialing',
    event_pass_expires_at = case when p_plan_tier = 'event_pass' then now() + interval '7 days' end,
    monthly_checkin_limit = case p_plan_tier when 'starter' then 25 when 'growth' then 500 end,
    max_active_qrs = case p_plan_tier when 'starter' then 1 when 'growth' then 5 end,
    max_locations = case when p_plan_tier <> 'multi_site' then 1 end
    where id = tenant;

  update public.candidates c set is_locked_overage = false, full_name = l.full_name,
    phone = l.phone, email = l.email, resume_path = l.resume_path,
    resume_text_preview = l.resume_text_preview, screening_answers = l.screening_answers
    from walkindesk_private.locked_contacts l
    where c.company_id = tenant and l.company_id = tenant and c.id = l.candidate_id;
  delete from walkindesk_private.locked_contacts where company_id = tenant;
end;
$$;
revoke all on function public.select_company_plan(text,text) from public, anon;
grant execute on function public.select_company_plan(text,text) to authenticated;

create or replace function walkindesk_private.validate_questions()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  q jsonb;
  labels text[] := '{}';
begin
  if tg_op = 'INSERT' and new.custom_questions = '[]' then return new; end if;
  if not walkindesk_private.manages_company(new.company_id::text) then
    raise exception 'HR membership required';
  end if;
  if new.custom_questions = '[]' then return new; end if;
  if not exists (
    select 1 from public.companies where id = new.company_id and plan_status <> 'expired'
      and (plan_tier in ('growth','multi_site') or (plan_tier = 'event_pass' and event_pass_expires_at > now()))
  ) then raise exception 'An eligible plan and HR membership are required'; end if;
  for q in select value from jsonb_array_elements(new.custom_questions) loop
    if jsonb_typeof(q->'label') is distinct from 'string' or btrim(q->>'label') = ''
      or q->>'label' = any(labels) or coalesce(q->>'type','') not in ('boolean','single-select','short-text')
      or (q->>'type' = 'single-select' and (
        jsonb_typeof(q->'options') is distinct from 'array' or jsonb_array_length(q->'options') < 2
        or exists (select from jsonb_array_elements(q->'options') o where jsonb_typeof(o) <> 'string' or btrim(o #>> '{}') = '')
      )) then raise exception 'Use unique questions and valid choices'; end if;
    labels := array_append(labels, q->>'label');
  end loop;
  return new;
end;
$$;
drop trigger if exists validate_questions on public.job_openings;
create trigger validate_questions before insert or update of custom_questions, company_id on public.job_openings
  for each row
  execute function walkindesk_private.validate_questions();

-- Serialize admissions and plan changes per company. Runs after set_check_in_date.
create or replace function walkindesk_private.apply_checkin_plan()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  tenant public.companies%rowtype;
  quota int;
  month_start date;
begin
  select * into strict tenant from public.companies where id = new.company_id for update;
  quota := tenant.monthly_checkin_limit;
  if tenant.plan_status = 'expired' or (tenant.plan_tier = 'event_pass'
    and coalesce(tenant.event_pass_expires_at <= now(), true)) then
    quota := 25;
  elsif tenant.plan_tier in ('event_pass','multi_site') then
    quota := null;
  end if;
  month_start := date_trunc('month',new.check_in_date::timestamp)::date;
  new.sms_consented_at := case when new.sms_consent then now() end;
  new.is_locked_overage := quota is not null and quota <= (
    select count(*) from public.candidates where company_id = new.company_id
      and check_in_date >= month_start and check_in_date < month_start + interval '1 month'
  );

  -- The original unique indexes still protect visible contacts. Check both
  -- sets under the same company lock before moving overage data out of the row.
  if not new.is_possible_duplicate and exists (
    select from (
      select email, phone from walkindesk_private.locked_contacts
        where company_id = new.company_id and check_in_date = new.check_in_date
      union all
      select email, phone from public.candidates where new.is_locked_overage
        and company_id = new.company_id and check_in_date = new.check_in_date and not is_possible_duplicate
    ) d where lower(btrim(d.email)) = nullif(lower(btrim(new.email)), '')
      or regexp_replace(d.phone,'[^0-9]','','g') = nullif(regexp_replace(new.phone,'[^0-9]','','g'),'')
  ) then raise unique_violation using message = 'candidates_daily_phone_key'; end if;

  if new.is_locked_overage then
    insert into walkindesk_private.locked_contacts values (new.company_id, new.id, new.check_in_date,
      new.full_name, new.email, new.phone, new.resume_path, new.resume_text_preview, new.screening_answers);
    new.full_name := split_part(btrim(new.full_name), ' ', 1);
    new.email := null;
    new.phone := null;
    new.resume_path := null;
    new.resume_text_preview := null;
    new.screening_answers := '{}';
  end if;
  return new;
end;
$$;
drop trigger if exists verify_checkin_plan on public.candidates;
create trigger verify_checkin_plan before insert on public.candidates
  for each row execute function walkindesk_private.apply_checkin_plan();
revoke all on function walkindesk_private.apply_checkin_plan(), walkindesk_private.validate_questions() from public, anon, authenticated;

create or replace function public.public_check_in(p_company_slug text, p_job_slug text, p_candidate jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  tenant uuid;
  opening uuid;
  questions jsonb := '[]';
  answers jsonb;
  entry public.candidates%rowtype;
  token text;
begin
  select id into strict tenant from public.companies where slug = p_company_slug and is_active for update;
  if p_job_slug is not null then
    select id, custom_questions into strict opening, questions from public.job_openings
      where company_id = tenant and slug = p_job_slug and is_active for share;
  end if;
  entry := jsonb_populate_record(null::public.candidates, p_candidate);
  if entry.consent_accepted is not true or coalesce(btrim(entry.full_name),'') = ''
    or coalesce(btrim(entry.email),'') = '' or coalesce(entry.phone,'') !~ '[0-9]'
    or entry.company_id is distinct from tenant or entry.job_opening_id is distinct from opening
    or (entry.resume_path is not null and entry.resume_path not like 'walkins/' || tenant::text || '/_%')
    then raise exception 'Invalid application'; end if;
  -- Ignore unknown or stale fields if the organizer edited the form mid-check-in.
  select coalesce(jsonb_object_agg(q->>'label', a.value), '{}') into answers
    from jsonb_array_elements(questions) q
    cross join lateral (select entry.screening_answers -> (q->>'label') as value) a
    where case q->>'type'
      when 'boolean' then jsonb_typeof(a.value) = 'boolean'
      when 'single-select' then jsonb_typeof(a.value) = 'string' and (q->'options') ? (a.value #>> '{}')
      when 'short-text' then jsonb_typeof(a.value) = 'string' and length(a.value #>> '{}') <= 250
    end;

  token := 'WI-' || lpad(floor(random() * 90000000 + 10000000)::text,8,'0');
  insert into public.candidates (company_id, job_opening_id, token_code, full_name, phone, email,
    total_experience_yrs, current_ctc, expected_ctc, notice_period_days, skills, resume_path,
    resume_text_preview, consent_accepted, screening_answers, sms_consent)
  values (tenant, opening, token, entry.full_name, entry.phone, entry.email, entry.total_experience_yrs,
    entry.current_ctc, entry.expected_ctc, entry.notice_period_days, coalesce(entry.skills,'{}'),
    entry.resume_path, entry.resume_text_preview, true, answers, coalesce(entry.sms_consent,false));
  return token;
end;
$$;
revoke all on function public.public_check_in(text,text,jsonb) from public, authenticated;
grant execute on function public.public_check_in(text,text,jsonb) to anon;

commit;
