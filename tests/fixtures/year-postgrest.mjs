// No published port, URL input, provider key, image pull or external network.
// Each PostgREST process has its own fixed test role. This checks SQL grants
// and RPC transactions, not JWT authentication or the hosted gateway.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {PostgrestClient} from '@supabase/postgrest-js';

const env={...process.env};
for(const key of ['DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH']) delete env[key];
const docker=(args,input)=>execFileSync('docker',['--host=unix:///var/run/docker.sock',...args],{
  input,env,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024,
});

// The client makes its real HTTP request inside PostgreSQL's isolated
// loopback namespace. Transport is provided by the stock image's HTTP::Tiny.
const send=String.raw`
use strict;
use HTTP::Tiny;
use JSON::PP;
my $q=decode_json(do { local $/; <STDIN> });
utf8::encode($q->{content});
my $http=HTTP::Tiny->new(timeout=>8, max_redirect=>0);
my $r=$http->request($q->{method}, $q->{url}, {
  headers=>$q->{headers},content=>$q->{content}
});
print "$r->{status}\n$r->{content}";
`;

export async function withYearPostgrest(schema,run) {
  const owned=[];
  function start(...args) {
    const container=docker(['run','--pull=never','--rm','--detach',...args]).trim();
    assert.match(container,/^[a-f0-9]{64}$/);
    owned.push(container);
    return container;
  }
  try {
    const pg=start('--network=none','--tmpfs','/var/lib/postgresql/data',
      '-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17.6','-c','listen_addresses=127.0.0.1');
    const sql=input=>docker(['exec','-i',pg,'psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres'],input).trim();
    let ready=false;
    for(let i=0;i<90;i++) {
      if(docker(['exec',pg,'sh','-c','pg_isready -q -h 127.0.0.1 -U postgres && echo ready || :']).trim()==='ready'){
        ready=true;
        break;
      }
      await pause(150);
    }
    assert.ok(ready,'PostgreSQL startup timed out');
    assert.equal(sql('show server_version_num'),'170006');
    sql(schema);
    let calls=0;
    const clients={};
    for (const [role,port] of [['anon',3001],['authenticated',3002],['service_role',3003]]) {
      const login='fixture_gateway_'+role;
      sql('create role '+login+' login noinherit; grant '+role+' to '+login+';');
      start('--network=container:'+pg,'-e','PGRST_DB_URI=postgresql://'+login+'@127.0.0.1/postgres',
        '-e','PGRST_DB_ANON_ROLE='+role,'-e','PGRST_DB_SCHEMAS=public','-e','PGRST_SERVER_HOST=127.0.0.1',
        '-e','PGRST_SERVER_PORT='+port,'postgrest/postgrest:v14.1');
      const base='http://127.0.0.1:'+port;
      function http(url,options={}) {
        const u=new URL(url);
        assert.equal(u.origin,base);
        assert.ok(u.pathname==='/'||u.pathname==='/profiles'||/^\/rpc\/service_[a-z0-9_]+$/.test(u.pathname));
        const headers=Object.fromEntries(new Headers(options.headers));
        const out=docker(['exec','-i',pg,'perl','-e',send],JSON.stringify({
          url:u.href,headers,method:options.method??'GET',content:options.body??'',
        }));
        const split=out.indexOf('\n');
        const status=Number(out.slice(0,split));
        return new Response(status===204?null:out.slice(split+1),{status,headers:{'Content-Type':'application/json'}});
      }
      let started=false;
      for(let i=0;i<60;i++) {
        if(http(base).ok){started=true;break;}
        await pause(200);
      }
      assert.ok(started,'PostgREST startup timed out for '+role);
      clients[role]=new PostgrestClient(base,{fetch:async(url,options)=>{
        assert.equal(options.method,new URL(url).pathname==='/profiles'?'GET':'POST');
        calls++;
        return http(url,options);
      }});
    }
    await run({clients,sql});
    console.log('PASS '+calls+' HTTP requests on isolated PostgreSQL 17.6 and PostgREST v14.1');
  } finally {
    const errors=[];
    for(const container of owned.reverse()){
      try { docker(['stop','-t','2',container]); } catch (e) { errors.push(e); }
    }
    if(errors.length)throw new AggregateError(errors,'Incomplete fixture cleanup');
  }
}
