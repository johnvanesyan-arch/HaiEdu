-- Step 4 of 4, separately and with John's approval, only after forward.sql is installed, the seven functions are deployed
-- and read back, and the new pages are live. Adds one line to the switch log and changes nothing else.
--   Pass: at least 15 of the 18 questions on S01-S06 and S08-S10, one or more right in each. S07 is shown separately.
-- A check that is already open is still scored by the rule it started with.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';

DO $switch$
DECLARE done jsonb;
BEGIN
 IF current_user<>'postgres' OR current_setting('server_version_num')::integer/10000<>17 THEN RAISE EXCEPTION 'unit_1_rule_wrong_target'; END IF;
 IF service_legacy_mastery_active_rule('PHY7-U01')->>'ruleVersion' IS DISTINCT FROM 'phy7-u01-v1'
 THEN RAISE EXCEPTION 'unit_1_rule_already_switched'; END IF;
 done := service_activate_legacy_mastery_rule('PHY7-U01','phy7-u01-i2-v1','physics-7-u01-pass-rule-1/activate','Owner decision I-2 of 20 November 2026.');
 IF done->>'ruleVersion' IS DISTINCT FROM 'phy7-u01-i2-v1' THEN RAISE EXCEPTION 'unit_1_rule_switch_failed'; END IF;
END;
$switch$;

COMMIT;
