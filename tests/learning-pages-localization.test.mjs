import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';
import {uiText,copyParameters} from '../web/interface-locale.mjs';
import {escapeHtml} from '../web/text-safety.mjs';
import {learningPagesTextHy} from '../web/learning-pages-copy.hy.mjs';
import {appendAssignmentReturn,readFocusPlanId} from '../web/assignment-diagnostic.mjs';

// Each normalized digest is bound to the real archived pre-extraction module.
// Expanding fixed copy is a source-equivalent control, not a browser/provider run.
const EXPECTED = {
  "app.js": {
    "beforeSha256": "5c1c7b16082a76c85a3c17f8a7d81f5d684c5e6311624218d4efa2e362b9d970",
    "normalizedSha256": "e40cbfeaf2f39ab31b00de5fcdd58fb1183c0e603919e93faa0e78571de08e0f"
  },
  "practice.js": {
    "beforeSha256": "e4d6c7839f1037abda897a1842a7ff97f251060a2e41290152893d5d6f223094",
    "normalizedSha256": "39afc33174eb452fb65c540a21373e39ff695c22cec96b1197448d8c3037c899"
  },
  "diagnostic.js": {
    "beforeSha256": "9fd846218dd79e392375b16508d604c1a6c60f1f46a1a3892ce0f6435d8b30eb",
    "normalizedSha256": "d4b5c0b78262b615f201001c8cf1173021f6b9bd63ed8428502023ff075c2d1e"
  },
  "mastery.js": {
    "beforeSha256": "458fee0f3417601162eafc919664dcae26e31b0e85195dd5f60ee40bcf2703d4",
    "normalizedSha256": "a281152c1176fd0598f7f452ffcfeca2463550b528c8f67c67d4fa0185a30c4d"
  },
  "progress.js": {
    "beforeSha256": "1164a65185afbeea25aeb57895e15fd3cb2b8089d70651c729d58cfb3b1ce3e7",
    "normalizedSha256": "1740aa3655fff15d9d8fd6b65e9a523a298fe044f9496c4b9059ab112e6ed692"
  },
  "physics-7.js": {
    "beforeSha256": "a019f090ba491f21dacb18bcd614d0b6cde3d9d5880da4a269c7cf078c8922d7",
    "normalizedSha256": "f25836dbed0c21e0a2ed8779db92d9ad66d0c64ff3ca3aa43412e74e329ce807"
  },
  "assessment.js": {
    "beforeSha256": "db77b436ddf76331a0508488a391d6f5cb3b94f4db7f725ebae41227fe2e26bb",
    "normalizedSha256": "6edc44a9f913b4731b7f248ff4779c8c76c095302efab4da9842dd110bc95a9e"
  }
};
const files=['app.js','practice.js','diagnostic.js','mastery.js','progress.js','physics-7.js','assessment.js'];
const sha=value=>createHash('sha256').update(value).digest('hex');
const read=name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8');

