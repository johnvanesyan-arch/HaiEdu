import { readFileSync } from 'node:fs';
import { id } from './year-lifecycle-db.mjs';

// Two distinct subjects and grades, each with its own released unit.
export const deliverySQL = `
create table public.units(id uuid primary key, subject_program_id uuid references public.subject_programs,
  code text, title_hy text, sequence_order integer, status public.content_status);
create table private.active_curriculum_release_units(unit_id uuid primary key references public.units,
  curriculum_release_id uuid references public.curriculum_releases);
${[81,82,83,84].map(n => `
insert into public.units values ('${id(n+200)}','${id(n)}','sample','Unit',1,'published');
insert into public.curriculum_releases(id,subject_program_id,status,activated_at)
  values ('${id(n+300)}','${id(n)}','${n%2?'production':'pilot'}',clock_timestamp());
insert into public.curriculum_release_units values ('${id(n+300)}','${id(n+200)}','sample','Unit',1);
insert into private.active_curriculum_release_units values ('${id(n+200)}','${id(n+300)}');`).join('\n')}
`;
export const classroomSQL = deliverySQL + readFileSync('supabase/releases/sprint-18-5/03-classrooms.sql', 'utf8');
