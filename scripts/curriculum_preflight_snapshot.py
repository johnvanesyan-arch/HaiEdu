"""Read a curriculum preflight snapshot from a newly owned local fixture only.

There is deliberately no database/DSN CLI. The fixture-owned connection verifies
its local container and port before this collector begins one REPEATABLE READ,
READ ONLY transaction. No actor RPC, delivery lock helper, row lock, activation,
backfill or observation receipt is executed. Returned data contains identities,
counts and hashes, never learner text, scores, reasons or protected item content.
"""
from datetime import datetime, timezone
import json

from fresh_update_bridge import _OwnedDatabase, load_plan
from curriculum_transition_readiness import PILOT_GATES, _fingerprint, _uuid
from curriculum_change_preflight import coverage_for, validate


class SnapshotRefusal(ValueError):
    pass


def require(condition, code):
    if not condition:
        raise SnapshotRefusal(code)


def clean(row):
    return {k:v for k,v in row.items() if k!='__raw__'}


def raw_rows(connection, schema, table):
    # Relation names below are fixed in this module, never snapshot input.
    require((schema,table) in TABLES,'unreviewed_snapshot_table')
    text='SELECT to_jsonb(r)::text FROM "'+schema+'"."'+table+'" r'
    result=[]
    for encoded, in connection.execute(text):
        value=json.loads(encoded);value['__raw__']=encoded;result.append(value)
    return result


TABLES=frozenset((('public',name) for name in (
    'curriculum_releases','curriculum_release_units','curriculum_release_outcomes','curriculum_release_skills',
    'curriculum_release_item_families','curriculum_release_reconciliations','curriculum_reconciliation_runs',
    'curriculum_release_gate_checks','assessment_blueprints','assessment_blueprint_items','item_versions','items',
    'institutional_class_enrollments','institutional_memberships','teacher_assignments','teacher_subject_authorizations',
    'classes','academic_years','schools','subject_programs','subjects','units','learning_sessions','attempts',
    'learning_session_items','learning_response_drafts','assessment_policy_bindings','written_work','written_submissions','written_reviews')))|frozenset((
    ('private','active_curriculum_release_units'),('private','baseline_compatibility_versions'),
    ('private','baseline_compatibility_mappings'),('private','curriculum_work_holds')))


def index(rows, key='id'):
    return {row[key]:row for row in rows}


def rows_hash(rows):
    return _fingerprint(sorted(row['__raw__'] for row in rows))


def release_snapshot(data, release):
    groups={}
    for key,table,identity in (('units','curriculum_release_units','unit_id'),('outcomes','curriculum_release_outcomes','learning_outcome_id'),
        ('skills','curriculum_release_skills','skill_id'),('families','curriculum_release_item_families','item_family_id')):
        groups[key]={row[identity]:{'snapshotSha256':_fingerprint({k:v for k,v in clean(row).items() if k!='curriculum_release_id'})}
                     for row in data[table] if row['curriculum_release_id']==release['id']}
    bp_ids={r['id'] for r in data['assessment_blueprints'] if r['curriculum_release_id']==release['id']}
    versions={(r['item_id'],r['version_no']):r for r in data['item_versions']}
    items={}
    for member in data['assessment_blueprint_items']:
        if member['assessment_blueprint_id'] not in bp_ids:continue
        version=versions.get((member['item_id'],member['item_version_snapshot']))
        # A missing frozen version is represented by a distinct digest and is
        # separately reported by live-reference validation, never invented.
        entry={'version':member['item_version_snapshot'],'snapshotSha256':_fingerprint(version.get('snapshot') if version else None)}
        require(member['item_id'] not in items or items[member['item_id']]==entry,'conflicting_frozen_item_versions')
        items[member['item_id']]=entry
    gates={r['gate_code']:r['status'] for r in data['curriculum_release_gate_checks'] if r['curriculum_release_id']==release['id']}
    return {'schemaVersion':1,'releaseId':release['id'],'predecessorReleaseId':release['predecessor_release_id'],
            'subjectProgramId':release['subject_program_id'],**groups,'items':items,
            'pilotGates':{key:gates[key] for key in PILOT_GATES if key in gates},
            'externalSmeApproved':gates.get('external_sme_approved')=='passed'}


