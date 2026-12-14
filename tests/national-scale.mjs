// Run explicitly with node tests/national-scale.mjs. Local disposable
// PostgreSQL only. No remote target, user accounts or credentials accepted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';
import {installNational} from './fixtures/national-full.mjs';
import {installScaleBase,seedSchools} from './fixtures/national-scale.mjs';

const regions=10, schools=250, batch=10;
const read=name=>readFileSync('supabase/releases/sprint-26/'+name+'.sql','utf8');
const uuid=n=>"'"+id(n)+"'";
const cmd=c=>"'"+JSON.stringify(c).replaceAll("'","''")+"'::jsonb";
const actor=`${uuid(10)},${uuid(110)}`;
const call=c=>`public.service_national_26(${actor},${cmd(c)})`;
const service="set role service_role;set timezone='UTC';set statement_timeout='22s';";
const round=ms=>Number(ms.toFixed(3));

function section(source,start,end){
  const body=source.split(start);
  assert.equal(body.length,2);
  const rest=body[1].split(end);
  assert.equal(rest.length,2);
  return rest[0];
}

function plan(sql,label,query,settings=''){
  const [result]=JSON.parse(sql(`
    set timezone='UTC';set statement_timeout='22s';${settings}
    explain(analyze,buffers,format json,timing off) ${query}
  `));
  const indexes=new Set(), nodes=[];
  function visit(node){
    if(node['Index Name'])indexes.add(node['Index Name']);
    nodes.push(node);
    (node.Plans??[]).forEach(visit);
  }
  visit(result.Plan);
  const top=result.Plan;
  const summary={ms:result['Execution Time'],blocks:top['Shared Hit Blocks']+top['Shared Read Blocks'],
    tempWritten:top['Temp Written Blocks'],rows:top['Actual Rows'],
    loops:Math.max(...nodes.map(node=>node['Actual Loops'])),indexes:[...indexes].sort()};
  console.log('PLAN',label,JSON.stringify(summary));
  return summary;
}

function sample(sql,label,c){
  // Measure the complete service SQL, including its session/scope checks,
  // without Docker CLI startup or network costs. Skip one warm-up call.
  const timings=JSON.parse(sql(service+`
    create function pg_temp.run_sample() returns jsonb language plpgsql as $$
    declare started timestamptz; value jsonb; times numeric[]:='{}';
    begin
      for i in 0..50 loop
        started:=clock_timestamp();
        value:=${call(c)};
        if i>0 then times:=times||extract(epoch from clock_timestamp()-started)*1000; end if;
        if value is null then raise exception 'empty response'; end if;
      end loop;
      return jsonb_build_object('times',times,'bytes',octet_length(value::text));
    end $$;
    select pg_temp.run_sample();
  `));
  const samples=timings.times.sort((a,b)=>a-b);
  assert.equal(samples.length,50);
  const ms={median:round((samples[24]+samples[25])/2),p95:round(samples[47]),bytes:timings.bytes};
  console.log('RPC',label,JSON.stringify(ms));
}

