// Eight fictional schools across two regions. Current date matches the
// synthetic academic year. The optional published snapshot is still local.
import {randomUUID} from 'node:crypto';
import {nationalSchool,seedDirectory,id} from './national-db.mjs';
import {seedMetrics} from './national-analytics.mjs';
import {yearEdge} from './year-edge.mjs';
import {betaRoute} from './beta-school.mjs';

export async function nationalDemo({publish=false}={}){
  const fixture=await nationalSchool();
  const {call,db}=fixture;
  try{
    const actors=new Map();
    const actor=n=>{
      if(!actors.has(n))actors.set(n,yearEdge(db,n,{betaMode:'rehearsal-v1',nationalMode:'rehearsal-v1'}));
      return actors.get(n);
    };
    const {regionA,regionB}=await seedDirectory(call);
    await seedMetrics(db,call,regionA);
    await seedMetrics(db,call,regionB,4);
    const year=(await db.query('select extract(year from current_date-100)::int as start')).rows[0].start;
    for(const [membership,regionId] of [[21,regionA],[22,null]]){
      await call(10,{op:'delegate',membershipId:id(membership),regionId,days:30,requestId:randomUUID()});
    }
    if(publish)await call(10,{op:'publishSnapshot',year,requestId:randomUUID()});
    const incident=await actor(11).post(betaRoute,{action:'supportOpen',schoolId:id(1),category:'outage',requestId:randomUUID()});
    if(incident.status!==200)throw Error('Support fixture failed');
    return {...fixture,actor,national:true,regionA,regionB,year};
  }catch(error){await fixture.close();throw error;}
}
