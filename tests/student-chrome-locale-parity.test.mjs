import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import vm from 'node:vm';
import {uiText} from '../web/interface-locale.mjs';
import {unitName} from '../web/unit-names.mjs';
import * as navigation from '../web/learning-navigation.mjs';
import {resourceHref} from '../web/resource-navigation.mjs';
import {studentIcon} from '../web/student-visuals.mjs';

const files={shell:'web/student-shell.js',courses:'web/student-courses.js'};
const current=Object.fromEntries(Object.entries(files).map(([key,path])=>[key,readFileSync(new URL('../'+path,import.meta.url),'utf8')]));
const manifestPath=process.env.HAIEDU_LOCALE_BASELINE_MANIFEST;
const original={};
if(manifestPath) {
 const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
 for(const [key,path]of Object.entries(files)) {
  const sha=manifest.files[path];assert.match(sha,/^[a-f0-9]{64}$/);
  const source=readFileSync(resolve(dirname(manifestPath),'blobs',sha),'utf8');
  assert.equal(createHash('sha256').update(source).digest('hex'),sha);original[key]=source;
 }
}
const helpers=['navigation-focus.mjs','student-mobile-navigation.mjs'].map(name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8').replace(/^export /gm,'')).join('\n');
const id=n=>`78000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const contexts=[1,2].map(n=>({enrollmentId:id(1),curriculumReleaseId:id(2),unitId:id(10+n),subjectProgramId:id(3),
 subjectNameHy:'Authored subject & <b>A</b>',gradeNumber:7,gradeLabelHy:'7-րդ դասարան',schoolName:'Դպրոց',
 unitTitleHy:`Lesson & <b>${n}</b>`,unitSequence:n,extensionKey:'fictional-extension'}));
const selection=new URLSearchParams({enrollment:contexts[0].enrollmentId,release:contexts[0].curriculumReleaseId,unit:contexts[0].unitId}).toString();
const decode=value=>value.replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');

async function harness(kind,{source=current[kind],page='home',search='',signedOut=false,name='Անի & <b>x</b>',extension='',access={contexts:[]}}={}) {
 const all=[],nodes=new Map(),events=new Map(),leafImports=[],frames=[];
 let document;
 function element(tag='div') {
  const attributes=new Map(),listeners=new Map(),styleValues=new Map();
  const node={tagName:tag,parent:null,children:[],dataset:{},className:'',textContent:'',markup:'',htmlWrites:0,hidden:false,open:false,
   style:{getPropertyValue:key=>styleValues.get(key)??'',setProperty:(key,value)=>styleValues.set(key,value)},
   setAttribute(key,value){attributes.set(key,String(value));if(key==='class')this.className=String(value);},
   getAttribute(key){return attributes.get(key)??(key==='href'?this.href:null);},
   toggleAttribute(key,present){if(present)attributes.set(key,'');else attributes.delete(key);},
   append(...children){for(const child of children){child.parent=this;this.children.push(child);}},
   appendChild(child){this.append(child);return child;},prepend(child){child.parent=this;this.children.unshift(child);},
   insertBefore(child,before){child.parent=this;const index=this.children.indexOf(before);this.children.splice(index<0?this.children.length:index,0,child);},
   insertAdjacentElement(position,child){assert.equal(position,'afterend');const index=this.parent.children.indexOf(this);child.parent=this.parent;this.parent.children.splice(index+1,0,child);},
   before(child){this.parent?.insertBefore(child,this);},
   addEventListener(event,handler){const list=listeners.get(event)??[];list.push(handler);listeners.set(event,list);},
   querySelector(selector){return this.querySelectorAll(selector)[0]??null;},
   querySelectorAll(selector){
    const descendants=[];const visit=root=>{for(const child of root.children){descendants.push(child);visit(child);}};visit(this);
    if(selector===':scope > .row')return this.children.filter(child=>child.className.split(/\s+/).includes('row'));
    return descendants.filter(child=>matches(child,selector));
   },
   focus(){document.activeElement=this;},getClientRects(){return [];},scrollIntoView(){},
  };
  node.classList={contains:key=>node.className.split(/\s+/).includes(key),
   add:key=>{if(!node.classList.contains(key))node.className=(node.className+' '+key).trim();},
   remove:key=>{node.className=node.className.split(/\s+/).filter(value=>value!==key).join(' ');},
   toggle:(key,on)=>{const present=on===undefined?!node.classList.contains(key):on;if(present)node.classList.add(key);else node.classList.remove(key);},
  };
  Object.defineProperty(node,'isConnected',{get:()=>node===document?.body||node===document?.head||Boolean(node.parent?.isConnected)});
  Object.defineProperty(node,'innerHTML',{get:()=>node.markup,set:value=>{
   node.markup=String(value);node.htmlWrites++;node.children=[];
   if(node.classList.contains('amp-side-nav')) {
    const list=element();list.className='amp-nav-list';list.innerHTML=value.match(/<div class="amp-nav-list">([\s\S]*?)<\/div>/)?.[1]??'';node.append(list);
    const button=element('button');button.dataset.studentSignout='';node.append(button);
   }
   if(value.includes('<details')){const details=element('details');details.open=/<details[^>]*\sopen(?:\s|>)/.test(value);node.append(details);}
   for(const match of value.matchAll(/<a\b([^>]*\bhref="([^"]*)"[^>]*)>([\s\S]*?)<\/a>/g)) {
    const anchor=element('a');anchor.href=decode(match[2]);anchor.textContent=decode(match[3].replace(/<[^>]*>/g,''));
    const klass=match[1].match(/\bclass="([^"]*)"/);if(klass)anchor.className=klass[1];
    const aria=match[1].match(/\baria-label="([^"]*)"/);if(aria)anchor.setAttribute('aria-label',decode(aria[1]));
    node.append(anchor);
   }
  }});
  all.push(node);return node;
 }
 function matches(node,selector) {
  if(selector.startsWith('.'))return node.classList.contains(selector.slice(1));
  if(selector==='a'||selector==='details')return node.tagName===selector;
  if(selector==='a[href="./privacy.html"]')return node.tagName==='a'&&node.href==='./privacy.html';
  if(selector==='[data-student-signout]')return Object.hasOwn(node.dataset,'studentSignout');
  if(selector==='[data-student-chapter-navigation]')return Object.hasOwn(node.dataset,'studentChapterNavigation');
  if(selector==='link[rel~="icon"]')return node.tagName==='link'&&node.rel?.split(/\s+/).includes('icon');
  if(selector==='link[data-amp-responsive-qa="true"]')return node.tagName==='link'&&node.dataset.ampResponsiveQa==='true';
  if(selector==='link[data-student-forest]')return node.tagName==='link'&&Object.hasOwn(node.dataset,'studentForest');
  return false;
 }
 document={body:element('body'),head:element('head'),documentElement:element('html'),activeElement:null,
  getElementById:key=>nodes.get(key)??null,createElement:element,
  addEventListener(){},fonts:{ready:Promise.resolve(),addEventListener(){}},
  querySelector(selector){return aliases.get(selector)??all.find(node=>node.isConnected&&matches(node,selector))??null;},
 };
 document.body.dataset={studentPage:page,...(extension?{learningExtension:extension}:{})};
 const main=element('main');main.className='shell';document.body.append(main);
 const topbar=element('header');topbar.className='topbar';main.append(topbar);
 const copy=element(),heading=element('h1'),subtitle=element('p'),actions=element();subtitle.className='subtle';actions.className='row';copy.append(heading,subtitle);topbar.append(copy,actions);
 const skip=element('a');skip.className='skip-link';skip.href='#mainContent';document.body.prepend(skip);
 for(const key of ['authPanel','mainContent','publicEntry']){const node=element('section');node.id=key;nodes.set(key,node);main.append(node);}
 if(!signedOut)nodes.get('authPanel').classList.add('hidden');
 const aliases=new Map([['main.shell',main],['main.shell .topbar',topbar],['main.shell > header',topbar],
  ['.topbar > div:first-child',copy],['.topbar h1',heading],['.topbar p.subtle',subtitle],['.skip-link',skip]]);
 if(kind==='courses') {
  const side=element('nav');side.className='amp-side-nav';const list=element();list.className='amp-nav-list';side.append(list);document.body.prepend(side);
  const mobile=element('nav');mobile.className='amp-mobile-nav';document.body.append(mobile);
 }
 const window={HaiEduStudentProfile:{displayName:name},HaiEduCourseAccess:access,
  addEventListener(event,handler){const list=events.get(event)??[];list.push(handler);events.set(event,list);},dispatchEvent(){},
 };
 const leaf=async path=>{assert.ok(['./student-courses.js','./course-gate.js','./multi-subject-home.js'].includes(path),'explicit dynamic leaf boundary');leafImports.push(path);return {};};
 const executable=source.replace(/^import .*;\n/gm,'').replace(/\bimport\((['"])([^'"]+)\1\)/g,(_all,_quote,path)=>`__leafImport(${JSON.stringify(path)})`);
 const api=vm.runInNewContext(`(()=>{${kind==='shell'?helpers:''}\n${executable};return ${kind==='shell'?'{syncHomeHeader,syncShellState}':'{render}'};})()`,{
  document,window,location:{search},URLSearchParams,uiText,unitName,esc:navigation.escapeHtml,...navigation,resourceHref,studentIcon,
  signOutStudent:async()=>{},__leafImport:leaf,
  requestAnimationFrame:fn=>{frames.push(fn);return frames.length;},
  ResizeObserver:class {observe(){}},MutationObserver:class {observe(){}},CustomEvent:class {constructor(type,init){this.type=type;this.detail=init?.detail;}},
 });
 await Promise.resolve();await Promise.resolve();
 const chapter=()=>document.querySelector('[data-student-chapter-navigation]');
 const snapshot=()=>JSON.parse(JSON.stringify({heading:heading.textContent,headingMarkup:heading.innerHTML,headingChildren:heading.children.length,
  subtitle:subtitle.textContent,subtitleHidden:subtitle.hidden,skip:skip.getAttribute('href'),
  side:document.querySelector('.amp-side-nav')?.innerHTML,sideAria:document.querySelector('.amp-side-nav')?.getAttribute('aria-label'),
  desktop:document.querySelector('.amp-nav-list')?.innerHTML,mobile:document.querySelector('.amp-mobile-nav')?.innerHTML,
  mobileAria:document.querySelector('.amp-mobile-nav')?.getAttribute('aria-label'),account:document.querySelector('.student-account-link')?.innerHTML,
  accountAria:document.querySelector('.student-account-link')?.getAttribute('aria-label'),chapter:chapter()?.innerHTML,
  chapterWrites:chapter()?.htmlWrites,activeHref:document.activeElement?.href,disclosure:chapter()?.querySelector('details')?.open,
  leafImports,bodyClass:document.body.className,
 }));
 return {api,document,window,chapter,snapshot,event(name,detail){for(const handler of events.get(name)??[])handler({detail});}};
}

async function compare(kind,options,check) {
 const after=await harness(kind,options);await check(after);
 if(original[kind]){const before=await harness(kind,{...options,source:original[kind]});await check(before);assert.deepEqual(after.snapshot(),before.snapshot(),'exact retained/current full modules have the same final render state');}
}

test('student shell default locale preserves public title, subtitle and navigation copy',async()=>{
 await compare('shell',{signedOut:true},async h=>{
  const s=h.snapshot();assert.equal(s.heading,'Ուսուցման հարթակ');
  assert.equal(s.subtitle,'Ստեղծեք աշակերտի հաշիվ կամ մուտք գործեք ձեր առկա հաշվով։');assert.equal(s.subtitleHidden,false);assert.equal(s.skip,'#publicEntry');
  assert.equal(s.sideAria,'Հիմնական ուսումնական նավարկում');assert.equal(s.mobileAria,'Բջջային ուսումնական նավարկում');
  assert.match(s.side,/Հայկական հանրակրթական ծրագիր/);assert.match(s.side,/Միանալ դասարանին՝ կոդով/);assert.match(s.side,/Դուրս գալ/);
  assert.equal(s.accountAria,'Իմ հաշիվը');assert.match(s.account,/Իմ հաշիվը/);
  assert.deepEqual(s.leafImports,['./student-courses.js','./course-gate.js']);
 });
});

test('student shell authored display name stays plaintext and the signed-in tagline stays hidden',async()=>{
 await compare('shell',{},async h=>{
  const s=h.snapshot();assert.equal(s.heading,'Բարև, Անի & <b>x</b>');assert.equal(s.headingMarkup,'');assert.equal(s.headingChildren,0);
  assert.equal(s.subtitle,'');assert.equal(s.subtitleHidden,true);assert.equal(s.skip,'#mainContent');
  assert.ok(!s.account.includes('&amp;amp;'));assert.ok(!s.side.includes('&amp;amp;'));
 });
});

test('student shell preserves courses/work titles instead of replacing them with the greeting',async()=>{
 for(const [view,title]of [['courses','Դասընթացներ'],['work','Իմ աշխատանքները']])await compare('shell',{search:'?view='+view},async h=>{
  assert.equal(h.snapshot().heading,title);assert.equal(h.snapshot().subtitleHidden,true);
 });
});

test('student courses keeps full/short materials labels, aria copy and exact selected-context destinations',async()=>{
 await compare('courses',{page:'home',search:'?'+selection,access:{contexts}},async h=>{
  const s=h.snapshot();assert.match(s.desktop,/<span>Նյութերի գրադարան<\/span>/);assert.match(s.mobile,/<span>Գրադարան<\/span>/);
  assert.match(s.desktop,/aria-label="Նյութերի գրադարան"/);assert.match(s.mobile,/aria-label="Նյութերի գրադարան"/);
  const desktop=h.document.querySelector('.amp-nav-list').querySelectorAll('a'),mobile=h.document.querySelector('.amp-mobile-nav').querySelectorAll('a');
  assert.equal(desktop.length,4);assert.equal(mobile.length,4);
  for(const links of [desktop,mobile])for(const [index,key]of ['home','courses','work','materials'].entries()) {
   const expected=key==='materials'?resourceHref(contexts[0]):navigation.studentHomeHref(key,contexts[0]);
   assert.equal(links[index].href,expected);
  }
  assert.deepEqual(s.leafImports,['./multi-subject-home.js']);assert.ok(!s.desktop.includes('&amp;amp;'));
 });
});

test('student courses selected chapters preserve count, authored titles, escaping and authorized URLs',async()=>{
 await compare('courses',{page:'course',extension:'fictional-extension',search:'?'+selection,access:{contexts}},async h=>{
  const s=h.snapshot();assert.match(s.chapter,/Այս էջում՝/);assert.match(s.chapter,/Դասընթացի բաժինները · 2/);assert.match(s.chapter,/aria-label="Դասընթացի գլուխներ"/);
  assert.match(s.chapter,/Lesson &amp; &lt;b&gt;1&lt;\/b&gt;/);assert.ok(!s.chapter.includes('Lesson &amp;amp;'));assert.ok(!s.chapter.includes('<b>'));
  const links=h.chapter().querySelectorAll('a');assert.equal(links.length,2);
  assert.deepEqual(links.map(link=>link.href),contexts.map(context=>navigation.contextHref(context,'course')));
  assert.deepEqual(links.map(link=>link.textContent),contexts.map(context=>context.unitTitleHy));
 });
});

test('same-account course refresh preserves chapter node, markup, focus and disclosure state',async()=>{
 await compare('courses',{page:'course',extension:'fictional-extension',search:'?'+selection,access:{contexts}},async h=>{
  const root=h.chapter(),anchor=root.querySelector('a'),details=root.querySelector('details'),writes=root.htmlWrites;
  details.open=true;anchor.focus();h.event('haiedu-course-access',{contexts:structuredClone(contexts)});
  assert.equal(h.chapter(),root);assert.equal(root.htmlWrites,writes);assert.equal(root.querySelector('details'),details);assert.equal(details.open,true);assert.equal(h.document.activeElement,anchor);
 });
});

for(const [status,text]of [
 ['unavailable','Չհաջողվեց ստուգել բաժինների հասանելիությունը։'],
 ['signed_out','Բաժինները տեսնելու համար մուտք գործեք ձեր հաշիվ։'],
 ['checking','Ստուգում ենք բաժինների հասանելիությունը։'],
])test('student courses retains '+status+' access feedback without inventing chapter links',async()=>{
 await compare('courses',{page:'course',extension:'fictional-extension',access:{contexts:[],accessStatus:status}},async h=>{
  assert.equal(h.snapshot().chapter,`<p role="status">${text}</p>`);assert.equal(h.chapter().querySelectorAll('a').length,0);
  const links=h.document.querySelector('.amp-nav-list').querySelectorAll('a');assert.equal(links.length,4);
  assert.equal(links[3].href,'./materials.html');assert.equal(links[0].href,'./index.html');
 });
});
