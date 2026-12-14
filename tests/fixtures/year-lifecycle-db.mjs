// Owned, isolated relational fixture. Real Sprint 14 year, membership,
// assignment, invitation and enrollment constraints with synthetic identities.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const migration = (file, start = '', end = '') => {
  const source = readFileSync('supabase/migrations/' + file + '.sql', 'utf8');
  const left = start ? source.indexOf(start) : 0;
  const right = end ? source.indexOf(end, left) : source.length;
  if (left < 0 || right <= left) throw new Error('Fixture migration section missing in ' + file);
  return source.slice(left, right);
};
export const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const uuid = n => "'" + id(n) + "'";

export const schemaSQL = `
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create schema private;
create schema extensions;
create extension pgcrypto with schema extensions;
create function auth.uid() returns uuid language sql as $$select null::uuid$$;
create table auth.users(id uuid primary key, banned_until timestamptz, deleted_at timestamptz,
  is_anonymous boolean not null default false);
create table auth.sessions(id uuid primary key, user_id uuid not null references auth.users,
  aal text, not_after timestamptz, factor_id uuid);
create type public.user_role as enum ('student','teacher','parent','admin','content_admin','school_admin');
create type public.content_status as enum ('draft','review','published','archived');
create table profiles(id uuid primary key, role public.user_role not null, account_status text default 'active', display_name text);
create table schools(id uuid primary key, name text not null, school_code text not null);
create table subjects(id uuid primary key, code text unique, name_hy text, status public.content_status default 'published');
create table grades(id uuid primary key, grade_number smallint unique, label_hy text);
create table subject_programs(id uuid primary key, subject_id uuid references subjects, grade_id uuid references grades,
  status public.content_status default 'published', effective_from date, effective_to date);
create table classes(id uuid primary key default gen_random_uuid(), school_id uuid references schools,
  teacher_id uuid not null references profiles, subject_id uuid not null references subjects, grade_id uuid not null references grades,
  name text not null, academic_year text, created_at timestamptz default now(), join_code text, is_active boolean default true);
create table curriculum_releases(id uuid primary key default gen_random_uuid(), subject_program_id uuid references subject_programs,
  status text not null, effective_from date, effective_to date, activated_at timestamptz);
create table curriculum_release_units(curriculum_release_id uuid references curriculum_releases, unit_id uuid,
  unit_code_snapshot text, title_hy_snapshot text, sequence_order_snapshot integer, primary key(curriculum_release_id,unit_id));
create table learning_sessions(id uuid primary key default gen_random_uuid(), student_id uuid references profiles, school_id uuid,
  academic_year_id uuid, class_id uuid, mode text, status text, started_at timestamptz default now(), completed_at timestamptz);
${migration('0012_live_session_gate')}
${migration('0080_sprint_14a_academic_identity_foundation')}
${migration('0083_sprint_14b_targeted_invitations','','create function public.service_issue_institutional_invitation_14b')}
${migration('0086_sprint_14b_membership_termination','','create function public.service_end_institutional_enrollment_14b')}
${migration('0093_sprint_14b_staff_provisioning','create table public.teacher_subject_authorizations','create function public.service_authorize_staff_invite_14b')}
${migration('0094_sprint_14b_teacher_subject_enforcement')}
${migration('0097_sprint_14b_assignment_guard_privilege')}
${migration('0107_school_admin_archiving','','create or replace function public.service_set_school_year_archived_14b')}
${migration('0108_sprint_14c_student_onboarding_context','','create table public.student_account_acceptances')}
${migration('20260926211500_restore_institutional_join_codes','','create index if not exists institutional_join_codes_pending_scope_idx')}
`;

export const foundationSQL = readFileSync('supabase/releases/sprint-18-5/01-foundation.sql','utf8');
export const seedSQL = `
insert into schools values (${uuid(1)},'School one','ONE'), (${uuid(2)},'School two','TWO');
insert into grades values (${uuid(41)},7,'7'),(${uuid(42)},8,'8');
insert into subjects(id,code,name_hy) values (${uuid(51)},'demo-a','Alpha'),(${uuid(52)},'demo-b','Beta');
insert into subject_programs(id,subject_id,grade_id) values
  (${uuid(81)},${uuid(51)},${uuid(41)}),(${uuid(82)},${uuid(52)},${uuid(41)}),
  (${uuid(83)},${uuid(51)},${uuid(42)}),(${uuid(84)},${uuid(52)},${uuid(42)});
${[11,12,13,14,15,16,17,18,19].map(n=>{
  const school = [12,15,19].includes(n) ? 2 : 1;
  const role = n<=12 ? 'school_admin' : n<=15 ? 'teacher' : 'student';
  return `
insert into auth.users(id) values (${uuid(n)});
insert into auth.sessions(id,user_id,aal) values (${uuid(n+100)},${uuid(n)},'aal2');
insert into profiles(id,role,account_status,display_name) values (${uuid(n)},'${role}','${n===18?'suspended':'active'}','Synthetic');
insert into institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
  values (${uuid(n+10)},${uuid(school)},${uuid(n)},'${role}',now()-interval '2 years','active',${uuid(school+10)});`;
}).join('\n')}
${[[31,1,0],[32,1,1],[33,2,0],[34,2,1]].map(([year,school,draft])=>`
insert into academic_years(id,school_id,label,starts_on,ends_on,status,created_by)
  values (${uuid(year)},${uuid(school)},'${draft?'Next':'Current'}',current_date-100+${draft*365},current_date+264+${draft*365},'${draft?'draft':'active'}',${uuid(school+10)});`).join('\n')}
insert into private.school_year_context(school_id,current_year_id,enabled)
  values (${uuid(1)},${uuid(31)},true),(${uuid(2)},${uuid(33)},true);
${[[61,1,31,41,'A'],[62,1,32,42,'A'],[63,1,32,41,'A'],[64,1,32,42,'B'],[65,2,33,41,'A'],[66,2,34,42,'A']].map(([c,s,y,g,d])=>`
insert into private.school_classes(id,school_id,academic_year_id,grade_id,designation,created_by)
  values (${uuid(c)},${uuid(s)},${uuid(y)},${uuid(g)},'${d}',${uuid(s+10)});`).join('\n')}
insert into private.school_class_continuations(school_id,source_year_id,target_year_id,source_school_class_id,target_school_class_id,created_by)
  values (${uuid(1)},${uuid(31)},${uuid(32)},${uuid(61)},${uuid(62)},${uuid(11)});
${[16,17,18,19].map(n=>`
insert into private.school_placements(id,school_id,academic_year_id,school_class_id,student_id,student_membership_id,created_by)
  values (${uuid(n+55)},${uuid(n===19?2:1)},${uuid(n===19?33:31)},${uuid(n===19?65:61)},${uuid(n)},${uuid(n+10)},${uuid(n===19?12:11)});`).join('\n')}
${[[91,1,23,51],[92,1,23,52],[93,1,24,51],[94,2,25,51]].map(([g,s,m,subject])=>`
insert into teacher_subject_authorizations(id,school_id,teacher_membership_id,subject_id,valid_from,created_by)
  values (${uuid(g)},${uuid(s)},${uuid(m)},${uuid(subject)},now()-interval '1 year',${uuid(s+10)});`).join('\n')}
`;

export const fixtureSQL = schemaSQL + foundationSQL + seedSQL;
export async function database() {
  const db = new PGlite({extensions:{btree_gist,pgcrypto}});
  try { await db.exec(fixtureSQL); return db; }
  catch (error) { await db.close(); throw error; }
}
