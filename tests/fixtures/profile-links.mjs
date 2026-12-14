// Owner-side seed for the isolated profileSchool fixture only. The two
// decisions have synthetic IDs and digests and convey no publication rights.
import {readFileSync} from 'node:fs';
import {id} from './year-lifecycle-db.mjs';

export const profileLinksSQL=readFileSync('supabase/releases/sprint-23/01-links.sql','utf8');

export async function installProfileLinks(db) {
  await db.exec(profileLinksSQL);
  await db.exec(`insert into private.prerequisite_links_23
      (source_release,source_skill,target_release,target_skill,version,decision,decision_id,review_sha256)
    values ('${id(380)}','${id(780)}','${id(381)}','${id(781)}',1,'approve','${id(237801)}',repeat('a',64)),
           ('${id(381)}','${id(781)}','${id(382)}','${id(782)}',1,'approve','${id(237802)}',repeat('b',64));`);
}
