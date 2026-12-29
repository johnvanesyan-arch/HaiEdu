-- Returns new Unit 1 final checks to the earlier rule, separately and with John's approval. Works at any time.
-- Adds one line to the switch log. Open checks and saved results keep the rule they started with.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';

DO $switch$
DECLARE done jsonb;
BEGIN
 IF current_user<>'postgres' OR current_setting('server_version_num')::integer/10000<>17 THEN RAISE EXCEPTION 'unit_1_rule_wrong_target'; END IF;
 IF service_legacy_mastery_active_rule('PHY7-U01')->>'ruleVersion' IS DISTINCT FROM 'phy7-u01-i2-v1'
 THEN RAISE EXCEPTION 'unit_1_rule_already_switched'; END IF;
 done := service_activate_legacy_mastery_rule('PHY7-U01','phy7-u01-v1','physics-7-u01-pass-rule-1/deactivate','Return to the earlier Unit 1 rule.');
 IF done->>'ruleVersion' IS DISTINCT FROM 'phy7-u01-v1' THEN RAISE EXCEPTION 'unit_1_rule_switch_failed'; END IF;
END;
$switch$;

COMMIT;