function normalize(source,filename) {
  const sf=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),f=ts.factory;
  assert.equal(sf.parseDiagnostics.length,0,filename);
  const transformer=context=>{
    function template(head,spans) {
      let literal=head,parts=[];
      for(const span of spans){if(ts.isStringLiteral(span.expression)){literal+=span.expression.text+span.literal;}else{parts.push({literal,expression:span.expression});literal=span.literal;}}
      if(!parts.length)return f.createStringLiteral(literal);
      return f.createTemplateExpression(f.createTemplateHead(parts[0].literal),parts.map((part,index)=>f.createTemplateSpan(part.expression,index===parts.length-1?f.createTemplateTail(literal):f.createTemplateMiddle(parts[index+1].literal))));
    }
    function visit(node) {
      if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='uiText') {
        assert.equal(node.arguments.length,3);assert.equal(node.arguments[2].getText(sf),'learningPagesTextHy');
        const key=node.arguments[0].text,pattern=learningPagesTextHy[key];assert.equal(typeof pattern,'string',key);
        const required=copyParameters(pattern),parameters=new Map();
        const argument=node.arguments[1];
        if(ts.isObjectLiteralExpression(argument))for(const property of argument.properties){assert.ok(ts.isPropertyAssignment(property));const value=property.initializer;
          assert.ok(ts.isTemplateExpression(value)&&value.head.text===''&&value.templateSpans.length===1&&value.templateSpans[0].literal.text==='','template coercion must remain exact');
          parameters.set(property.name.text,visit(value.templateSpans[0].expression));}
        else assert.ok(ts.isIdentifier(argument)&&argument.text==='undefined');
        assert.deepEqual([...parameters.keys()].sort(),required);
        const tokens=Object.fromEntries(required.map((name,index)=>[name,'COPYTOKEN_'+index+'_END'])),resolved=uiText(key,tokens,learningPagesTextHy),spans=[];
        let cursor=0,head='';for(const match of resolved.matchAll(/COPYTOKEN_(\d+)_END/g)){const literal=resolved.slice(cursor,match.index);if(!spans.length)head=literal;else spans.at(-1).literal=literal;spans.push({expression:parameters.get(required[Number(match[1])]),literal:''});cursor=match.index+match[0].length;}
        if(!spans.length)return f.createStringLiteral(resolved);spans.at(-1).literal=resolved.slice(cursor);return template(head,spans);
      }
      if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='escapeHtml'&&node.arguments.length===1){const value=visit(node.arguments[0]);if(ts.isStringLiteral(value))return f.createStringLiteral(escapeHtml(value.text));return f.updateCallExpression(node,node.expression,node.typeArguments,[value]);}
      if(ts.isTemplateExpression(node))return template(node.head.text,node.templateSpans.map(span=>({expression:visit(span.expression),literal:span.literal.text})));
      if(ts.isStringLiteralLike(node))return f.createStringLiteral(node.text);
      return ts.visitEachChild(node,visit,context);
    }
    return root=>f.updateSourceFile(root,root.statements.filter(statement=>!(ts.isImportDeclaration(statement)&&['./interface-locale.mjs','./learning-pages-copy.hy.mjs'].includes(statement.moduleSpecifier.text))).map(statement=>ts.visitNode(statement,visit)));
  };
  const transformed=ts.transform(sf,[transformer]);try{return ts.createPrinter({removeComments:true,newLine:ts.NewLineKind.LineFeed}).printFile(transformed.transformed[0]);}finally{transformed.dispose();}
}

// W4 added exactly one import and one result action after copy extraction.
// Pin the whole updated program too, then compare the remaining program with
// the original archive. No historical digest is replaced.
function archivedControl(source,filename){
  if(filename!=='diagnostic.js')return normalize(source,filename);
  assert.equal(sha(normalize(source,filename)),'07af60904b657507a444c4f11f624e534c1087cb128b43a605d9e8386e120c54','diagnostic with assignment return');
  const original=source
    .replace("import {readFocusPlanId,appendAssignmentReturn} from './assignment-diagnostic.mjs';",'')
    .replace(`appendAssignmentReturn($("resultPanel").querySelector('.assessment-result-actions'),readFocusPlanId(location.search));`,'');
  return normalize(original,filename);
}

