-- Prepared for review only; not executed. Specific owner approval is required.
-- Register only the exact reviewed/released browser build; retain all earlier registrations.
insert into private.client_failure_builds(build_id,expires_at) values ('ff303f55d48ede4ba9bdbae5b3294a90e950079ebd74528ddeb27306517f3012',clock_timestamp()+interval '30 days') on conflict(build_id) do update set expires_at=excluded.expires_at;