def header(row):
    return {'id':row['id'],'subjectProgramId':row['subject_program_id'],'releaseNumber':row['release_number'],
            'predecessorReleaseId':row['predecessor_release_id'],'status':row['status'],'activated':row['activated_at'] is not None}


def live_items_match(connection, data, release):
    blueprints={r['id'] for r in data['assessment_blueprints'] if r['curriculum_release_id']==release}
    memberships=[r for r in data['assessment_blueprint_items'] if r['assessment_blueprint_id'] in blueprints]
    items=index(data['items']);versions={(r['item_id'],r['version_no']):r for r in data['item_versions']}
    for member in memberships:
        item=items.get(member['item_id']);version=versions.get((member['item_id'],member['item_version_snapshot']))
        if not item or not version or item['version_no']!=member['item_version_snapshot'] or item['status']!='published' or item['review_status']!='approved' or item['retired_at'] is not None:return False
        # This existing STABLE SELECT-only helper returns content only inside
        # PostgreSQL; no protected values are included in the returned DTO/report.
        same=connection.execute('SELECT private.item_snapshot_assessment_content(private.current_item_version_snapshot(%s)) = private.item_snapshot_assessment_content(%s::jsonb)',
                                [member['item_id'],json.dumps(version['snapshot'])]).fetchone()[0]
        if same is not True:return False
    return bool(memberships)


def activation_checks(data, release, target_status):
    rid=release['id'];units=[r for r in data['curriculum_release_units'] if r['curriculum_release_id']==rid]
    runs=index(data['curriculum_reconciliation_runs'])
    complete=sum(1 for row in data['curriculum_release_reconciliations'] if row['curriculum_release_id']==rid
                 and (run:=runs.get(row['reconciliation_id'])) and run['unit_id']==row['unit_id'] and run['status']=='complete')
    gates={r['gate_code']:r['status'] for r in data['curriculum_release_gate_checks'] if r['curriculum_release_id']==rid}
    return {'unitsPresent':bool(units),
        'outcomesPresent':any(r['curriculum_release_id']==rid for r in data['curriculum_release_outcomes']),
        'skillsPresent':any(r['curriculum_release_id']==rid for r in data['curriculum_release_skills']),
        'familiesPresent':any(r['curriculum_release_id']==rid for r in data['curriculum_release_item_families']),
        'reconciliationsComplete':bool(units) and complete==len(units),
        'blueprintsMatchTargetStatus':bool(units) and all(sum(r['curriculum_release_id']==rid and r['unit_id']==u['unit_id']
             and r['purpose']==purpose and r['status']==target_status for r in data['assessment_blueprints'])==1
             for u in units for purpose in ('diagnostic','practice','mastery_check')),
        'pilotGatesPassed':all(gates.get(key)=='passed' for key in PILOT_GATES),
        'externalSmeGatePassed':gates.get('external_sme_approved')=='passed'}


def at(value, now, *, date_only=False):
    if value is None:return None
    return datetime.fromisoformat(value.replace('Z','+00:00')).date() if date_only else datetime.fromisoformat(value.replace('Z','+00:00'))


