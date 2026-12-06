begin;

-- These inquiries go to WalkInDesk staff and are separate from tenant records.
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  email text not null check (char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  topic text not null check (topic in ('setup', 'check_in', 'account', 'sales', 'general')),
  recipient_email text generated always as (
    case when topic in ('setup', 'check_in', 'account') then 'support@walkindeskapp.com'
      else 'hello@walkindeskapp.com' end
  ) stored,
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  created_at timestamptz not null default now()
);

alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from public, anon, authenticated;
grant select on public.contact_messages to service_role;
grant insert (name, email, topic, message) on public.contact_messages to authenticated;

drop policy if exists contact_messages_submit on public.contact_messages;
create policy contact_messages_submit on public.contact_messages
  for insert to authenticated with check (sender_id = (select auth.uid()));

commit;