function measure(sql){
  installNational(sql);
  const year=Number(sql("select extract(year from min(starts_on))::int from academic_years;"));
  const invoke=c=>JSON.parse(sql(service+'select '+call(c)+';'));
  const regional=[];
  for(let i=0;i<regions;i++){
    const {regionId}=invoke({op:'createRegion',name:'District '+i,requestId:id(300+i)});
    regional.push(regionId);
  }
  const links=Array.from({length:schools},(_,i)=>`select ${call({
    op:'linkSchool',requestId:id(1000+i),schoolId:id(10001+i),regionId:regional[i%regions]})};`);
  assert.equal(sql(service+links.join('\n')).split('\n').length,schools);
  sql(`
    -- One urgent escalation for each school, plus 19 closed historical cases.
    insert into private.beta_support_cases_19(school_id,category,status,resolution,opened_at,updated_at,escalated_at)
      select s.id,'outage',case when i=0 then 'escalated' else 'closed' end,
        case when i<>0 then 'restored' end,now()-interval '1 hour',now()-interval '30 minutes',now()-interval '45 minutes'
      from schools s cross join generate_series(0,19) i;
    analyze;
  `);
  const counts=JSON.parse(sql(`select jsonb_build_object(
    'schools',(select count(*) from schools),
    'teachers',(select count(*) from profiles where role='teacher'),
    'students',(select count(*) from private.current_school_placements_185),
    'programmes',count(distinct subject_program_id),'releases',count(distinct curriculum_release_id),
    'completed',count(*) filter(where status='completed'),
    'participants',count(distinct student_id) filter(where status='completed'),
    'active',count(*) filter(where status='active'))
    from learning_sessions where academic_context_status='exact' and provenance_status='exact' and model_provenance_status='exact';`));
  assert.deepEqual(counts,{schools,teachers:schools*4,students:schools*100,programmes:2,releases:3,
    completed:schools*55,participants:schools*50,active:schools*10});
  console.log('PASS synthetic census',JSON.stringify(counts));

  const metrics=section(read('01-analytics'),'-- BEGIN METRICS 26','-- END METRICS 26')
    .replaceAll(/\bp_year\b/g,String(year)).replaceAll(/\bp_as_of\b/g,'statement_timestamp()');
  const settings='set join_collapse_limit=4;';
  assert.equal(sql("show enable_nestloop"),'on');
  assert.equal(sql(`select proconfig @> array['enable_nestloop=off','join_collapse_limit=4']
    from pg_proc where oid='private.measure_26(integer,timestamptz)'::regprocedure`),'t');
  // Exercise both plans on the same population. Compare every output field
  // before timing. Alternate order so a warm cache does not favor one plan.
  const scoped=settings+'set enable_nestloop=off;';
  const projection=`select jsonb_agg(to_jsonb(r) order by region_id)
    from (${metrics}) r(year,region_id,schools,learners,participation);`;
  const reference=JSON.parse(sql(settings+projection));
  assert.equal(reference.length,regions+1);
  assert.deepEqual(JSON.parse(sql(scoped+projection)),reference);
  const timings={baseline:[],scoped:[]};
  for(const label of ['baseline','scoped','scoped','baseline','baseline','scoped']){
    const result=plan(sql,'publication-'+label,metrics,label==='baseline'?settings:scoped);
    assert.equal(result.rows,regions+1);
    timings[label].push(result.ms);
  }
  for(const [label,times] of Object.entries(timings)){
    console.log('Median publication query ms',label,times.sort((a,b)=>a-b)[1]);
  }
  const delegates=section(read('00-hierarchy'),'-- delegates-query-begin','-- delegates-query-end')
    .replace('into result','').replaceAll(/\bstamp\b/g,'statement_timestamp()').replaceAll(/\bskip\b/g,'0');
  const directoryPlan=plan(sql,'delegates',delegates);
  assert.equal(directoryPlan.rows,1);
  assert.ok(directoryPlan.indexes.includes('national_admin_directory_26'));
  const query={op:'analytics',year,regionId:null};
  assert.equal(invoke(query).state,'pending');
  const publish={op:'publishSnapshot',year,requestId:id(400)};
  const publication=plan(sql,'publishSnapshot','select '+call(publish),service);
  assert.equal(publication.rows,1);
  const {asOf}=invoke(publish);
  assert.ok(Number.isFinite(Date.parse(asOf)));
  for(const [index,regionId] of [null,...regional].entries()){
    const expectedSchools=regionId===null?schools:schools/regions;
    const participation=regionId===null?50:30+10*((index-1)%5);
    const expected={schools:expectedSchools,learners:100*expectedSchools,participation};
    assert.deepEqual(reference.find(row=>row.region_id===regionId),{year,region_id:regionId,...expected});
    assert.deepEqual(invoke({...query,regionId}),{year,regionId,asOf,state:'published',...expected});
    const ops=invoke({op:'operations',regionId});
    assert.deepEqual([ops.open,ops.urgent,ops.overdue],Array(3).fill(expectedSchools));
  }
  const delegatesQuery={op:'delegates',offset:0},schoolsQuery={op:'schools',regionId:null,offset:0};
  for(const [c,key] of [[delegatesQuery,'memberships'],[schoolsQuery,'schools']]){
    const ids=new Set();
    for(let offset=0;offset<schools;offset+=25){
      const page=invoke({...c,offset});
      assert.equal(page.hasMore,offset+25<schools);
      assert.equal(page[key].length,25);
      page[key].forEach(row=>ids.add(row.id));
    }
    assert.equal(ids.size,schools);
  }
  console.log('PASS national + regional censuses, support queue and 25-row pages with no duplicates');
  sample(sql,'national',query);
  sample(sql,'regional',{...query,regionId:regional[0]});
  sample(sql,'directory',{op:'directory'});
  sample(sql,'schools',schoolsQuery);
  sample(sql,'delegates',delegatesQuery);
  sample(sql,'operations',{op:'operations',regionId:regional[0]});
}

await withYearPostgres(async({sql})=>{
  installScaleBase(sql);
  for(let start=1;start<=schools;start+=batch){
    const end=start+batch-1;
    seedSchools(sql,start,end,regions);
    if(end%50===0){sql('analyze;');console.log('Seeded',end,'schools');}
  }
  measure(sql);
});
