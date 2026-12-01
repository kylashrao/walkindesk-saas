# WalkInDesk SaaS

## Tenant isolation

- Give tenant-owned records a required `company_id` and enforce that related records belong to the same company.
- Enable Supabase Row-Level Security (RLS) on tenant-owned tables. Scope HR reads and writes to companies where the authenticated user has an authorized HR membership. Apply the same company scope to realtime subscriptions, resume storage access, and CSV exports.
- Resolve public company and job slugs on the server and verify that a selected job belongs to the resolved company. Grant anonymous users only the access needed to submit an application. Keep candidate records and resumes private, and keep privileged Supabase credentials on the server.

## Public application routes

- Serve `/apply/:companySlug` and `/apply/:companySlug/:jobSlug` without requiring authentication.
- Require explicit consent through an unchecked checkbox and validate consent when processing the submission.
- Detect repeat check-ins for the same candidate, company, and local calendar day. Use the company's timezone and enforce the duplicate check atomically so concurrent submissions cannot create two check-ins.
- Accept resumes up to 5 MB. Validate size before upload and enforce the limit on the server or storage layer. Store resumes in a private bucket.

## HR dashboard

- Protect `/dashboard` with authentication and an authorized HR manager membership. Enforce tenant access in Supabase as well as in the UI.
- Show realtime candidate updates for the active company, support valid stage status transitions, and let HR managers record and review candidate scorecards.
- Provide CSV export of authorized candidate data for the active company.

## UI and accessibility

- Build a clean, responsive interface for phone, tablet, and desktop layouts.
- Support light and dark modes with high contrast for text, controls, and focus indicators. Keep forms keyboard accessible and use text alongside color to communicate status and errors.
