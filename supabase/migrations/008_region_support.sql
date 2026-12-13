begin;

alter table public.companies add column if not exists region text;
alter table public.job_openings add column if not exists region text;
alter table public.candidates
  add column if not exists region text,
  add column if not exists check_in_location text;

-- Billing is a one-time hint. Future trial changes must not move existing sites.
update public.companies set region = case
  when billing_region = 'IN' or time_zone in ('Asia/Kolkata','Asia/Calcutta') then 'IN'
  when time_zone = 'Europe/London' then 'UK'
  when time_zone like 'Australia/%' then 'AU'
  when time_zone in ('America/Toronto','America/Vancouver','America/Edmonton','America/Halifax',
    'America/Winnipeg','America/St_Johns','America/Regina') then 'CA'
  else billing_region end
where region is null;

update public.job_openings j set region = c.region
from public.companies c where c.id = j.company_id and j.region is null;

update public.candidates a set region = j.region,
  check_in_location = coalesce(nullif(btrim(j.location), ''), case when j.region = c.region then c.city end)
from public.job_openings j join public.companies c on c.id = j.company_id
where a.region is null and a.company_id = c.id and a.job_opening_id = j.id;

update public.candidates a set region = c.region, check_in_location = c.city
from public.companies c where a.company_id = c.id and a.region is null;

alter table public.companies
  alter column region set default 'US',
  alter column region set not null,
  drop constraint if exists companies_region_check,
  drop constraint if exists companies_billing_region_check,
  add constraint companies_region_check check (region in ('US','UK','CA','AU','IN')),
  add constraint companies_billing_region_check check (billing_region in ('US','UK','CA','AU','IN'));

alter table public.job_openings
  alter column region set not null,
  drop constraint if exists job_openings_region_check,
  add constraint job_openings_region_check check (region in ('US','UK','CA','AU','IN'));

alter table public.candidates
  alter column region set not null,
  drop constraint if exists candidates_region_check,
  add constraint candidates_region_check check (region in ('US','UK','CA','AU','IN'));

grant select (region) on public.companies to anon, authenticated;
grant insert (region), update (region) on public.companies to authenticated;

alter policy job_openings_member_access on public.job_openings
  using (walkindesk_private.manages_company(company_id::text))
  with check (walkindesk_private.manages_company(company_id::text));

-- Older clients omit region. Resolve defaults before NOT NULL checks.
create or replace function walkindesk_private.default_job_region()
returns trigger language plpgsql set search_path = '' as $$
begin
  select region into strict new.region from public.companies where id = new.company_id;
  return new;
end;
$$;

drop trigger if exists default_job_region on public.job_openings;
create trigger default_job_region before insert on public.job_openings
  for each row when (new.region is null)
  execute function walkindesk_private.default_job_region();

-- A job's site is authoritative even when the client supplied another region.
-- Snapshot the location so editing a branch never rewrites historical exports.
create or replace function walkindesk_private.set_check_in_region()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  default_region text;
  city_name text;
begin
  select region, city into strict default_region, city_name
    from public.companies where id = new.company_id;
  new.check_in_location := null;
  if new.job_opening_id is not null then
    select region, nullif(btrim(location), '') into strict new.region, new.check_in_location
      from public.job_openings where company_id = new.company_id and id = new.job_opening_id;
  else
    new.region := coalesce(nullif(upper(btrim(new.region)), ''), default_region);
  end if;
  if new.region = default_region then
    new.check_in_location := coalesce(new.check_in_location, city_name);
  end if;
  return new;
end;
$$;

drop trigger if exists set_check_in_region on public.candidates;
create trigger set_check_in_region before insert on public.candidates
  for each row execute function walkindesk_private.set_check_in_region();

revoke all on function walkindesk_private.default_job_region(),
  walkindesk_private.set_check_in_region() from public, anon, authenticated;

-- The existing select_company_plan RPC stores the expanded billing_region unchanged.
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
    resume_text_preview, consent_accepted, screening_answers, sms_consent, region)
  values (tenant, opening, token, entry.full_name, entry.phone, entry.email, entry.total_experience_yrs,
    entry.current_ctc, entry.expected_ctc, entry.notice_period_days, coalesce(entry.skills,'{}'),
    entry.resume_path, entry.resume_text_preview, true, answers, coalesce(entry.sms_consent,false), entry.region);
  return token;
end;
$$;
revoke all on function public.public_check_in(text,text,jsonb) from public, authenticated;
grant execute on function public.public_check_in(text,text,jsonb) to anon;

commit;