def current_context(data,e,release,unit,claims,now,profiles,auth):
    if not e or e['status']!='active' or claims.get(unit)!=release['id']:return False
    memberships=index(data['institutional_memberships']);assignments=index(data['teacher_assignments'])
    classes=index(data['classes']);years=index(data['academic_years']);programmes=index(data['subject_programs']);subjects=index(data['subjects'])
    sm=memberships.get(e['student_membership_id']);a=assignments.get(e['teacher_assignment_id']);cl=classes.get(e['class_id']);y=years.get(e['academic_year_id']);sp=programmes.get(e['subject_program_id'])
    tm=memberships.get(a['teacher_membership_id']) if a else None;subject=subjects.get(sp['subject_id']) if sp else None
    p=profiles.get(e['student_id']);t=profiles.get(tm['person_id']) if tm else None;user=auth.get(e['student_id'])
    if not all((sm,a,cl,y,sp,tm,subject,p,t,user)):return False
    if (sm['person_id'],sm['school_id'],sm['role'])!=(e['student_id'],e['school_id'],'student'):return False
    if (a['school_id'],a['academic_year_id'],a['class_id'],a['subject_program_id'])!=(e['school_id'],e['academic_year_id'],e['class_id'],e['subject_program_id']):return False
    if (cl['school_id'],cl['academic_year_id'],cl['subject_id'],cl['grade_id'])!=(e['school_id'],e['academic_year_id'],sp['subject_id'],sp['grade_id']):return False
    if tm['role']!='teacher' or tm['school_id']!=e['school_id'] or y['school_id']!=e['school_id']:return False
    if p['role']!='student' or p['account_status']!='active' or t['role']!='teacher' or t['account_status']!='active':return False
    if user['deleted_at'] is not None or (user['banned_until'] and at(user['banned_until'],now)>now):return False
    if not cl['is_active'] or y['status']!='active' or not(at(y['starts_on'],now,date_only=True)<=now.date()<=at(y['ends_on'],now,date_only=True)):return False
    if sp['status']!='published' or subject['status']!='published' or release['status'] not in ('pilot','production'):return False
    for row in (e,sm,a,tm):
        if row['status']!='active' or at(row['valid_from'],now)>now or (row['valid_to'] and at(row['valid_to'],now)<=now):return False
    for row in (sp,release):
        if (row['effective_from'] and at(row['effective_from'],now,date_only=True)>now.date()) or (row['effective_to'] and at(row['effective_to'],now,date_only=True)<now.date()):return False
    grants=[row for row in data['teacher_subject_authorizations'] if row['school_id']==e['school_id'] and row['teacher_membership_id']==tm['id'] and row['subject_id']==sp['subject_id'] and row['status']=='active']
    if len(grants)!=1:return False
    grant=grants[0]
    return at(grant['valid_from'],now)<=now and (grant['valid_to'] is None or at(grant['valid_to'],now)>now)


def pure_version_check(connection, version):
    if version['status']!='accepted':return 'version_not_accepted'
    q=version['qualification']
    if q.get('passed') is not True or q.get('fingerprint')!=version['fingerprint']:return 'qualification_stale'
    try:
        with connection.transaction():
            connection.execute('SELECT private.validate_baseline_compatibility(%s)',[version['id']])
    except Exception as error:
        code=getattr(getattr(error,'diag',None),'message_primary','')
        return 'definition_fingerprint_stale' if code=='baseline_compatibility_stale' else 'definition_invalid'
    return None


