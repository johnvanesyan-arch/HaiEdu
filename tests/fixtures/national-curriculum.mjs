// Reduced publication metadata on the synthetic year/analytics fixture.
// Real PostgreSQL uses the full release, source, gate and reconciliation tables.
import {id} from './year-lifecycle-db.mjs';

export const nationalSources=`
alter table public.curriculum_releases add column content_fingerprint text default repeat('a',64);
alter table public.subject_programs add column curriculum_framework_id uuid default '${id(50)}';
create table public.curriculum_frameworks(id uuid primary key,status text,effective_from date,effective_to date,version_label text);
insert into public.curriculum_frameworks values ('${id(50)}','published',null,null,'1');
create table public.curriculum_authorities(id uuid primary key,lifecycle_status text);
insert into public.curriculum_authorities values ('${id(501)}','active');
create table public.curriculum_source_documents(
  id uuid primary key,authority_id uuid,source_class text,document_type text,subject_id uuid,grade_id uuid,
  version_label text,official_url text,revision_status text,verification_status text,effective_from date,effective_to date);
create table public.curriculum_reconciliation_runs(
  id uuid primary key,subject_program_id uuid,unit_id uuid,framework_document_id uuid,subject_standard_document_id uuid,
  programme_document_id uuid,status text,completed_at timestamptz);
create table public.curriculum_release_reconciliations(
  curriculum_release_id uuid,reconciliation_id uuid,unit_id uuid,primary key(curriculum_release_id,unit_id));
create table public.curriculum_release_gate_checks(
  curriculum_release_id uuid,gate_code text,status text,checked_at timestamptz,primary key(curriculum_release_id,gate_code));

-- Same programme, independent unit. It can supplement the first unit without
-- replacing it or entering any existing learning route through this service.
insert into public.units values ('${id(291)}','${id(81)}','extra','Լրացուցիչ',2,'published');
insert into public.curriculum_releases(id,subject_program_id,release_number,status,activated_at,content_fingerprint)
  values ('${id(391)}','${id(81)}',2,'pilot',now(),repeat('b',64));
insert into public.curriculum_release_units values ('${id(391)}','${id(291)}','extra','Լրացուցիչ',2);
insert into private.active_curriculum_release_units values ('${id(291)}','${id(391)}');

insert into public.curriculum_release_gate_checks
select r.id,code,'passed',now() from public.curriculum_releases r cross join unnest(array[
  'official_programme_identified','normative_sources_registered','outcomes_reconciled',
  'skills_mapped','assessment_scope_bound','content_qa_passed','external_sme_approved']) code where r.status in ('production','pilot');
${[381,382,383,384,391].map(n=>`
insert into public.curriculum_source_documents
  select x.doc::uuid,'${id(501)}','normative',x.kind,
    case when x.kind<>'national_framework' then sp.subject_id end,
    case when x.kind='grade_programme' then sp.grade_id end,
    '1','https://example.invalid/','current','verified',null,null
  from public.curriculum_releases r join public.subject_programs sp on sp.id=r.subject_program_id
  cross join (values ('${id(n+40000)}','national_framework'),('${id(n+41000)}','subject_standard'),
    ('${id(n+42000)}','grade_programme')) x(doc,kind) where r.id='${id(n)}';
insert into public.curriculum_reconciliation_runs
  select '${id(n+43000)}',r.subject_program_id,u.unit_id,'${id(n+40000)}','${id(n+41000)}','${id(n+42000)}','complete',now()
  from public.curriculum_releases r join public.curriculum_release_units u on r.id=u.curriculum_release_id
  where r.id='${id(n)}';
insert into public.curriculum_release_reconciliations
  select '${id(n)}',id,unit_id from public.curriculum_reconciliation_runs where id='${id(n+43000)}';`).join('\n')}
`;
