-- Cheap observation: no application-row scans, SQL text, resets or maintenance.
-- Compare two samples; counters are cumulative and stats_reset must match.
select now() as observed_at, stats_reset,
       blks_read, blks_hit, temp_files, temp_bytes,
       tup_inserted, tup_updated, tup_deleted, deadlocks
from pg_stat_database
where datname = current_database();
