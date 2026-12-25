-- Run only when a health-counter delta justifies query-level investigation.
-- Supabase installs this extension in extensions on the investigated project.
-- showtext=false avoids loading/materializing all stored SQL strings. A LIMIT
-- on the ordinary view does not avoid that cost. This query calls it only once.
select queryid::text, userid, calls, total_exec_time,
       shared_blks_read, shared_blks_hit, temp_blks_read, temp_blks_written
from extensions.pg_stat_statements(false)
where dbid = (select oid from pg_database where datname = current_database())
order by temp_blks_written desc
limit 15;
