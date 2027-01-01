import test from 'node:test';
import assert from 'node:assert/strict';
import {validHistoryItem,validHistoryReply,historyItemMarkup,historyDetailMarkup} from '../web/student-history.mjs';
const id=n=>`76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const sample=()=>({kind:'session',id:id(1),title:'Պահպանված ստուգում',mode:'mastery_check',occurredAt:'2026-12-01T09:30:00Z',
 context:{status:'exact',enrollmentId:id(2),schoolId:id(3),academicYearId:id(4),classId:id(5),subjectProgramId:id(6),curriculumReleaseId:id(7),unitId:id(8),unitTitle:'Սկզբնական բաժին',releaseLabel:'Սկզբնական ծրագիր',releaseNumber:2},
 provenance:{status:'exact'},result:{status:'available',correct:12,answered:16,percent:75,outcome:'passed',reporting:null},policy:null,writing:null});
const reply=items=>({version:'student-curriculum-history-v1',readOnly:true,items,hasMore:false,nextOffset:null});
test('history requires the exact read-only contract, identities and original filter',()=>{
 const item=sample(),filter={enrollmentId:id(2),unitId:id(8)};
 assert.equal(validHistoryReply(reply([item]),{filter}),true);
 for(const change of [d=>d.readOnly=false,d=>d.version='future',d=>d.items[0].kind='draft',d=>d.items[0].context.unitId=id(99),d=>d.items[0].context.enrollmentId=id(99),d=>d.items.push(d.items[0])]){
  const data=reply([sample()]);change(data);assert.equal(validHistoryReply(data,{filter}),false);
 }
 assert.equal(validHistoryReply({version:'student-curriculum-history-v1',readOnly:true,item},{detail:item,filter}),true);
 const foreign=sample();foreign.id=id(99);assert.equal(validHistoryReply({version:'student-curriculum-history-v1',readOnly:true,item:foreign},{detail:item}),false);
});
test('pagination cannot skip, repeat or promise another page after fewer than25 records',()=>{
 const items=Array.from({length:25},(_,n)=>({...sample(),id:id(100+n)}));
 assert.equal(validHistoryReply({...reply(items),hasMore:true,nextOffset:25}),true);
 for(const data of [{...reply([]),hasMore:true,nextOffset:25},{...reply(items.slice(0,1)),hasMore:true,nextOffset:25},{...reply(items),hasMore:true,nextOffset:0},{...reply(items),hasMore:true,nextOffset:50}])assert.equal(validHistoryReply(data),false);
 assert.equal(validHistoryReply({...reply(items),hasMore:true,nextOffset:50},{offset:25}),true);
});
test('saved v2 score, groups.total and decision override whole-session scalars without recomputation',()=>{
 const item=sample();item.result.reporting={schemaVersion:'haiedu-assessment-result-v2',passed:false,
  overallScore:{correct:12,answered:16,percent:75},score:{correct:8,answered:10,percent:80},groups:[{label:'Պարտադիր',correct:8,total:10,percent:80},{label:'Լրացուցիչ',correct:4,total:6,percent:67}]};
 const before=JSON.stringify(item),html=historyItemMarkup(item);
 assert.match(html,/8\/10.*80%/);assert.match(html,/4\/6.*67%/);assert.match(html,/Ստուգումը դեռ չի հանձնվել/);
 assert.doesNotMatch(html,/75%|Ստուգումը հանձնված է/);assert.equal(JSON.stringify(item),before);
 item.result.reporting.groups[0].answered=9;assert.match(historyItemMarkup(item),/Պահպանված արդյունքի տվյալները հասանելի չեն/);
});
test('diagnostic overall score and fractional point scores stay saved and do not invent a pass',()=>{
 const item=sample();item.mode='diagnostic';item.result.reporting={schemaVersion:'haiedu-assessment-result-v2',overallScore:{correct:12,answered:16,percent:75},groups:[]};
 assert.match(historyItemMarkup(item),/12\/16.*75%/);assert.doesNotMatch(historyItemMarkup(item),/Ստուգումը հանձնված է/);
 item.result.reporting={schemaVersion:'haiedu-assessment-result-v3',overallScore:{earned:7.25,possible:10,percent:73},groups:[]};
 assert.match(historyItemMarkup(item),/7.25\/10 միավոր.*73%/);
 item.result.reporting.score={earned:'<img>',possible:10,percent:73};
 assert.match(historyItemMarkup(item),/Պահպանված արդյունքի տվյալները հասանելի չեն/);assert.doesNotMatch(historyItemMarkup(item),/<img>|75%/);
});
test('unavailable legacy provenance is explicit and never guesses source labels or prints identifiers',()=>{
 const item=sample();item.context={status:'unavailable',curriculumReleaseId:id(7),unitCode:'PRIVATE-CODE',unitTitle:'guessed current title',releaseLabel:'guessed current label',releaseNumber:10};item.provenance={status:'unavailable'};
 assert.equal(validHistoryItem(item),true);const html=historyItemMarkup(item);
 assert.match(html,/Սկզբնական ծրագրի տվյալները հասանելի չեն/);assert.doesNotMatch(html,/guessed|PRIVATE-CODE|Ծրագրի տարբերակ 10/);
 assert.match(historyDetailMarkup(item),/Սկզբնական կանոնների որոշ տվյալներ հասանելի չեն/);
});
test('unknown legacy completion date stays unavailable without rejecting genuine history or inventing a date',()=>{
 const legacy=sample();legacy.occurredAt=null;legacy.context.status='unavailable';legacy.provenance.status='unavailable';
 assert.equal(validHistoryReply(reply([legacy])),true);assert.match(historyItemMarkup(legacy),/Ամսաթիվը հասանելի չէ/);
 assert.doesNotMatch(historyItemMarkup(legacy),/<time|datetime=/);
 const exact=sample();exact.occurredAt=null;assert.equal(validHistoryReply(reply([exact])),false);
 legacy.occurredAt='invalid';assert.equal(validHistoryReply(reply([legacy])),false);
});
test('writing detail exposes only submitted text and published feedback with original task/submission versions',()=>{
 const item={...sample(),kind:'writing',mode:'writing',context:{...sample().context,bindingBasis:'saved_work_context'},result:{status:'unavailable'},provenance:{status:'unavailable'},writing:{taskVersion:2,submissionVersion:3,wordCount:50},responseText:'Պատասխան <img src=x onerror=alert(1)>',reviews:[{version:1,decision:'assessed',scores:{PRIVATE_CRITERION:99},feedback:'Արձագանք <script>private</script>',createdAt:'2026-12-02T12:00:00Z'}]};
 const html=historyDetailMarkup(item);assert.match(html,/&lt;img/);assert.match(html,/&lt;script/);
 assert.doesNotMatch(html,/<img|<script|PRIVATE_CRITERION|99|դասարանի տվյալները չեն պահպանվել/);assert.match(html,/Դասարանն ու ուսումնական տարին նշված են ըստ պահպանված աշխատանքի։/);
 assert.match(historyItemMarkup(item),/Առաջադրանքի տարբերակ 2.*Ներկայացում 3.*50 բառ/);
 assert.match(historyItemMarkup(item),/Ներկայացված գրավոր աշխատանք/);
 assert.doesNotMatch(historyItemMarkup(item),/Արդյունքի տվյալները հասանելի չեն/);
});
