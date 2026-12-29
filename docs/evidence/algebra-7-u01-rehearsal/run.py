"""Rehearsal with invented questions on an owned local stack; accepts no target or connection string."""
import importlib.util, json, os, random, re, sys, tempfile, threading, time
from pathlib import Path
import psycopg
from psycopg.types.json import Jsonb
HERE = Path(__file__).resolve().parent; OUT = Path(tempfile.mkdtemp(prefix='haiedu-reh-sql-')); ROOT = Path(__file__).resolve().parents[3]; os.chdir(ROOT); sys.path.insert(0, str(HERE))
spec = importlib.util.spec_from_file_location('repeat_year', ROOT / 'tests/repeat-year-integration.py'); rep = importlib.util.module_from_spec(spec); spec.loader.exec_module(rep)
import course
staff, locks, names, years, handover, work = rep.staff, rep.locks, rep.names, rep.years, rep.handover, rep.work
T0 = time.time(); GOOD = []; FAILED = []
def ok(name, passed=True, detail=''):
    (GOOD if passed else FAILED).append(name); print(f"[{time.time()-T0:5.0f}s] {'PASS' if passed else 'FAIL'} {name} {detail if not passed else ''}", flush=True)
C = {}; FIX = {}

def install_course():
    real = staff.managed.core.seed_revision_contexts
    def wrapped(profile, roles):
        out = real(profile, roles); FIX.update(roles); C.update(course.seed(profile, roles)); return out
    staff.managed.core.seed_revision_contexts = wrapped

BUSY = {'n': 0}
class Kid(rep.Pupil):
    def ask(self, query, args):
        for n in range(2000):
            try: return super().ask(query, args)
            except psycopg.errors.LockNotAvailable:
                BUSY['n'] += 1; time.sleep(random.uniform(.01, .08))
        raise AssertionError('busy for ever')
    def __init__(self, profile, person):
        super().__init__(profile, person); self.refresh()
    def refresh(self):
        with self.profile.connect() as c:
            self.blueprints = dict(c.execute("SELECT DISTINCT ON(purpose) purpose::text,id FROM assessment_blueprints WHERE curriculum_release_id=%s AND status='pilot' ORDER BY purpose,version_number DESC", [self.release]).fetchall())
    def reply(self, session, right):
        s = self.operation(session, 'serve')
        if s.get('complete'): return None
        i = s['item']['id']
        r = {'value': 'A' if right(i) else 'B'} if C['kind'][i] == 'single_choice' else {'schemaVersion': 'haiedu-exact-number-v1', 'value': '0,5' if right(i) else '7'}
        self.operation(session, 'answer', {'sessionItemId': s['sessionItemId'], 'itemId': i, 'response': r, **({'draftRevision': 0} if C['kind'][i] == 'exact_number' else {})}); return i
    def finish(self, session, right=lambda i: True):
        seen = []
        while (i := self.reply(session, right)): seen.append(i)
        return seen
    def go(self, mode, right=lambda i: True):
        s = self.launch(mode); assert s.get('resumed') is False, (mode, str(s)[:300]); return s['session']['id'], self.finish(s['session']['id'], right)
    def error(self, mode, bp=None):
        try:
            if bp: self.blueprints = {**self.blueprints, mode: bp}
            r = self.launch(mode); return 'launched ' + str(r)[:120]
        except psycopg.Error as e: return e.diag.message_primary
    def practise(self, most=30):
        for n in range(most):
            d = self.dashboard()
            if all(s['ready'] for s in d['skills'] if s['requiredForReadiness']): return n
            self.go('practice')
        raise AssertionError('never ready')
    def state(self): return self.dashboard()['lifecycle']['state']

def misses(n, skill_first=None):
    """n wrong answers, spread so no skill falls below its minimum; or everything right except one whole skill."""
    left = {'n': n, 'per': {}}
    def right(i):
        k = C['skill_of'][i]
        if skill_first: return k != skill_first
        if left['n'] and left['per'].get(k, 0) < 1: left['n'] -= 1; left['per'][k] = 1; return False
        return True
    return right

def snapshot(profile):
    with profile.connect() as c:
        out = {}
        for s, t in c.execute("SELECT schemaname,tablename FROM pg_tables WHERE schemaname IN('public','private')").fetchall():
            out[t if s == 'public' else s + '.' + t] = [r[0] for r in c.execute(f'SELECT to_jsonb(r)::text FROM "{s}"."{t}" r').fetchall()]
        return out
