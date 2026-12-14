"""Local-only PostgreSQL races. Uses the cached image, no mounts or published ports."""
from pathlib import Path
import os
import selectors
import subprocess
import time

ROOT = Path(__file__).resolve().parents[1]
SOCKET = "unix:///var/run/docker.sock"
DOCKER = ["docker", f"--host={SOCKET}"]
ENV = {k: v for k, v in os.environ.items() if k not in (
    "DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"
)}


def invoke(cmd, sql=None):
    process = subprocess.run(cmd, cwd=ROOT, input=sql, capture_output=True, text=True, env=ENV, timeout=60)
    if process.returncode:
        raise RuntimeError(process.stderr[-1000:])
    return process.stdout.strip()


def uid(n):
    return f"'00000000-0000-4000-8000-{n:012}'"


def main():
    seed = invoke(["node", "--input-type=module", "-e", """
import {schemaSQL,foundationSQL,seedSQL} from './tests/fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './tests/fixtures/year-classrooms-db.mjs';
import {readFileSync} from 'node:fs';
const file=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
console.log(schemaSQL+foundationSQL+seedSQL+file('02-progression')+classroomSQL+file('04-enrollment'));
"""])
    cid = invoke(DOCKER + ["run", "-d", "--rm", "--network", "none", "--pull", "never",
                           "--tmpfs", "/var/lib/postgresql/data", "-e", "POSTGRES_HOST_AUTH_METHOD=trust",
                           "postgres:17.6", "-c", "listen_addresses="])
    try:
        pg = DOCKER + ["exec", "-i", cid, "psql", "-XqAt", "-U", "postgres", "-v", "ON_ERROR_STOP=1"]
        for _ in range(60):
            try:
                if invoke(pg, "select pg_is_in_recovery()=false;") == "t":
                    break
            except RuntimeError:
                time.sleep(.25)
        else:
            raise RuntimeError("PostgreSQL startup failed")
        # The image first boots a temporary init server. Wait for the final server.
        invoke(DOCKER + ["exec", cid, "sh", "-c",
                         'until [ "$(cat /proc/1/comm)" = postgres ]; do sleep .1; done'])
        invoke(pg, "create database fixture;")
        grant = f"select service_approve_placement_subject_185({uid(11)},{uid(111)},{uid(1)},{uid(71)},{uid(51)});"
        create = f"select service_create_subject_classroom_185({uid(13)},{uid(113)},{uid(1)},{uid(31)},{uid(81)},'A');"
        worker = f"select service_reconcile_placement_subjects_185({uid(1)},{uid(31)},{uid(61)},{uid(51)});"
        invoke(pg + ["-d", "fixture"], seed + create + grant)
        updates = {
            "placement_end": f"update private.school_placements set ended_at=clock_timestamp() where id={uid(71)};",
            "membership_end": f"update institutional_memberships set status='ended' where id={uid(26)};",
            "teacher_revoked": f"update teacher_subject_authorizations set status='revoked' where id={uid(91)};",
            "teacher_suspended": f"update profiles set account_status='suspended' where id={uid(13)};",
            "year_closed": f"update academic_years set status='closed' where id={uid(31)};",
        }
        cases = [("double_worker", worker, worker)]
        for name, change in updates.items():
            cases.append((name + "_first", change, worker))
            cases.append((name + "_last", worker, change))
        for name, first, second in cases:
            invoke(pg, f"create database {name} template fixture;")
            client = pg + ["-d", name]
            # Hold the first operation uncommitted until its contender demonstrably
            # waits for a lock (or safely skips a locked placement).
            with subprocess.Popen(client, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                  text=True, env=ENV) as leader:
                leader.stdin.write("begin;\n" + first + "\n\\echo LOCKED\n")
                leader.stdin.flush()
                with selectors.DefaultSelector() as ready:
                    ready.register(leader.stdout, selectors.EVENT_READ)
                    assert ready.select(10), "first operation did not start"
                for line in leader.stdout:
                    if line.strip() == "LOCKED":
                        break
                else:
                    raise RuntimeError(leader.stderr.read()[-400:])
                with subprocess.Popen(client, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                      text=True, env=ENV) as follower:
                    follower.stdin.write("set application_name = 'contender';set statement_timeout='20s';\n"+second+"\n")
                    follower.stdin.close()
                    try:
                        for _ in range(60):
                            if invoke(pg, "select count(*) from pg_stat_activity where application_name='contender' "
                                          "and wait_event_type='Lock';") == "1":
                                break
                            if name == "placement_end_first" and follower.poll() == 0:
                                break
                            time.sleep(.025)
                        else:
                            raise AssertionError(name+" did not overlap")
                    finally:
                        leader.stdin.write("commit;\n")
                        leader.stdin.close()
                    assert leader.wait(10) == 0, leader.stderr.read()[-400:]
                    status = follower.wait(10)
                    error = follower.stderr.read()
                    if name == "year_closed_first":
                        assert status and "enrollment_scope_unavailable" in error, error
                    else:
                        assert status == 0, error[-400:]
            # Replay must never recreate access after a departure or duplicate a row.
            if not name.startswith("year_closed"):
                invoke(client, worker)
            count = invoke(client, "select count(*) filter(where status='active'),count(*) "
                           "from institutional_class_enrollments;")
            expected = "1|1" if name == "double_worker" else ("0|0" if name.endswith("_first") else "0|1")
            assert count == expected, (name,count,expected)
            print("PASS", name, flush=True)
    finally:
        invoke(DOCKER + ["stop", "--time", "3", cid])


if __name__ == "__main__":
    main()
