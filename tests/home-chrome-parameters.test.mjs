import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {uiText} from '../web/interface-locale.mjs';
import {unitName} from '../web/unit-names.mjs';
import * as navigation from '../web/learning-navigation.mjs';
import {escapeHtml as esc} from '../web/text-safety.mjs';
const source=readFileSync(process.env.HOME_CHROME_SOURCE??'web/multi-subject-home.js','utf8');
const baselineFile=process.env.LOCALE_BASELINE_MANIFEST;
const baseline=baselineFile?JSON.parse(readFileSync(baselineFile,'utf8')):null;
const original=baseline?readFileSync(path.join(path.dirname(baselineFile),'blobs',baseline.files['web/multi-subject-home.js']),'utf8'):null;
const id=n=>`76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
function render(moduleSource,view,releaseNumber,missing=false){
 const unit={enrollmentId:id(1),curriculumReleaseId:id(2),unitId:id(3),subjectProgramId:id(4),unitTitleHy:'Authored & <b>Lesson</b>',...(missing?{}:{releaseNumber})},second={...unit,unitId:id(5)};
 const course={...unit,key:navigation.courseKey(unit),units:[unit,second],subjectCode:'fictional',subjectNameHy:'Authored & <b>Course</b>',className:'Class & <b>A</b>',schoolName:'School',academicYearLabel:'Year'};
 // Run the COMPLETE source. Its inert initial DOM/access facade starts no read;
 // prepared accepted context data then exercises all actual card branches.
 const api=vm.runInNewContext(`(()=>{${moduleSource.replace(/^import .*;\n/gm,'')}
 return {prepare(value){courses=[value];requestedCourse=value.key;selected=null;},render(){return {cards:courseCards()};}};})()`,{
  ...navigation,uiText,unitName,esc,subjectArtwork:()=>'<svg></svg>',URLSearchParams,
  location:{search:view==='home'?'':'?view='+view},document:{getElementById:()=>null},
  window:{addEventListener(){},__haieduSupabaseClient:{auth:{onAuthStateChange(){}}}},
 });api.prepare(course);return api.render();
}
test('whole Home module preserves old nullish/number/string metadata across all render branches',()=>{
 for(const {value,missing,expected}of [{missing:true,expected:''},{value:null,expected:''},{value:3,expected:'3'},{value:'release & <b>x</b>',expected:'release &amp; &lt;b&gt;x&lt;/b&gt;'}]){
  for(const view of ['home','courses','work']){
   const result=render(source,view,value,missing);
   // Home's cards were changed deliberately in December 2026; the other views keep parity.
   if(original&&view!=='home')assert.deepEqual(JSON.parse(JSON.stringify(result)),JSON.parse(JSON.stringify(render(original,view,value,missing))),view+' full original renderer parity');
   assert.ok(result.cards.includes('Թողարկում '+expected),view+' cards');
   assert.ok(result.cards.includes('Authored &amp; &lt;b&gt;Course&lt;/b&gt;'));assert.equal(result.cards.includes('Authored &amp;amp;'),false,'authored values escape once');
  }
 }
});
