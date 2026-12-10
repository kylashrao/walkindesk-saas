begin;

alter table public.companies
  add column if not exists logo_url text,
  add column if not exists logo_path text;

grant select (logo_url) on public.companies to anon, authenticated;
grant select (logo_path), update (logo_url, logo_path) on public.companies to authenticated;

-- Reuse the role lookup from 004. A membership row represents current membership.
create or replace function walkindesk_private.manages_company(target_company_id text)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1
    from walkindesk_private.company_ids_for_roles(array['owner', 'hr_manager']::public.user_role[]) as memberships(company_id)
    where memberships.company_id::text = target_company_id
  );
$$;

revoke all on function walkindesk_private.manages_company(text) from public, anon, authenticated;
grant execute on function walkindesk_private.manages_company(text) to authenticated;

drop policy if exists companies_member_update on public.companies;
create policy companies_member_update on public.companies
  for update to authenticated
  using (walkindesk_private.manages_company(id::text))
  with check (walkindesk_private.manages_company(id::text));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-logos', 'company-logos', true, 2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do update set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists company_logos_public_read on storage.objects;
create policy company_logos_public_read on storage.objects
  for select to anon, authenticated using (bucket_id = 'company-logos');

drop policy if exists company_logos_manager_insert on storage.objects;
create policy company_logos_manager_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'company-logos'
    and walkindesk_private.manages_company((storage.foldername(name))[1])
  );

drop policy if exists company_logos_manager_update on storage.objects;
create policy company_logos_manager_update on storage.objects
  for update to authenticated using (
    bucket_id = 'company-logos'
    and walkindesk_private.manages_company((storage.foldername(name))[1])
  ) with check (
    bucket_id = 'company-logos'
    and walkindesk_private.manages_company((storage.foldername(name))[1])
  );

drop policy if exists company_logos_manager_delete on storage.objects;
create policy company_logos_manager_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'company-logos'
    and walkindesk_private.manages_company((storage.foldername(name))[1])
  );

commit;
