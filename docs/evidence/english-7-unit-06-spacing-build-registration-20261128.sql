-- Prepared reviewed-build registration; execute only for the specifically
-- approved phone-spacing release. Unit6 content is already published separately.
begin;
do $registration$
declare before_rows jsonb; after_rows jsonb;
begin
 select coalesce(jsonb_agg(to_jsonb(b) order by build_id),'[]'::jsonb) into before_rows from private.client_failure_builds b;
 if exists(select 1 from private.client_failure_builds where build_id='3df0daca7052320836da995a2cd203de8580ec7249b8075520b178e7c8ea089f') then raise exception 'build_already_registered_read_receipt_before_any_renewal';end if;
 insert into private.client_failure_builds(build_id,expires_at) values('3df0daca7052320836da995a2cd203de8580ec7249b8075520b178e7c8ea089f',clock_timestamp()+interval '30 days');
 select coalesce(jsonb_agg(to_jsonb(b) order by build_id),'[]'::jsonb) into after_rows from private.client_failure_builds b where build_id<>'3df0daca7052320836da995a2cd203de8580ec7249b8075520b178e7c8ea089f';
 if after_rows<>before_rows then raise exception 'earlier_build_registrations_changed';end if;
end $registration$;
select to_jsonb(b) as registered_build,clock_timestamp() as verified_at from private.client_failure_builds b where build_id='3df0daca7052320836da995a2cd203de8580ec7249b8075520b178e7c8ea089f';
commit;