function controlledModule(source,filename,{review=false}={}) {
  const nodes=new Map();let created=0;
  function node(id){if(nodes.has(id))return nodes.get(id);const classes=new Set(),attributes={},children=[];let text='',html='';
    const n={id,value:'',checked:false,disabled:false,hidden:false,href:'',className:'',title:'',style:{},dataset:{},children,
      classList:{add(...values){values.forEach(v=>classes.add(v));},remove(...values){values.forEach(v=>classes.delete(v));},contains:v=>classes.has(v),toggle(v,on){if(on??!classes.has(v))classes.add(v);else classes.delete(v);}},
      setAttribute(k,v){attributes[k]=String(v);},removeAttribute(k){delete attributes[k];},getAttribute:k=>attributes[k]??null,addEventListener(){},dispatchEvent(){return true;},focus(){},scrollIntoView(){},
      appendChild(child){children.push(child.id);return child;},append(...values){values.forEach(v=>children.push(v.id??String(v)));},replaceChildren(...values){children.splice(0);this.append(...values);},
      querySelector(selector){return node(id+':'+selector);},querySelectorAll(){return[];},closest(){return null;},
      _snapshot(){return{text,html,value:n.value,checked:n.checked,disabled:n.disabled,hidden:n.hidden,href:n.href,className:n.className,title:n.title,style:n.style,dataset:n.dataset,classes:[...classes].sort(),attributes,children};}};
    Object.defineProperties(n,{textContent:{get:()=>text,set:v=>{text=String(v??'');}},innerHTML:{get:()=>html,set:v=>{html=String(v??'');children.splice(0);}},parentElement:{get:()=>node(id+':parent')}});nodes.set(id,n);return n;}
  const client={auth:{onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}};}},functions:{invoke:async()=>({data:{}})}};
  const window={location:{search:review?'?mode=chapter_review':'?skill=skill1',replace(){},assign(){}},addEventListener(){},dispatchEvent(){},__haieduSupabaseClient:client};
  // This element is already in diagnostic.html. Pre-create it on both sides
  // so reading the existing container doesn't appear to add a DOM node.
  if(filename==='diagnostic.js')node('resultPanel').querySelector('.assessment-result-actions');
  const context=vm.createContext({window,location:window.location,readFocusPlanId,appendAssignmentReturn,document:{getElementById:node,createElement:tag=>node('created:'+tag+':'+created++),createElementNS:(_ns,tag)=>node('created:'+tag+':'+created++),querySelector:()=>null,querySelectorAll:()=>[],body:{dataset:{}}},
    uiText,learningPagesTextHy,escapeHtml,createClient:()=>client,SUPABASE_URL:'https://fixture.invalid',SUPABASE_PUBLISHABLE_KEY:'fixture',URLSearchParams,URL,Intl,Date,Math,Number,String,Object,Array,Set,Map,JSON,Promise,
    learnerAccess:()=>({snapshot:()=>({}),refresh:async()=>({}),subscribe:()=>()=>{}}),publishLearnerAccess(){},roleRoutingReady:Promise.resolve(),routeSession:async()=>({}),
    rateLimitMessage:()=>null,recordRecommendationTelemetry:async()=>{},setRemediationQuestion(){},captureFocusHandoff:()=>()=>{},numericAnswerInput:label=>'<input aria-label="'+escapeHtml(label)+'">',
    practiceSelectionComplete:()=>true,practiceSelectionMessage:()=>'',assessmentScopeText:'SCOPED_POLICY_CODE',sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},localStorage:{getItem:()=>null},performance:{now:()=>0},setTimeout:()=>1,clearTimeout(){},
    CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},Event:class{},invokeLearnerFunction:async()=>({data:{}}),invokeRateAware:async()=>({data:{}}),isTerminalAuthError:()=>false,showSessionReadFailure(){},signOutAccount:async()=>({}),signOutStudent:async()=>({})});
  // Controlled presentation tests retain module declarations while suppressing
  // boot/event/network statements (including App's top-level await block).
  function topAwait(node){if(ts.isFunctionLike(node))return false;if(ts.isAwaitExpression(node))return true;let found=false;ts.forEachChild(node,child=>{if(topAwait(child))found=true;});return found;}
  const sf=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true),statements=sf.statements.filter(s=>ts.isFunctionDeclaration(s)||ts.isVariableStatement(s)&&!topAwait(s));
  vm.runInContext(statements.map(s=>s.getText(sf)).join('\n'),context);
  return{run(code,values={}){Object.assign(context,values);return vm.runInContext(code,context);},snapshot:()=>Object.fromEntries([...nodes].map(([id,n])=>[id,n._snapshot()]))};
}

const skill={id:'skill1',code:'PHY7-U01-S01',nameHy:'<img src=x onerror=alert(1)> & «անուն»',layer:'knowledge',complete:false,mastery:{score:.2,status:'developing',evidenceCount:4},diagnostic:{band:'developing',correct:1,total:2}};
const dashboard={latestDiagnostic:{correct:0,answered:2,percent:0,completedAt:'2026-12-12T00:00:00Z'},progress:{completedSkills:0,totalSkills:2,percent:0},skills:[skill],recommendation:{action:'practice_skill',skill}};

test('all seven normalized modules match their real archived pre-extraction program fingerprints',()=>{
  for(const filename of files)assert.equal(sha(archivedControl(read(filename),filename)),EXPECTED[filename].normalizedSha256,filename);
});

test('finite catalogue is plain copy and every key is used through its explicit scoped import',()=>{
  const used=new Set();for(const filename of files){const sf=ts.createSourceFile(filename,read(filename),ts.ScriptTarget.Latest,true);function visit(n){if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&n.expression.text==='uiText'){assert.ok(ts.isStringLiteral(n.arguments[0]));assert.equal(n.arguments[2].getText(sf),'learningPagesTextHy');used.add(n.arguments[0].text);}ts.forEachChild(n,visit);}visit(sf);}
  assert.equal(Object.keys(learningPagesTextHy).length,317);assert.deepEqual([...used].sort(),Object.keys(learningPagesTextHy).sort());
  for(const value of Object.values(learningPagesTextHy)){assert.equal(typeof value,'string');assert.doesNotMatch(value,/<\/?[a-z][^>]*>/i);copyParameters(value);}
});