def baseline_observation(connection,data,student,enrollment,unit,target,direction,version_checks):
    result={'status':'not_required','sourceSessionId':None,'sourceReleaseId':None,'sourceEnrollmentId':None,'mappingId':None,'versionId':None,'failure':None}
    sessions=index(data['learning_sessions']);enrollments=index(data['institutional_class_enrollments']);versions=index(data['baseline_compatibility_versions'])
    native=connection.execute('SELECT private.scoped_chapter_baseline(%s,%s,%s)',[student,target['id'],unit]).fetchone()[0]
    if native:
        source=sessions.get(str(native));require(source is not None,'native_baseline_not_in_snapshot')
        result.update(status='native' if source['assessment_policy_binding_id'] is not None else 'registered_legacy',sourceSessionId=source['id'],sourceReleaseId=source['curriculum_release_id'],sourceEnrollmentId=source['institutional_class_enrollment_id'])
        return result
    candidates=[m for m in data['baseline_compatibility_mappings'] if m['student_id']==student and m['enrollment_id']==enrollment and m['target_release_id']==target['id'] and m['unit_id']==unit]
    active=[m for m in candidates if m['status']=='active']
    if len(active)>1:result.update(status='context_mismatch',failure='mapping_ambiguous');return result
    if active:
        m=active[0];v=versions.get(m['version_id']);s=sessions.get(m['source_session_id']);e=enrollments.get(enrollment)
        result.update(status='missing',mappingId=m['id'],versionId=m['version_id'],sourceSessionId=s['id'] if s else None,
                      sourceReleaseId=s['curriculum_release_id'] if s else None,sourceEnrollmentId=s['institutional_class_enrollment_id'] if s else None)
        if not v:result['failure']='definition_invalid';return result
        failure=version_checks[v['id']]
        if failure:result['failure']=failure;return result
        if (not e or not s or (e['student_id'],e['school_id'])!=(student,m['school_id']) or (
            s['student_id'],s['institutional_class_enrollment_id'],s['school_id'],s['subject_program_id'],s['governed_unit_id'])!=(student,enrollment,e['school_id'],e['subject_program_id'],unit)
            or m['target_release_id']!=v['target_release_id'] or m['unit_id']!=v['unit_id']
            or v['source_release_id']!=target['predecessor_release_id']):
            result.update(status='context_mismatch',failure='mapping_context_mismatch');return result
        if s['mode']!='diagnostic' or s['status']!='completed' or s['assessment_policy_binding_id'] is None or s['curriculum_release_id']!=v['source_release_id'] or s['assessment_blueprint_id'] not in v['definition'].get('sourceBlueprintIds',[]):
            result['failure']='source_baseline_invalid';return result
        fingerprint=connection.execute('SELECT private.baseline_source_evidence_fingerprint(%s)',[s['id']]).fetchone()[0]
        if fingerprint!=m['source_evidence_fingerprint']:result['failure']='source_evidence_stale';return result
        result.update(status='mapped',failure=None);return result
    # Every same-programme completed starting assessment is considered; do not
    # label a learner fresh merely because its source was an older release.
    release_index=index(data['curriculum_releases']);blueprints=index(data['assessment_blueprints'])
    historical=[s for s in data['learning_sessions'] if s['student_id']==student and s['mode']=='diagnostic' and s['status']=='completed'
        and release_index.get(s['curriculum_release_id'],{}).get('subject_program_id')==target['subject_program_id']
        and (s['governed_unit_id']==unit or blueprints.get(s['assessment_blueprint_id'],{}).get('unit_id')==unit)]
    if not historical:return result
    source=sorted(historical,key=lambda s:(s['completed_at'] or '',s['id']))[0]
    result.update(sourceSessionId=source['id'],sourceReleaseId=source['curriculum_release_id'],sourceEnrollmentId=source['institutional_class_enrollment_id'])
    if enrollment is None:result.update(status='unbound',failure='unbound_provenance')
    elif candidates:result.update(status='missing',failure='mapping_revoked')
    elif direction=='rollback':result.update(status='unsupported_reverse',failure='reverse_mapping_unsupported')
    else:result.update(status='missing',failure='mapping_missing')
    return result


