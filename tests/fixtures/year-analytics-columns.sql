-- Missing application columns in the small lifecycle fixture only.
alter table public.learning_sessions
  add column if not exists institutional_class_enrollment_id uuid,
  add column if not exists teacher_assignment_id uuid,
  add column if not exists subject_program_id uuid,
  add column if not exists academic_context_status text default 'unbound_legacy',
  add column if not exists assessment_blueprint_id uuid,
  add column if not exists curriculum_release_id uuid,
  add column if not exists provenance_status text,
  add column if not exists governed_unit_id uuid,
  add column if not exists unit_code text,
  add column if not exists assessment_result text;
alter table public.curriculum_releases add column release_number integer default 1;
create table public.assessment_blueprints (
  id uuid primary key, curriculum_release_id uuid, unit_id uuid, purpose text
);
create table public.mastery_check_attempts (
  learning_session_id uuid primary key, result text, status text, provenance_status text, completed_at timestamptz
);
