begin;

-- Experience and skills already use total_experience_yrs and skills.
alter table public.candidates
  add column if not exists resume_text_preview varchar(600);

grant insert (resume_text_preview) on public.candidates to anon;

update storage.buckets
set allowed_mime_types = array_append(allowed_mime_types, 'text/plain')
where id = 'resumes' and not ('text/plain' = any(allowed_mime_types));

drop policy if exists resumes_public_txt_upload on storage.objects;
create policy resumes_public_txt_upload on storage.objects
  for insert to anon with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = 'walkins'
    and lower(storage.extension(name)) = 'txt'
    and exists (
      select 1 from public.companies
      where companies.id::text = (storage.foldername(objects.name))[2]
        and companies.is_active
    )
  );

commit;