def _collect(connection,request):
    data={table:raw_rows(connection,schema,table) for schema,table in sorted(TABLES)}
    releases=index(data['curriculum_releases']);source=releases.get(request['fromReleaseId']);target=releases.get(request['toReleaseId'])
    require(source is not None and target is not None,'release_missing')
    units=set(request['unitIds']);programme=request['subjectProgramId'];pair={source['id'],target['id']}
    before=release_snapshot(data,source);candidate=release_snapshot(data,target)
    claims={row['unit_id']:row['curriculum_release_id'] for row in data['active_curriculum_release_units'] if row['unit_id'] in set(before['units'])|set(candidate['units'])|units}
    profiles={str(i):{'id':str(i),'role':role,'account_status':status} for i,role,status in connection.execute('SELECT id,role::text,account_status FROM public.profiles')}
    auth={str(i):{'id':str(i),'deleted_at':deleted.isoformat() if deleted else None,'banned_until':banned.isoformat() if banned else None}
          for i,deleted,banned in connection.execute('SELECT id,deleted_at,banned_until FROM auth.users')}
    now=connection.execute('SELECT transaction_timestamp()').fetchone()[0]
    enrollments=index(data['institutional_class_enrollments']);blueprints=index(data['assessment_blueprints'])
    contexts={};session_contexts={};writing_contexts={}
    def add(student,enrollment,unit,origin,school=None):
        if unit not in units:return
        e=enrollments.get(enrollment)
        if not e or e['student_id']!=student or e['subject_program_id']!=programme:
            enrollment=None;e=None;school=None
        key=(student,enrollment,unit)
        if key not in contexts:
            contexts[key]={'studentId':student,'schoolId':e['school_id'] if e else school,'enrollmentId':enrollment,'unitId':unit,
                'populationSources':set(),'enrollmentStatus':e['status'] if e else 'unbound','activeDeliveryContext':False}
        contexts[key]['populationSources'].add(origin)
    for e in data['institutional_class_enrollments']:
        if e['subject_program_id']==programme and e['status']=='active':
            for unit in units:add(e['student_id'],e['id'],unit,'active_enrollment')
    def session_unit(s):
        if s['governed_unit_id'] is not None:return s['governed_unit_id']
        matches=[r['unit_id'] for r in data['curriculum_release_units'] if r['curriculum_release_id']==s['curriculum_release_id'] and r['unit_code_snapshot']==s['unit_code']]
        return matches[0] if len(matches)==1 else None
    programme_sessions=[s for s in data['learning_sessions'] if s['subject_program_id']==programme or releases.get(s['curriculum_release_id'],{}).get('subject_program_id')==programme]
    for s in programme_sessions:
        unit=session_unit(s)
        bound=connection.execute('SELECT private.curriculum_work_session_context(%s,%s)',[s['student_id'],s['id']]).fetchone()[0]
        session_contexts[s['id']]=bound
        enrollment=bound.get('enrollmentId') if bound and bound.get('status')=='exact' else None
        selected=[unit] if unit else sorted(units)
        for u in selected:
            if s['curriculum_release_id'] in pair:add(s['student_id'],enrollment,u,'from_history' if s['curriculum_release_id']==source['id'] else 'to_history')
            if s['status']=='active':add(s['student_id'],enrollment,u,'unbound_work' if enrollment is None else 'other_work')
    for w in data['written_work']:
        if w['subject_program_id']!=programme or w['unit_id'] not in units:continue
        bound=connection.execute('SELECT private.curriculum_work_writing_context(%s,%s)',[w['student_id'],w['id']]).fetchone()[0]
        writing_contexts[w['id']]=bound;enrollment=bound.get('enrollmentId') if bound else None
        if w['curriculum_release_id'] in pair:add(w['student_id'],enrollment,w['unit_id'],'from_history' if w['curriculum_release_id']==source['id'] else 'to_history')
        pending=w['state'] in ('changes_requested','submitted') or(w['state']=='draft' and(w['draft_text'] or w['current_submission_id']))
        if pending:add(w['student_id'],enrollment,w['unit_id'],'unbound_work' if enrollment is None else 'other_work')
    for m in data['baseline_compatibility_mappings']:
        if m['unit_id'] in units and (m['target_release_id'] in pair or releases.get(m['target_release_id'],{}).get('subject_program_id')==programme):add(m['student_id'],m['enrollment_id'],m['unit_id'],'mapping')
    sessions=index(data['learning_sessions']);writing=index(data['written_work'])
    for h in data['curriculum_work_holds']:
        row=sessions.get(h['session_id']) if h['session_id'] else writing.get(h['writing_work_id'])
        if not row:continue
        if h['session_id']:
            if row not in programme_sessions:continue
            u=session_unit(row);bound=session_contexts.get(row['id']);enrollment=bound.get('enrollmentId') if bound and bound.get('status')=='exact' else None
        else:
            if row['subject_program_id']!=programme:continue
            u=row['unit_id'];bound=writing_contexts.get(row['id']);enrollment=bound.get('enrollmentId') if bound else None
        for unit in ([u] if u else sorted(units)):add(h['student_id'],enrollment,unit,'hold')
    # Preserve historical standalone answers that have no saved session context.
    for a in data['attempts']:
        if a['learning_session_id'] is not None or a['curriculum_release_id'] not in pair:continue
        bp=blueprints.get(a['assessment_blueprint_id']);unit=bp.get('unit_id') if bp else None
        for u in ([unit] if unit is not None else sorted(units)):add(a['student_id'],None,u,'from_history' if a['curriculum_release_id']==source['id'] else 'to_history')
    versions=data['baseline_compatibility_versions'];version_checks={v['id']:pure_version_check(connection,v) for v in versions}
    result_contexts=[]
    for key,c in sorted(contexts.items(),key=lambda pair:(pair[0][0],pair[0][1] or '',pair[0][2])):
        student,enrollment,unit=key;e=enrollments.get(enrollment)
        c['populationSources']=sorted(c['populationSources']);c['activeDeliveryContext']=bool(e and current_context(data,e,source,unit,claims,now,profiles,auth))
        c['baseline']=baseline_observation(connection,data,student,enrollment,unit,target,request['direction'],version_checks)
        c['acceptedDefinitionAvailable']=any(v['source_release_id']==source['id'] and v['target_release_id']==target['id'] and v['unit_id']==unit and version_checks[v['id']] is None for v in versions)
        scoped_sessions=[s for s in programme_sessions if s['student_id']==student and(session_unit(s)==unit or(enrollment is None and session_unit(s) is None)) and (s['institutional_class_enrollment_id']==enrollment if enrollment else s['institutional_class_enrollment_id'] is None or not session_contexts.get(s['id']))]
        session_ids={s['id'] for s in scoped_sessions}
        attempts=[a for a in data['attempts'] if a['student_id']==student and(a['learning_session_id'] in session_ids or(enrollment is None and a['learning_session_id'] is None and a['curriculum_release_id'] in pair and blueprints.get(a['assessment_blueprint_id'],{}).get('unit_id') in (unit,None)))]
        works=[w for w in data['written_work'] if w['student_id']==student and w['subject_program_id']==programme and w['unit_id']==unit and(w['enrollment_id']==enrollment if enrollment else not writing_contexts.get(w['id']))]
        work_ids={w['id'] for w in works};submissions=[s for s in data['written_submissions'] if s['work_id'] in work_ids]
        c['history']={'sessions':len(scoped_sessions),'attempts':len(attempts),'writtenSubmissions':len(submissions),
                      'sha256':_fingerprint({'sessions':rows_hash(scoped_sessions),'attempts':rows_hash(attempts),'work':rows_hash(works),'submissions':rows_hash(submissions),
                          'sessionItems':rows_hash([i for i in data['learning_session_items'] if i['session_id'] in session_ids]),
                          'savedPolicies':rows_hash([b for b in data['assessment_policy_bindings'] if b['id'] in {s['assessment_policy_binding_id'] for s in scoped_sessions}]),
                          'responseDrafts':rows_hash([d for d in data['learning_response_drafts'] if d['student_id']==student and d['session_item_id'] in {i['id'] for i in data['learning_session_items'] if i['session_id'] in session_ids}]),
                          'reviews':rows_hash([r for r in data['written_reviews'] if r['submission_id'] in {s['id'] for s in submissions}]),
                          'holds':rows_hash([h for h in data['curriculum_work_holds'] if h['student_id']==student and(h['session_id'] in session_ids or h['writing_work_id'] in work_ids)])})}
        result_contexts.append(c)
    work=[]
    for kind,rows in (('session',[s for s in programme_sessions if s['status']=='active']),('writing',[w for w in data['written_work'] if w['subject_program_id']==programme and(w['state'] in ('changes_requested','submitted') or(w['state']=='draft' and(w['draft_text'] or w['current_submission_id'])))])):
        for row in rows:
            unit=session_unit(row) if kind=='session' else row['unit_id']
            if unit is not None and unit not in units:continue
            bound=session_contexts.get(row['id']) if kind=='session' else writing_contexts.get(row['id'])
            exact=bool(bound and bound.get('status')=='exact' and all(bound.get(k) for k in ('schoolId','enrollmentId','unitId','curriculumReleaseId')) and unit is not None);enrollment=bound.get('enrollmentId') if exact else None
            require(any(c['studentId']==row['student_id'] and(c['unitId']==unit or unit is None) and(c['enrollmentId']==enrollment or enrollment is None) for c in result_contexts),'unfinished_work_context_not_collected')
            related=[h for h in data['curriculum_work_holds'] if h['student_id']==row['student_id'] and(h['session_id']==row['id'] if kind=='session' else h['writing_work_id']==row['id'])]
            work.append({'kind':kind,'id':row['id'],'studentId':row['student_id'],'schoolId':bound.get('schoolId') if exact else None,
                'enrollmentId':enrollment,'unitId':unit,'curriculumReleaseId':row['curriculum_release_id'],'state':row['status'] if kind=='session' else row['state'],
                'scopeStatus':'exact' if exact else ('known_programme_unbound' if bound and bound.get('status')=='unavailable' else 'unavailable'),'holdCount':len(related),
                'sha256':_fingerprint({'source':connection.execute('SELECT private.curriculum_work_fingerprint(%s,%s,%s)',[row['student_id'],kind,row['id']]).fetchone()[0],'holds':rows_hash(related)})})
    work.sort(key=lambda row:(row['kind'],row['id']))
    # Bind the existing validator-defined release/unit configuration package.
    # This is a drift checksum, not a full runtime-semantic comparison.
    configuration=[]
    for release_id in sorted({source['id'],target['id']}):
        for unit in sorted(r['unit_id'] for r in data['curriculum_release_units'] if r['curriculum_release_id']==release_id):
            fingerprint=connection.execute('SELECT private.baseline_compatibility_fingerprint(%s,%s)',[release_id,unit]).fetchone()[0]
            configuration.append({'releaseId':release_id,'unitId':unit,'fingerprint':fingerprint})
    snapshot={'schemaVersion':2,'request':request,'collection':{'source':'owned_local_database',
        'isolation':connection.execute('SHOW transaction_isolation').fetchone()[0],
        'readOnly':connection.execute('SHOW transaction_read_only').fetchone()[0]=='on','collectedAt':now.isoformat(),
        'snapshotId':str(connection.execute('SELECT pg_current_snapshot()').fetchone()[0]),
        'configurationSha256':_fingerprint(configuration),
        'complete':set(before['units'])==units==set(candidate['units'])},
        'before':before,'candidate':candidate,'releaseState':{'from':header(source),'to':header(target),
            'activeClaims':[{'unitId':u,'curriculumReleaseId':r} for u,r in sorted(claims.items())]},
        'activationChecks':activation_checks(data,target,request['targetStatus']),
        'contentChecks':{'fromLiveItemsMatchSnapshots':live_items_match(connection,data,source['id']),
                         'toLiveItemsMatchSnapshots':live_items_match(connection,data,target['id'])},
        'contexts':result_contexts,'work':work,'coverage':coverage_for(result_contexts,work)}
    validate(snapshot)
    return snapshot