for(const filename of files)test(filename+' renders identically to its fingerprint-verified archived program control',()=>{
  const source=read(filename),control=archivedControl(source,filename);assert.equal(sha(control),EXPECTED[filename].normalizedSha256);
  for(const review of filename==='practice.js'?[false,true]:[false]){
    const before=controlledModule(control,filename,{review}),after=controlledModule(source,filename,{review});
    const commands=[];
    if(filename==='app.js')commands.push(['renderDashboard(fixture); updateMastery(fixture.skills[0].mastery,{});renderSessionCompletion({session:{mode:"diagnostic",status:"completed",answered_count:2,correct_count:0}});renderUnitComplete({messageHy:""});',{fixture:dashboard}],['renderDashboard(fixture);',{fixture:{...dashboard,latestDiagnostic:null}}]);
    if(filename==='assessment.js')for(const mastery of [null,{eligible:false},{eligible:true},{unitComplete:true,latestCheck:{correct:0,answered:2,percent:0,result:'passed'}},{activeSession:{mode:'mastery_check',answered_count:null,planned_item_count:undefined}}])commands.push(['renderActive(fixture,check);renderDiagnostic(fixture,check);renderMastery(check);',{fixture:dashboard,check:mastery}]);
    if(filename==='progress.js'||filename==='physics-7.js')for(const mastery of [null,{eligible:false},{eligible:true},{unitComplete:true,latestCheck:{correct:0,answered:2,percent:0,result:'passed'},passedOnAttempt:2},{activeSession:{mode:'mastery_check',answered_count:null,planned_item_count:undefined}}])commands.push(['dashboard=fixture;masteryStatus=check;renderSummary();'+(filename==='progress.js'?'renderRecommendedAction();renderSkills();':'renderActiveSession();renderTopics();'),{fixture:dashboard,check:mastery}]);
    if(filename==='diagnostic.js')commands.push(['renderResults(fixture,true);renderResults(fixture,false);renderAnswer({type:"true_false"});renderAnswer({type:"quantity"});',{fixture:dashboard}]);
    if(filename==='mastery.js')for(const passed of [true,false])commands.push(['renderFinalResult(result);renderStoredResult(check,result.passed,{});renderAnswer({type:"true_false"});renderAnswer({type:"quantity"});',{result:{passed,score:{correct:0,answered:2,percent:0},skillResults:[],failedSkills:[{code:'<code>&'}]},check:{correct:0,answered:2,percent:null,skillResults:[]}}]);
    if(filename==='practice.js')for(const reason of ['completed','mastered','recent_recovery'])commands.push(['currentSession={id:"saved",mode:"practice",reviewRequired:true};renderReviewContext();renderCompletion(result);updateMastery(fixture.skills[0].mastery,{});renderAnswerInput({type:"true_false"});renderAnswerInput({type:"quantity"});renderUnitComplete({messageHy:""});',{fixture:dashboard,result:{session:{id:'saved',answered_count:2,correct_count:0,metadata:{completionReason:reason}},summary:{reason,answered:2,correct:0,percent:0},reviewCoverage:{current_cycle_coverage_percent:0,current_cycle_unique_items_seen:null,current_cycle_eligible_pool_size:undefined}}}]);
    for(const [command,values]of commands){before.run(command,values);after.run(command,values);assert.deepEqual(after.snapshot(),before.snapshot(),filename+':'+command.slice(0,55));}
  }
});

test('copy drift and parameter-expression drift invalidate the archived whole-module fingerprint',()=>{
  const filename='assessment.js',source=read(filename),key=Object.keys(learningPagesTextHy).find(k=>source.includes(k)),original=learningPagesTextHy[key];
  assert.throws(()=>normalize(source.replace(key,'nonexistent.copy'),filename),/nonexistent.copy/);
  const wrongCopy=Object.keys(learningPagesTextHy).find(k=>!copyParameters(learningPagesTextHy[k]).length&&learningPagesTextHy[k]!==original);
  assert.notEqual(sha(normalize(source.replace(key,wrongCopy),filename)),EXPECTED[filename].normalizedSha256);
  const changed=source.replace('answered:`${answered}`','answered:`${answered + 1}`');assert.notEqual(changed,source);
  assert.notEqual(sha(normalize(changed,filename)),EXPECTED[filename].normalizedSha256);
  assert.ok(original);
});
