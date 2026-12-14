import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {previewDirectoryImport as preview,confirmDirectoryImport as confirm} from '../scripts/national-directory-import.mjs';
import {id,nationalSchool} from './fixtures/national-db.mjs';
import {yearEdge} from './fixtures/year-edge.mjs';
import {betaRoute} from './fixtures/beta-school.mjs';

const manifest=(...links)=>({version:'haiedu-school-regions-v1',links});
const link=(n,regionId=id(600))=>({schoolId:id(n),regionId});
const approval=({fingerprint})=>({confirm:'linkSchools',fingerprint});
const reject=(work,message)=>assert.rejects(work,{message});

test('only bounded versioned mappings and an explicit matching confirmation are accepted',async()=>{
  let calls=0;
  const idle=()=>{calls++};
  const valid=manifest(link(1));
  for(const bad of [null,{},[],{...valid,version:2},{...valid,actorId:id(10)},manifest(),
    manifest(...Array.from({length:51},(_,i)=>link(i+1))),{...valid,links:Array(1)}])
    await reject(preview(idle,bad),'invalid_manifest');
  const trap={...link(1),get email(){throw Error('unexpected access')}};
  for(const bad of [null,{},trap,{...link(1),regionId:null},{...link(1),requestId:id(300)},
    {...link(1),schoolId:'unknown'},[id(1),id(2)]])
    await reject(preview(idle,manifest(bad)),'invalid_link');
  await reject(preview(idle,manifest(link(1),link(1))),'duplicate_school');
  await reject(preview(idle,manifest(link(1),link(1,id(601)))),'duplicate_school');
  for(const bad of [true,{},null,{confirm:'yes',fingerprint:'0'.repeat(64)},{confirm:'linkSchools'},
    {confirm:'linkSchools',fingerprint:'0'.repeat(64),skipChecks:true}])
    await reject(confirm(idle,valid,bad),'confirmation_required');
  assert.equal(calls,0);
});

test('master preview and resumable confirmation use the real local handler, membership and link receipts',async t=>{
  const {db,close,call}=await nationalSchool();
  t.after(close);
  const client=n=>{
    const actor=yearEdge(db,n,{betaMode:'rehearsal-v1',nationalMode:'rehearsal-v1'});
    return async command=>{
      const {status,body}=await actor.post(betaRoute,{action:'national',command});
      if(status!==200)throw Error(command.op+' '+status);
      return body.data;
    };
  };
  const master=client(10);
  const region=async name=>(await master({op:'createRegion',name,requestId:randomUUID()})).regionId;
  const a=await region('Արևմուտք'), b=await region('Արևելք');
  await db.exec(`insert into public.schools(id,name,school_code)
    select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'School '||i,'S'||i
    from generate_series(301,328) i`);
  const count=async()=>(await db.query("select count(*)::int n from private.national_receipts_26 where operation='linkSchool'")).rows[0].n;
  const plan=manifest(link(1,a),link(2,b),...Array.from({length:11},(_,i)=>link(318+i,i%2?b:a)));
  await reject(preview(client(11),plan),'master_required');
  await reject(preview(master,manifest(link(1,a),link(2,id(999)))),'unknown_region');
  await reject(preview(master,manifest(link(1,a),link(888,b))),'unknown_school');
  const review=await preview(master,plan);
  const approved=approval(review);
  assert.equal(review.remaining,13);
  assert.equal(review.links.at(-1).school,'School 328');
  assert.equal(review.links.at(-1).region,'Արևմուտք');
  assert.deepEqual(await preview(master,manifest(...plan.links.toReversed())),review);
  await reject(confirm(master,manifest(...plan.links.slice(0,-1),link(328,b)),approved),'preview_changed');
  await reject(confirm(master,plan,{...approved,fingerprint:'0'.repeat(64)}),'preview_changed');
  assert.equal(await count(),0);

  const attempted=[];
  let lost=false;
  const interrupted=async c=>{
    const result=await master(c);
    if(c.op==='linkSchool'){
      attempted.push(c.schoolId);
      if(!lost&&attempted.length===2){
        lost=true;
        throw Error('simulated loss after commit');
      }
    }
    return result;
  };
  await reject(confirm(interrupted,plan,approved),'directory_interrupted');
  assert.equal(await count(),2);
  const progress=await confirm(interrupted,plan,approved);
  assert.deepEqual(progress,{fingerprint:review.fingerprint,total:13,linked:10,remaining:1,complete:false});
  const done=await confirm(interrupted,plan,approved);
  assert.deepEqual(done,{...progress,linked:1,remaining:0,complete:true});
  assert.deepEqual(await confirm(interrupted,plan,approved),{...done,linked:0});
  assert.deepEqual(attempted,review.links.map(r=>r.schoolId));
  assert.equal(await count(),13);
  // The real directory places unmapped schools first. The conflicting
  // target is now on a later page, after a new valid pending school.
  const changed=manifest(link(301,a),link(328,b));
  await reject(confirm(master,changed,approved),'school_already_assigned');
  assert.equal(await count(),13);
  await call(10,{op:'delegate',membershipId:id(21),regionId:null,days:7,requestId:randomUUID()});
  await reject(confirm(client(11),plan,approved),'master_required');
  assert.equal((await call(10,{op:'directory'})).unmapped,17);
});

test('labels and IDs are pinned while retries tolerate progress, malformed pages and lost replies stop the batch',async()=>{
  const plan=manifest(...Array.from({length:50},(_,i)=>link(i+1)));
  const directory={scope:'master',regions:[{id:id(600),name:'First'}]};
  const schools=plan.links.map(({schoolId},i)=>({id:schoolId,name:'Campus '+i,regionId:null}));
  const writes=[];
  const read=async c=>{
    if(c.op==='directory')return directory;
    if(c.op==='schools')return {schools:schools.slice(c.offset,c.offset+25),hasMore:c.offset===0};
    writes.push(c);
    return {schoolId:id(999),regionId:c.regionId};
  };
  const approved=approval(await preview(read,plan));
  schools[49].name='Changed';
  await reject(confirm(read,plan,approved),'preview_changed');
  schools[49].name='Campus 49';
  const last=schools[49];
  schools[49]=schools[1];
  await reject(confirm(read,plan,approved),'invalid_directory');
  schools[49]=last;
  assert.equal(writes.length,0);
  await reject(confirm(read,plan,approved),'directory_interrupted');
  await reject(confirm(read,plan,approved),'directory_interrupted');
  assert.equal(writes.length,2);
  assert.deepEqual(writes[0],writes[1]);
  assert.deepEqual(Object.keys(writes[0]).sort(),['op','regionId','requestId','schoolId']);
  assert.match(writes[0].requestId,/^[a-f0-9]{8}-[a-f0-9]{4}-8[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
});

test('a bounded lookup never proceeds past forty pages or writes an unresolved mapping',async()=>{
  let pages=0,writes=0;
  const call=c=>{
    if(c.op==='directory')return {scope:'master',regions:[{id:id(600),name:'First'}]};
    if(c.op==='schools'){
      pages++;
      return {schools:Array.from({length:25},(_,i)=>({id:id(c.offset+i+1),name:'S',regionId:null})),hasMore:true};
    }
    writes++;
  };
  await reject(preview(call,manifest(link(1001))),'directory_page_limit');
  assert.equal(pages,40);
  assert.equal(writes,0);
});
