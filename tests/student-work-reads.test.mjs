import test from 'node:test';
import assert from 'node:assert/strict';
import {readStudentWork} from '../web/student-work-reads.mjs';

const inbox={action:'inbox',payload:{state:'current'}};
const activity={action:'activity',payload:{}};
const active=()=>true;
function fixture(){
  const calls=[], pending=[];
  const client={functions:{invoke(name,{body}){
    assert.equal(name,'get-student-work');
    calls.push(body);
    return new Promise((resolve,reject)=>pending.push({resolve,reject}));
  }}};
  return {calls,pending,read:(body,current=active)=>readStudentWork(client,body,current)};
}

test('inbox and activity serialize for one client, without sharing results or delaying another client',async()=>{
  const a=fixture(),b=fixture();
  const first=a.read(inbox),second=a.read(activity),independent=b.read(activity);
  assert.deepEqual(a.calls,[inbox]);
  assert.deepEqual(b.calls,[activity]);
  b.pending[0].resolve({data:1});
  assert.deepEqual(await independent,{data:1});
  a.pending[0].resolve({data:2});
  assert.deepEqual(await first,{data:2});
  await Promise.resolve(); // the next request follows the completion signal
  assert.deepEqual(a.calls,[inbox,activity]);
  a.pending[1].resolve({data:3});
  assert.deepEqual(await second,{data:3});
});
test('a failed read releases the next current request and skips a disposed view without retrying',async()=>{
  const a=fixture();
  let current=true;
  const first=a.read(activity),stale=a.read(inbox,()=>current),last=a.read(activity);
  current=false;
  a.pending[0].reject(new Error('fixture_failure'));
  await assert.rejects(first,/fixture_failure/);
  await assert.rejects(stale,/stale_student_work/);
  assert.deepEqual(a.calls,[activity,activity]);
  a.pending[1].resolve({data:4});
  assert.deepEqual(await last,{data:4});
});
