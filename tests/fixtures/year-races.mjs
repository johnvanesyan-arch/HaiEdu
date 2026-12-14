// Explicit local-only integration check. No target, host port or credentials accepted.
// Requires an already cached postgres:17.6 Linux image. This file is outside npm test.
import assert from 'node:assert/strict';
import {id} from './year-lifecycle-db.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
export async function withYearPostgres(run) {
  const env = {...process.env};
  for (const k of ['DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH']) delete env[k];
  const endpoint = '--host=unix:///var/run/docker.sock';
  const docker = (args,input) => execFileSync('docker',[endpoint,...args],{input,encoding:'utf8',env,timeout:30000}).trim();
  const container = docker(['run','--pull=never','--rm','--network=none','--tmpfs','/var/lib/postgresql/data',
    '--tmpfs','/recovery:mode=1777','-d','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17.6','-c','listen_addresses=']);
  assert.match(container,/^[a-f0-9]{64}$/);
  const psql = ['exec','-i',container,'psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres'];
  const sql = statement => docker(psql, statement);
  const uuid = n => "'"+id(n)+"'";
  // A second data directory, process and socket in the same offline container.
  // The fixture provisions only synthetic roles, never copies provider globals.
  function restoreInFreshCluster(roles,verify) {
    const run=(args,input)=>docker(['exec','-i','-u','postgres',container,...args],input);
    const target=statement=>run(['psql','-h','/recovery','-XqAt','-v','ON_ERROR_STOP=1','postgres'],statement);
    const dir='/recovery/cluster';
    run(['pg_dump','-U','postgres','-Fc','-f','/recovery/year.dump','postgres']);
    run(['initdb','-D',dir,'-A','trust','--no-instructions']);
    run(['pg_ctl','-D',dir,'-o',"-k /recovery -c listen_addresses=''","-l","/recovery/log",'-w','start']);
    try{
      assert.equal(target('show listen_addresses;'),'');
      assert.notEqual(target('select system_identifier from pg_control_system();'),
        sql('select system_identifier from pg_control_system();'));
      target(roles);
      run(['pg_restore','-h','/recovery','--exit-on-error','--single-transaction','-d','postgres','/recovery/year.dump']);
      verify(target);
    }finally{
      run(['pg_ctl','-D',dir,'-m','fast','-w','stop']);
    }
  }
  async function race(first,second,expectError) {
    const session = () => {
      const proc = spawn('docker',[endpoint,...psql],{env});
      const state = {proc,text:'',error:'',closed:once(proc,'close')};
      proc.stdout.on('data',data=>state.text+=data);
      proc.stderr.on('data',data=>state.error+=data);
      return state;
    };
    const a = session();
    const b = session();
    try {
      a.proc.stdin.write(`begin;set local statement_timeout='18s';\n${first}\nselect 'READY';\n`);
      for (let i=0;i<200 && !a.error && !a.text.includes('READY');i++) await delay(40);
      assert.match(a.text,/READY/,a.error);
      b.proc.stdin.end(`set application_name='second';set statement_timeout='18s';\n${second}\n`);
      let waited=false;
      for (let i=0;i<24 && !b.error;i++) {
        if (sql("select exists(select 1 from pg_stat_activity where application_name='second' and wait_event_type='Lock');")==='t') {
          waited=true; break;
        }
        await delay(25);
      }
      a.proc.stdin.end('commit;\n');
      const [[x],[y]]=await Promise.all([a.closed,b.closed]);
      assert.equal(x,0,a.error);
      assert.ok(waited,'No lock wait observed: '+b.error);
      if (expectError) { assert.notEqual(y,0); assert.match(b.error,expectError); return; }
      assert.equal(y,0,b.error);
      return [JSON.parse(a.text.split('\n')[0]),JSON.parse(b.text)];
    } finally {
      a.proc.stdin.end();
      b.proc.stdin.end();
    }
  }

  try {
    // Wait out both entrypoint bootstrap and the final PostgreSQL startup.
    let ready=false;
    for(let i=0;i<90;i++){
      if (docker(['exec',container,'sh','-c',"test \"$(cat /proc/1/comm)\" = postgres && pg_isready -U postgres -q && echo ready || :"])==='ready'){
        ready=true;break;
      }
      await delay(150);
    }
    assert.ok(ready,'PostgreSQL startup timed out');
    await run({race,sql,uuid,restoreInFreshCluster});
  } finally {
    docker(['stop','-t','3',container]);
  }
}