def compare(a, b):
    """Rows of a that are missing or different in b, and tables that gained rows."""
    lost, gained = {}, {}
    for t in a:
        x, y = set(a[t]), set(b[t])
        if x - y: lost[t] = len(x - y)
        if y - x: gained[t] = len(y - x)
    return lost, gained

def scenario(profile):
    A, B = C['people']['A'], C['people']['B']
    live = lambda: work.service
    kids = {n: Kid(profile, A if n == 'mid' else names.second_pupil(profile, A)) for n in ('mid', 'opened', 'practising', 'passer', 'edge', 'skill', 'last', 'late')}
    other = Kid(profile, B)
    d = kids['mid'].dashboard()
    ok('before: final check and review shown as not ready', d['modes']['mastery_check']['status'] == 'unconfigured' and d['modes']['chapter_review']['status'] == 'unconfigured')
    ok('before: the placeholder final check cannot be started', kids['mid'].error('mastery_check') == 'assessment_policy_unconfigured', kids['mid'].error('mastery_check'))
    kids['mid'].go('diagnostic'); kids['mid'].go('practice'); done = kids['mid'].dashboard()
    s1 = kids['opened'].launch('diagnostic')['session']['id']; [kids['opened'].reply(s1, lambda i: True) for _ in range(3)]
    kids['practising'].go('diagnostic'); s2 = kids['practising'].launch('practice')['session']['id']; [kids['practising'].reply(s2, lambda i: False) for _ in range(3)]
    print('   open practice before update:', rep.years.profile_rows(profile, 'SELECT status,answered_count,planned_item_count,target_skill_id IS NOT NULL,metadata FROM learning_sessions WHERE id=%s', [s2]))
    other.go('diagnostic')
    new, forward, back = course.package(C)
    (OUT / 'forward.sql').write_text(forward); (OUT / 'restore.sql').write_text(back)
    F, R = str(OUT / 'forward.sql'), str(OUT / 'restore.sql')
    before = snapshot(profile)
    locks.package(profile, F, late_failure=True, expected=rep.p0001('forced_late_abort'))
    ok('a failure at the last moment leaves every row unchanged', compare(before, snapshot(profile)) == ({}, {}), compare(before, snapshot(profile)))
    t = time.time(); locks.package(profile, F); ms = int((time.time() - t) * 1000)
    after = snapshot(profile); lost, gained = compare(before, after); print('  changed', lost, 'new', gained, f'{ms} ms', flush=True)
    ok('the step changes only three version-1 records and one pointer', lost == {'assessment_blueprints': 3, 'learning_model_runtime_bindings': 1}, lost)
    locks.package(profile, F, expected=rep.p0001('final_check_already_changed')); ok('a second run is refused')
    locks.package(profile, R); restored = compare(before, snapshot(profile))[0]
    ok('undo before use brings back the old records', set(restored) <= {'learning_model_runtime_bindings', 'assessment_blueprints'}, restored)
    k = kids['mid']; k.refresh(); ok('after undo a pupil still sees the old course', k.dashboard()['modes'] == done['modes'])
    return kids, other, new, F, R, before, done, s1, s2

def second(profile, kids, other, before, done, s1, s2):
    """Install again after undo with fresh identities, then use it."""
    print('  reinstall', flush=True)
    C['bp'] = {m: C['bp'][m] for m in ('diagnostic', 'practice', 'mastery_check')}

