begin;

grant insert (token_code, consent_timestamp) on public.candidates to anon;

alter table public.companies add column time_zone text not null default 'UTC';
alter table public.candidates add column check_in_date date;

-- Keep existing records intact while including historical check-ins in duplicate detection.
update public.candidates as candidate
set check_in_date = (candidate.created_at at time zone company.time_zone)::date
from public.companies as company
where company.id = candidate.company_id;

-- Existing installations can already have duplicates. Mark subsequent rows as
-- possible duplicates before adding the unique indexes for canonical check-ins.
with ranked as (
  select id,
    row_number() over (
      partition by company_id, check_in_date, nullif(lower(btrim(email)), '')
      order by created_at, id
    ) as email_rank,
    row_number() over (
      partition by company_id, check_in_date, nullif(regexp_replace(phone, '[^0-9]', '', 'g'), '')
      order by created_at, id
    ) as phone_rank
  from public.candidates
  where not is_possible_duplicate
)
update public.candidates as candidate
set is_possible_duplicate = true
from ranked
where candidate.id = ranked.id
  and ((nullif(lower(btrim(candidate.email)), '') is not null and ranked.email_rank > 1)
    or (nullif(regexp_replace(candidate.phone, '[^0-9]', '', 'g'), '') is not null and ranked.phone_rank > 1));

create unique index candidates_daily_email_key on public.candidates
  (company_id, check_in_date, (nullif(lower(btrim(email)), '')))
  where not is_possible_duplicate;

create unique index candidates_daily_phone_key on public.candidates
  (company_id, check_in_date, (nullif(regexp_replace(phone, '[^0-9]', '', 'g'), '')))
  where not is_possible_duplicate;

create function walkindesk_private.set_check_in_date()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  select (new.created_at at time zone company.time_zone)::date into new.check_in_date
  from public.companies as company
  where company.id = new.company_id;

  if tg_op = 'INSERT' and new.consent_accepted then
    new.consent_timestamp := now();
  end if;
  return new;
end;
$$;

revoke all on function walkindesk_private.set_check_in_date() from public, anon, authenticated;

create trigger set_check_in_date
before insert or update of company_id, created_at, check_in_date on public.candidates
for each row execute function walkindesk_private.set_check_in_date();

commit;
