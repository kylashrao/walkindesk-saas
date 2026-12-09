begin;

alter table public.candidates
  add column last_notified_at timestamptz,
  add column last_notification_type text check (
    last_notification_type in ('shortlisted', 'on_hold', 'not_selected', 'custom')
  ),
  add constraint candidate_notification_fields_pair check (
    (last_notified_at is null) = (last_notification_type is null)
  );

commit;
