import {readFileSync} from 'node:fs';
import {database as assessedDatabase,configure,blueprintId,id,scopes,installAudio,installTaskSets,assessedAudioMigration,audioProgressMigration} from './assessed-audio-db.mjs';
import {installAnswerRecovery} from './answer-recovery-db.mjs';
export * from './assessed-audio-db.mjs';
export const exactNumberMigration = 'supabase/updates/sql/20261128130813_exact_number.sql';
export const definition = {schemaVersion:'haiedu-exact-number-v1',locale:'hy',label:'Պատասխան',maxLength:160};
export const key = {schemaVersion:definition.schemaVersion,value:'1/2'};
export const response = (value='0,5') => ({schemaVersion:definition.schemaVersion,value});
export async function installExactNumber(db) {
  const exists = async name => (await db.query('select to_regclass($1) is not null present',[name])).rows[0].present;
  if (!await exists('public.learning_audio_versions')) await installAudio(db);
  if (!await exists('public.learning_task_set_versions')) await installTaskSets(db);
  if (!await exists('public.learning_assessed_audio')) {
    await db.exec(readFileSync(assessedAudioMigration,'utf8'));
    await db.exec(readFileSync(audioProgressMigration,'utf8'));
  }
  if (!await exists('private.learning_answer_receipts')) {
    await installAnswerRecovery(db);
    await db.exec(readFileSync('supabase/migrations/20261106175539_hint_state_recovery.sql','utf8'));
  }
  await db.exec(readFileSync(exactNumberMigration,'utf8'));
}
export async function database(options={}) {
  const db=await assessedDatabase(options);
  try {await installExactNumber(db);return db;} catch(error) {await db.close();throw error;}
}
export async function configureExactNumber(db,idx=0,mode='diagnostic') {
  const policy=await configure(db,idx,mode);
  Object.assign(policy,{schemaVersion:'haiedu-assessment-policy-v5',scoringStrategy:'normalized-item-score-v1',responseTypes:['single_choice','true_false','exact_number'],responseCapabilities:{exact_number:definition.schemaVersion},itemWeight:1});
  await db.query("update assessment_blueprints set configuration_snapshot=jsonb_set(configuration_snapshot,'{assessmentPolicy}',$2) where id=$1",[blueprintId(idx,mode),JSON.stringify(policy)]);
  await db.query("update learning_model_configurations set configuration=jsonb_set(configuration,'{assessmentPolicyContracts}',configuration->'assessmentPolicyContracts'||jsonb_build_array($2::jsonb)) where id=$1",[id(scopes[idx].model),JSON.stringify(policy)]);
  const items=(await db.query('select item_id from assessment_blueprint_items where assessment_blueprint_id=$1',[blueprintId(idx,mode)])).rows;
  for(const {item_id} of items) {
    await db.query("update items set item_type='exact_number',config=jsonb_build_object('responseDefinition',$2::jsonb) where id=$1",[item_id,JSON.stringify(definition)]);
    await db.query('delete from item_options where item_id=$1',[item_id]);
    await db.query('update item_answer_keys set answer=$2 where item_id=$1',[item_id,JSON.stringify(key)]);
  }
  return policy;
}