def journeys(profile, kids, other, done, s1, s2):
    print('   open practice after update:', rep.years.profile_rows(profile, 'SELECT status,answered_count,planned_item_count,metadata FROM learning_sessions WHERE id=%s', [s2]))
    new = C['new']
    for k in (*kids.values(), other): k.refresh()
    mid = kids['mid']; d = mid.dashboard()
    ok('after: final check and review configured', d['modes']['mastery_check']['status'] == 'configured' and d['modes']['chapter_review']['status'] == 'configured', d['modes'])
    ok('starting check and practice done earlier still count', d['baseline']['id'] == done['baseline']['id'] and d['practiceAccess']['unlocked'] and [s['mastery'] and s['mastery']['score'] for s in d['skills']] == [s['mastery'] and s['mastery']['score'] for s in done['skills']])
    ok('the additional lesson S06 is shown but not required', [s['code'] for s in d['skills'] if not s['requiredForReadiness']] == ['REH_S06'], d['skills'])
    ok('final check refused before the skills are ready', mid.error('mastery_check') == 'skills_not_ready', mid.error('mastery_check'))
    fresh = kids['passer']; ok('final check refused without the starting check', 'ready' in fresh.error('mastery_check') or 'diagnostic' in fresh.error('mastery_check'), fresh.error('mastery_check')); 
    ok('practice refused without the starting check', fresh.error('practice') == 'chapter_diagnostic_required', fresh.error('practice'))
    for name, session, mode, left in (('opened', s1, 'diagnostic', 11), ('practising', s2, 'practice', 5)):
        k = kids[name]
        try:
            r = k.launch(mode); same = r.get('resumed') is True and r['session']['id'] == session; print('   launch', mode, r.get('resumed'), r.get('session',{}).get('id')==session, {x:r.get('session',{}).get(x) for x in ('status','answered_count','planned_item_count')}, str({x:v for x,v in r.items() if x!='session'})[:400]); rest = k.finish(session, lambda i: mode == 'diagnostic')
            ok(f'a {mode} left open before the update can be finished', same and len(rest) == left, (same, len(rest)))
        except psycopg.Error as e: ok(f'a {mode} left open before the update can be finished', False, e.diag.message_primary)
    old = C['v1']; k = kids['practising']; k.finish(k.launch('practice')['session']['id']); said = k.error('practice', old['practice']); k.refresh()
    ok('a page opened before the update is refused cleanly when it starts new practice', said == 'assessment_policy_unavailable', said)
    for x in mid.dashboard()['skills']:
        while x['requiredForReadiness'] and not next(y for y in mid.dashboard()['skills'] if y['id'] == x['id'])['ready']:
            r = mid.ask('SELECT public.service_launch_governed_learning(%s,%s,%s,%s,%s,NULL,false)', [mid.person['studentId'], mid.session, mid.enrollment, mid.blueprints['practice'], x['id']]); mid.finish(r['session']['id'])
    ok('the pupil becomes ready without practising S06', next(x for x in mid.dashboard()['skills'] if x['code'] == 'REH_S06')['mastery'] is None)
    sid, seen = mid.go('mastery_check', misses(3)); shown = mid.dashboard()
    ok('mid-course pupil passes with 13 of 16', shown['lifecycle']['state'] == 'mastery_passed' and len(seen) == 16, shown['lifecycle'])
    h = next(x for x in shown['history'] if x['id'] == sid) if 'history' in shown else {}; print('   result:', {x: h.get(x) for x in ('correct', 'percent', 'result')})
    ok('no form mixes in practice questions', all(i not in C['v1items'] for i in seen))
    from concurrent.futures import ThreadPoolExecutor
    def passer():
        fresh.go('diagnostic'); print('   practice sessions from nothing:', fresh.practise()); fresh.go('mastery_check'); ok('a new pupil passes with 16 of 16', fresh.state() == 'mastery_passed')
        fresh.go('chapter_review'); ok('review stays open after a pass and does not remove it', fresh.state() == 'mastery_passed')
    def edge():
        e = kids['edge']; e.go('diagnostic'); e.practise(); _, f1 = e.go('mastery_check', misses(4)); ok('12 of 16 fails', e.state() == 'review_required_attempt_2', e.state())
        ok('second attempt refused before the review', e.error('mastery_check') == 'mastery_check_not_allowed', e.error('mastery_check'))
        _, r = e.go('chapter_review'); ok('required review has 12 practice questions', len(r) == 12 and all(i in C['v1items'] for i in r), len(r))
        _, f2 = e.go('mastery_check'); ok('second attempt uses a different form and passes', not set(f1) & set(f2) and e.state() == 'mastery_passed', e.state())
    def skill():
        k = kids['skill']; k.go('diagnostic'); k.practise(); k.go('mastery_check', misses(0, 'S01')); ok('14 of 16 fails when both S01 answers are wrong', k.state() == 'review_required_attempt_2', k.state())
    def last():
        k = kids['last']; k.go('diagnostic'); k.practise(); forms = []
        for a in range(3):
            forms.append(k.go('mastery_check', lambda i: False)[1])
            if a < 2: k.go('chapter_review')
        ok('three failures end the attempts, on three separate forms', k.state() == 'mastery_failed_final' and len(set(sum(forms, []))) == 48, k.state())
        ok('a fourth attempt is refused', k.error('mastery_check') == 'governed_mastery_forms_exhausted', k.error('mastery_check'))
    def second_school():
        other.practise(); other.go('mastery_check'); ok('a pupil in the second school passes separately', other.state() == 'mastery_passed')
    crowd = [Kid(profile, names.second_pupil(profile, C['people']['A'])) for _ in range(12)]
    def ready(k): k.go('diagnostic'); k.practise()
    with ThreadPoolExecutor(6) as pool: list(pool.map(ready, crowd))
    crowd, later = crowd[:6], crowd[6:]
    gate = threading.Barrier(6); said = []
    def rush(k):
        with profile.connect() as c:
            work.service(c); gate.wait(); t = time.time()
            try: c.execute('SELECT public.service_launch_governed_learning(%s,%s,%s,%s,NULL,NULL,false)', [k.person['studentId'], k.session, k.enrollment, k.blueprints['mastery_check']]).fetchone(); said.append(('started', round(time.time()-t, 2)))
            except psycopg.Error as e: said.append((e.diag.message_primary, round(time.time()-t, 2)))
    with ThreadPoolExecutor(6) as pool: list(pool.map(rush, crowd))
    print('   SIX PUPILS START TOGETHER:', sorted(said), flush=True)
    with ThreadPoolExecutor(6) as pool: ids = list(pool.map(lambda k: k.launch('mastery_check')['session']['id'], crowd))
    ok('all six can start when they try again', len(set(ids)) == 6)
    said = []; gate2 = threading.Barrier(6)
    def helper(k):
        gate2.wait(); t = time.time()
        for wait in (150, 400, 900, None):
            with profile.connect() as c:
                work.service(c)
                try: c.execute('SELECT public.service_launch_governed_learning(%s,%s,%s,%s,NULL,NULL,false)', [k.person['studentId'], k.session, k.enrollment, k.blueprints['mastery_check']]).fetchone(); return said.append(('started', round(time.time()-t, 1)))
                except psycopg.errors.LockNotAvailable: c.rollback()
            if wait: time.sleep(wait / 1000 * (.5 + random.random()))
        said.append(('refused', round(time.time()-t, 1)))
    with ThreadPoolExecutor(6) as pool: list(pool.map(helper, later))
    print('   SAME, WITH THE STAFF RETRY:', sorted(said), flush=True)
    # One pupil starting while another is only answering.
    a, b = later[0], later[1]; sa = a.launch('mastery_check')['session']['id']; one = Kid(profile, names.second_pupil(profile, C['people']['A'])); one.go('diagnostic'); one.practise(); stop = threading.Event(); res = []
    def answering():
        while not stop.is_set():
            with profile.connect() as c:
                work.service(c); t = time.time()
                try: c.execute('SELECT public.service_governed_learning_operation(%s,%s,%s,%s,%s)', [a.person['studentId'], a.session, sa, 'serve', Jsonb({})]).fetchone(); res.append('ok')
                except psycopg.errors.LockNotAvailable: res.append('busy'); c.rollback()
            time.sleep(.05)
    th = threading.Thread(target=answering); th.start(); time.sleep(.5); res.clear(); one.launch('mastery_check'); stop.set(); th.join()
    print('   ANOTHER PUPIL OPENING QUESTIONS DURING ONE START:', {x: res.count(x) for x in set(res)}, flush=True)
    with ThreadPoolExecutor(5) as pool:
        for job in [pool.submit(f) for f in (passer, edge, skill, last)]: job.result()
    second_school()
    with profile.connect() as c:
        for who in ('A', 'B'):
            p = C['people'][who]; s = work.new_session(profile, p['teacherId'])
            try:
                rows = c.execute('SELECT public.service_teacher_dashboard_rows(%s,%s,%s,%s)', [p['teacherId'], s, p['classId'], p['assignmentId']]).fetchone()[0]; text = json.dumps(rows, default=str)
                
                import re
                print('   teacher keys', {a: (len(v) if isinstance(v, (list, dict)) else v) for a, v in rows.items()})
                mine = [k.person['studentId'] for k in kids.values()]
                ok(f'teacher in school {who} reads only their own class list', all((x in text) == (who == 'A') for x in mine) and (other.person['studentId'] in text) == (who == 'B'), text[-600:])
            except psycopg.Error as x: ok(f'teacher in school {who} can read the class', False, x.diag.message_primary); c.rollback()

