import {readFileSync} from 'node:fs';
import {fixtureSQL} from './year-lifecycle-db.mjs';
import {classroomSQL} from './year-classrooms-db.mjs';
const step=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
const staff=readFileSync('supabase/migrations/0093_sprint_14b_staff_provisioning.sql','utf8')
  .split('create table public.teacher_subject_authorizations')[0];
export const transitionSQL=fixtureSQL+staff+step('02-progression')+step('02-setup')+classroomSQL+step('04-enrollment')+
  step('05-year-context')+step('06-workspace')+step('10-transitions');