def collect_owned_snapshot(database, *, subject_program_id, unit_ids, from_release_id, to_release_id, direction, target_status):
    require(isinstance(database,_OwnedDatabase),'only_newly_owned_fixture_database_supported')
    require(database.identity==load_plan()['baselineIdentity'],'owned_fixture_baseline_identity_mismatch')
    require(type(unit_ids) is list and unit_ids and len(set(unit_ids))==len(unit_ids),'invalid_unit_ids')
    for value in (subject_program_id,from_release_id,to_release_id,*unit_ids):_uuid(value)
    require(direction in ('forward','rollback') and target_status in ('pilot','production'),'invalid_request')
    request={'subjectProgramId':subject_program_id,'unitIds':sorted(unit_ids),'fromReleaseId':from_release_id,
             'toReleaseId':to_release_id,'direction':direction,'targetStatus':target_status}
    with database.connect() as connection:
        connection.execute('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
        try:
            connection.execute("SET LOCAL search_path=pg_catalog")
            connection.execute("SET LOCAL timezone='UTC'")
            connection.execute("SET LOCAL statement_timeout='30s'")
            require(connection.execute('SHOW transaction_read_only').fetchone()[0]=='on','read_only_transaction_required')
            require(connection.execute('SHOW transaction_isolation').fetchone()[0]=='repeatable read','repeatable_snapshot_required')
            return _collect(connection,request)
        finally:connection.execute('ROLLBACK')


if __name__=='__main__':
    raise SystemExit('This collector accepts only a newly owned fixture object; no database address or credential CLI exists.')