def promotion(profile):
    """Would a later move from pilot to full release still be possible? Rolled back."""
    rows = rep.years.profile_rows(profile, "SELECT class_id::text,count(*) FROM learning_sessions WHERE mode='mastery_check' AND status='completed' AND curriculum_release_id=%s AND academic_context_status='exact' GROUP BY 1", [C['release']])
    ok('finished final checks are stored under the right class', {r[0] for r in rows} == {C['people'][x]['classId'] for x in 'AB'} and dict(rows)[C['people']['B']['classId']] == 1, rows)
    print('   busy answers retried in total:', BUSY['n'])
    with profile.connect() as c: C['guard'] = c.execute("SELECT string_agg(quote_ident(tgname),',') FROM pg_trigger WHERE tgfoid='private.guard_curriculum_transition_status()'::regprocedure").fetchone()[0]
    q = """SELECT purpose,count(*) FROM assessment_blueprints WHERE curriculum_release_id=%s AND status='pilot' GROUP BY 1 ORDER BY 1"""
    with profile.connect() as c:
        ok('one current version of each part', c.execute(q, [C['release']]).fetchall() == [('chapter_review', 1), ('diagnostic', 1), ('mastery_check', 1), ('practice', 1)])
    for label, extra in (('retired', ''), ('kept', "UPDATE assessment_blueprints SET status='pilot' WHERE curriculum_release_id=%s AND version_number=1 AND purpose='practice';")):
        with profile.connect() as c:
            try:
                with c.transaction(force_rollback=True):
                    if extra: c.execute(extra, [C['release']])
                    c.execute("INSERT INTO curriculum_release_gate_checks(curriculum_release_id,gate_code,status,evidence,notes,checked_at) VALUES(%s,'external_sme_approved','passed','{}','x',now())", [C['release']])
                    c.execute("UPDATE assessment_blueprints SET status='production' WHERE curriculum_release_id=%s AND status='pilot'", [C['release']])
                    c.execute('ALTER TABLE curriculum_releases DISABLE TRIGGER ' + C['guard']) if C.get('guard') else None
                    c.execute("UPDATE curriculum_releases SET status='production' WHERE id=%s", [C['release']]); said = 'accepted'
            except psycopg.Error as e: said = e.diag.message_primary
        print('   later full release, old versions', label, '->', said)
        ok(f'later full release with old versions {label}', said == 'accepted' if label == 'retired' else said.startswith('curriculum_release_unit_blueprints_incomplete'), said)

