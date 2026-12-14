import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {id,nationalSchool,nationalSQL,seedDirectory} from './fixtures/national-db.mjs';

const deny=(request,code='42501')=>assert.rejects(request,{code});
const mutation=(op,fields)=>({op,requestId:randomUUID(),...fields});
const grant=(membershipId,regionId,days=10)=>mutation('delegate',{membershipId,regionId,days});
const revoke=delegationId=>mutation('revoke',{delegationId});
const link=(n,regionId)=>mutation('linkSchool',{schoolId:id(n),regionId});
const directory={op:'directory'};
const empty={scope:'none',regions:[],unmapped:null,expiresAt:null};
const schools=(regionId,offset=0)=>({op:'schools',regionId,offset});
const delegates=(offset=0)=>({op:'delegates',offset});

test('national registry separates school administration, delegated oversight and master governance',async t=>{
  const {db,close,call}=await nationalSchool();
  t.after(()=>close());
  const rows=async(sql,args=[])=>(await db.query(sql,args)).rows;
  const master=command=>call(10,command);
  const schoolA=command=>call(11,command);
  const schoolB=command=>call(12,command);
  const initial=await rows('select * from public.institutional_memberships order by id');

  await t.test('all registry relations are private, and service traffic must pass the checked dispatcher',async()=>{
    for(const role of ['anon','authenticated','service_role']){
      for(const relation of ['regions','region_schools','delegations','revocations','national_receipts']){
        assert.deepEqual(await rows(`select relrowsecurity,has_table_privilege($1::name,oid,
          'select,insert,update,delete,truncate,references,trigger') as allowed
          from pg_class where oid=$2::regclass`,[role,'private.'+relation+'_26']),
        [{relrowsecurity:true,allowed:false}]);
      }
      for(const fn of ['private.hierarchy_26(uuid,jsonb)','private.directory_26(uuid)',
        'private.current_delegation_26(uuid)','private.assert_scope_26(uuid,uuid,boolean)',
        'public.service_national_26(uuid,uuid,jsonb)']){
        assert.deepEqual(await rows("select has_function_privilege($1::name,$2::text,'execute') allowed",
          [role,fn]),[{allowed:role==='service_role'&&fn.startsWith('public.')}]);
      }
    }
  });

  await t.test('live AAL2 administrator identity is required even for discovery',async()=>{
    assert.deepEqual(await master(directory),{scope:'master',regions:[],unmapped:2,expiresAt:null});
    assert.deepEqual(await schoolA(directory),empty);
    assert.deepEqual(await schoolB(directory),empty);
    for(const n of [13,16,18])await deny(call(n,directory));
    await deny(call(11,directory,112));
    await deny(call(10,directory,111));
    await db.query("update auth.sessions set aal='aal1' where id=$1",[id(110)]);
    await deny(master(directory));
    await db.query("update auth.sessions set aal='aal2' where id=$1",[id(110)]);
    await deny(schoolA(schools(null)));
    assert.deepEqual((await master(delegates())).memberships.map(m=>m.grantRegionId),[null,null]);
    await deny(master(grant(id(21),null)),'PT409');
    await deny(master({...directory,actor:id(10)}),'22023');
    await deny(master({op:'schools',offset:0}),'22023');
  });

  const {regionA,regionB}=await seedDirectory(call);
  await t.test('only the master links schools and delegates a valid home region or national scope',async()=>{
    for(const name of [' ','N\nS','X'.repeat(81),'X\u202eY'])await deny(master(mutation('createRegion',{name})),'22023');
    await deny(master(mutation('createRegion',{name:'Հյուսիս'})),'PT409');
    await deny(master(link(1,regionB)),'PT409');
    await deny(master(link(2,regionB)),'PT409');
    await deny(master(schools(id(7777))));
    await deny(schoolA(link(1,regionA)));
    await deny(schoolA(delegates()));
    await deny(schoolA(grant(id(21),null)));
    await deny(master(grant(id(21),regionB)),'PT409');
    await deny(master(grant(id(23),regionA)),'PT409');
    for(const duration of [0,366])await deny(master(grant(id(21),regionA,duration)),'22023');
    await db.query("update public.profiles set account_status='suspended' where id=$1",[id(11)]);
    assert.deepEqual((await master(delegates())).memberships.map(m=>m.grantRegionId),[null,regionB]);
    await deny(master(grant(id(21),regionA)),'PT409');
    await db.query("update public.profiles set account_status='active' where id=$1",[id(11)]);
    const {memberships}=await master(delegates());
    assert.deepEqual(memberships.map(m=>[m.id,m.delegationId]),[[id(21),null],[id(22),null]]);
    for(const m of memberships)assert.deepEqual(Object.keys(m).sort(),
      ['delegationId','expiresAt','grantRegionId','id','regionId','schoolId','schoolName']);
    assert.deepEqual(memberships.map(m=>m.grantRegionId),[regionA,regionB]);
  });

  const commandA=grant(id(21),regionA), commandB=grant(id(22),null,365);
  const regional=await master(commandA), national=await master(commandB);
  await t.test('one grant per person, stable receipts and disjoint national and regional directories',async()=>{
    assert.deepEqual(await master(commandA),regional);
    await deny(master({...commandA,regionId:null}),'PT409');
    await deny(master(grant(id(21),null)),'PT409');
    await deny(master(grant(id(22),regionB)),'PT409');
    const a=await schoolA(directory), b=await schoolB(directory), all=await master(directory);
    assert.deepEqual(a,{scope:'regional',expiresAt:regional.expiresAt,unmapped:null,
      regions:[{id:regionA,name:'Հյուսիս',schools:1}]});
    assert.deepEqual(b,{scope:'national',expiresAt:national.expiresAt,unmapped:null,regions:all.regions});
    assert.equal(all.regions.length,2);
    assert.equal(all.unmapped,0);
    assert.deepEqual((await schoolA(schools(regionA))).schools.map(s=>s.id),[id(1)]);
    assert.deepEqual((await schoolB(schools(null))).schools.map(s=>s.id),[id(1),id(2)]);
    assert.deepEqual((await schoolB(schools(regionB))).schools.map(s=>s.id),[id(2)]);
    await deny(schoolA(schools(null)));
    await deny(schoolA(schools(regionB)));
    await deny(schoolB(delegates()));
    await deny(schoolB(revoke(regional.delegationId)));
    assert.deepEqual((await master(delegates())).memberships.map(m=>m.grantRegionId),[null,null]);
    assert.deepEqual((await master(delegates())).memberships.map(m=>m.delegationId),
      [regional.delegationId,national.delegationId]);
    // National visibility of School A must give no authority there.
    await deny(db.transaction(async tx=>{
      await tx.exec('set local role service_role');
      await tx.query("select public.service_beta_support_19($1,$2,$3,'supportList',$4)",
        [id(12),id(112),id(1),'{"offset":0}']);
    }));
    assert.deepEqual(await rows('select * from public.institutional_memberships order by id'),initial);
  });

  await t.test('reinstallation preserves immutable directory, revocations and receipts',async()=>{
    const remove=revoke(regional.delegationId);
    assert.deepEqual(await master(remove),{delegationId:regional.delegationId,revoked:true});
    await db.exec(nationalSQL());
    assert.deepEqual(await master(remove),{delegationId:regional.delegationId,revoked:true});
    await deny(master(revoke(regional.delegationId)),'PT409');
    assert.deepEqual(await master(commandA),regional);
    assert.deepEqual(await schoolA(directory),empty);
    await deny(schoolA(schools(regionA)));
    assert.deepEqual(await master(commandB),national);
    for(const table of ['regions','region_schools','delegations','revocations','national_receipts'])
      await deny(db.exec('delete from private.'+table+'_26'),'55000');
    const [audit]=await rows('select count(*)::int writes from private.national_receipts_26');
    assert.equal(audit.writes,7);
  });

  await t.test('loss of membership and account suspension block existing grants, even on rehire',async()=>{
    await db.query("update public.profiles set account_status='suspended' where id=$1",[id(12)]);
    await deny(schoolB(schools(null)));
    assert.equal((await master(delegates())).memberships[1].delegationId,national.delegationId);
    await db.query("update public.profiles set account_status='active' where id=$1",[id(12)]);
    await db.query("update public.institutional_memberships set status='ended',valid_to=now(),end_reason='role_change' where id=$1",[id(22)]);
    await db.query(`insert into public.institutional_memberships(id,school_id,person_id,role,valid_from,status,valid_to)
      values ($1,$2,$3,'school_admin',now(),'active',now()+interval '1 day')`,[id(8001),id(2),id(12)]);
    assert.deepEqual(await schoolB(directory),empty);
    await deny(schoolB(schools(null)));
    const short=await master(grant(id(8001),regionB,365));
    const [member]=await rows('select valid_to from public.institutional_memberships where id=$1',[id(8001)]);
    assert.equal(Date.parse(short.expiresAt),member.valid_to.getTime());
    assert.equal((await schoolB(directory)).scope,'regional');
    await deny(schoolB(schools(null)));
  });

  await t.test('an expired grant never revives and page boundaries omit or repeat no schools',async()=>{
    await db.query(`insert into private.delegations_26(actor_id,membership_id,school_id,region_id,granted_by,starts_at,expires_at)
      values ($1,$2,$3,$4,$5,now()-interval '2 days',now()-interval '1 second')`,
      [id(11),id(21),id(1),regionA,id(10)]);
    assert.deepEqual(await schoolA(directory),empty);
    await deny(schoolA(schools(regionA)));
    assert.equal((await master(delegates())).memberships[0].grantRegionId,regionA);
    await db.exec(`insert into public.schools(id,name,school_code)
      select gen_random_uuid(),'Synthetic '||i,'S'||i from generate_series(1,27) i`);
    const page1=await master(schools(null)),page2=await master(schools(null,25));
    assert.equal(page1.hasMore,true);
    assert.equal(page2.hasMore,false);
    assert.equal(page1.schools.length,25);
    assert.equal(new Set([...page1.schools,...page2.schools].map(s=>s.id)).size,29);
    assert.ok(page1.schools.every(s=>s.regionId===null));
    assert.equal((await master(directory)).unmapped,27);
    await master(grant(id(21),null));
    assert.deepEqual((await schoolA(schools(null))).schools.map(s=>s.id),[id(1),id(2)]);
    assert.equal((await schoolA(directory)).unmapped,null);
  });
});