def run(profile):
    staff.prepare(profile)
    for p in (staff.FORWARD, handover.FORWARD, names.FORWARD, years.FORWARD, rep.FORWARD): locks.package(profile, p)
    C['v1'] = dict(C['bp']); C['v1items'] = set(C['kind'])
    ok('invented course installed: 52 practice and 28 starting-check questions', len(C['v1items']) == 80)
    if 0: import code; code.interact(local=globals() | locals())
    first = scenario(profile); kids, other, _, _, _, before, done, s1, s2 = first
    print('  stage 1 done', flush=True)
    # A real undo leaves retired records behind, so a corrected package needs new version numbers.
    new, fwd, back = course.package(C); fwd = fwd.replace("IF (SELECT jsonb_object_agg(purpose,id) FROM assessment_blueprints WHERE curriculum_release_id=r)", "IF (SELECT jsonb_object_agg(purpose,id) FROM assessment_blueprints WHERE curriculum_release_id=r AND status='pilot')")
    fwd = fwd.replace("'reh_final_v2'", "'reh_final_v3'").replace("||'_v2'", "||'_v3'").replace("m||'_v2'", "m||'_v3'").replace("WHEN 'chapter_review' THEN 1 ELSE 2 END,'draft'", "WHEN 'chapter_review' THEN 2 ELSE 3 END,'draft'").replace('reh_final_0', 'reh_g_0').replace('reh_final_1_', 'reh_g_1_').replace('reh_final_2_', 'reh_g_2_')
    (OUT / 'again.sql').write_text(fwd); (OUT / 'again-restore.sql').write_text(back)
    locks.package(profile, str(OUT / 'again.sql')); C['new'] = new; ok('a corrected package can be installed after an undo')
    journeys(profile, kids, other, done, s1, s2)
    locks.package(profile, str(OUT / 'again-restore.sql'), expected=rep.p0001('final_check_in_use')); ok('undo refuses once a pupil has used the new version')
    promotion(profile)

def main():
    os.umask(0o077); install_course()
    with tempfile.TemporaryDirectory(prefix='haiedu-reh-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                try: run(profile)
                except Exception:
                    import traceback; traceback.print_exc(); FAILED.append('stopped')
    print(f'{len(GOOD)} passed, {len(FAILED)} failed', FAILED)
main()
