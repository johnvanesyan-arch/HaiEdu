#!/usr/bin/env python3
"""Offline HaiEdu unit evidence validator. Never executes evidence or project tools."""
from __future__ import annotations
from pathlib import Path
import argparse,datetime,hashlib,json,re,sys

HERE=Path(__file__).resolve().parent
CATALOG_CANONICAL_SHA256='bc735aa8673218102e656aa169b9c574f971da3daebd0dcb455f1480024fa782'
KINDS=('questions','guides','outcomes','components','templates','texts','controls')
ROLES=('textbook','programme','national_framework','subject_standard','source_currentness','source_map','configuration','runtime','bank_snapshot','local_run','source_release','production','documentation','authority','review','content')
ROLE_GROUPS={'sources':{'textbook','programme','national_framework','subject_standard','source_currentness'},'configuration':{'configuration'},'runtime':{'runtime'},'bank':{'bank_snapshot'},'local':{'local_run'},'source_release':{'source_release'},'production':{'production'},'docs':{'documentation'},'authority':{'authority'}}
ASSET_GROUPS={'outcomes':('outcomes','components'),'questions':('questions',),'materials':('guides','templates','texts'),'controls':('controls',)}
SHA=re.compile(r'^[a-f0-9]{64}$')

class Invalid(ValueError):pass
def need(value,message):
 if not value:raise Invalid(message)
def canonical(value):return json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
def digest(value):return hashlib.sha256(value).hexdigest()
def json_load(text):
 def pairs(rows):
  out={}
  for k,v in rows:
   need(k not in out,'Duplicate JSON key: '+k);out[k]=v
  return out
 return json.loads(text,object_pairs_hook=pairs,parse_constant=lambda x:(_ for _ in ()).throw(Invalid('Non-finite JSON value')))
def pointer(data,path):
 need(isinstance(path,str) and (path=='' or path.startswith('/')),'JSON pointer must be empty or begin with /')
 out=data
 for token in path.split('/')[1:] if path else []:
  need(not re.search(r'~(?![01])',token),'Malformed JSON pointer escape')
  token=token.replace('~1','/').replace('~0','~')
  if isinstance(out,dict):need(token in out,'JSON pointer key missing: '+token);out=out[token]
  elif isinstance(out,list):
   need(re.fullmatch(r'0|[1-9][0-9]*',token) is not None,'Invalid array index');i=int(token)
   need(i<len(out),'JSON pointer index out of range');out=out[i]
  else:raise Invalid('JSON pointer traverses scalar')
 return out
def same(a,b):return canonical(a)==canonical(b)
def label(kind,a):return kind+':'+a['id']+'@'+str(a['version'])
def nonempty(v):return isinstance(v,str) and bool(v.strip()) and v.strip().lower() not in {'todo','tbd','pending','unknown','n/a'}

class Validator:
 def __init__(self,manifest,root,catalog):
  need(isinstance(manifest,dict),'Manifest must be an object')
  need(digest(canonical(catalog))==CATALOG_CANONICAL_SHA256,'Gate catalogue changed; do not remove/relax gates to clear a failure')
  self.m=manifest;self.root=Path(root).resolve();self.catalog=catalog;self.errors=[];self.artifacts={};self.assets={k:{} for k in KINDS};self.groups={};self.group_nonempty={};self.scope={}
 def error(self,s):self.errors.append(s)
 def safe_file(self,name):
  need(isinstance(name,str) and name and not Path(name).is_absolute(),'Artifact path must be relative to --root')
  rel=Path(name);need('..' not in rel.parts,'Artifact path traversal rejected')
  p=self.root/rel
  for a in [p,*p.parents]:
   if a==self.root.parent:break
   need(not a.is_symlink(),'Symlink artifact/path rejected')
  need(p.resolve().is_relative_to(self.root) and p.is_file(),'Artifact missing or outside --root: '+name)
  need(p.stat().st_size<=64*1024*1024,'Artifact exceeds64MiB bound')
  return p
 def prepare(self):
  m=self.m;need(m.get('schemaVersion')=='haiedu-unit-preparation-manifest-v1','Unsupported manifest schema')
  unit=m.get('unit',{});need(isinstance(unit,dict),'unit must be an object')
  need(isinstance(m.get('contract',{}),dict),'contract must be an object')
  need(isinstance(m.get('gates',{}),dict),'gates must be an object')
  for key in ('id','subject','grade','title'):need(unit.get(key) is not None and not isinstance(unit.get(key),bool) and nonempty(str(unit.get(key,''))),'Unit field missing: '+key)
  need(unit.get('profile') in ('learning_only','assessed'),'Unit profile must be learning_only or assessed')
  self.scope={'unit':unit,'contract':m.get('contract',{})}
  artifacts=m.get('artifacts',{});need(isinstance(artifacts,dict),'artifacts must be an object')
  for id,row in artifacts.items():
   try:
    need(nonempty(id) and isinstance(row,dict),'Bad artifact declaration')
    need(row.get('role') in ROLES,'Unknown artifact role')
    need(isinstance(row.get('sha256'),str) and SHA.fullmatch(row['sha256']),'Missing valid file SHA256')
    p=self.safe_file(row.get('path'));raw=p.read_bytes();need(digest(raw)==row['sha256'],'Artifact bytes changed')
    self.artifacts[id]={'row':row,'path':p,'raw':raw}
   except (Invalid,OSError) as e:self.error('artifact '+id+': '+str(e))
  inv=m.get('inventory',{});need(isinstance(inv,dict),'inventory must be an object')
  for kind in KINDS:
   rows=inv.get(kind,[])
   if not isinstance(rows,list):self.error('inventory '+kind+' must be an array');continue
   for row in rows:
    try:
     need(isinstance(row,dict) and nonempty(row.get('id')),'Missing asset ID')
     version=row.get('version')
     need((type(version) is int and version>0) or (isinstance(version,str) and nonempty(version)),'Missing positive/nonempty asset version')
     key=label(kind,row);need(key not in self.assets[kind],'Duplicate asset/version')
     need(SHA.fullmatch(row.get('sha256','')) is not None,'Missing canonical asset SHA256')
     ref=row.get('content',{});actual=self.selection(ref)
     need(digest(canonical(actual))==row['sha256'],'Asset content changed')
     if row.get('identityPointer') is not None:need(str(pointer(actual,row['identityPointer']))==row['id'],'Asset ID differs from actual content')
     if 'evidenceFingerprint' in row:
      need(SHA.fullmatch(row['evidenceFingerprint']) is not None,'Invalid saved-result fingerprint')
      need(nonempty(row.get('evidenceFingerprintPointer')) and pointer(actual,row['evidenceFingerprintPointer'])==row['evidenceFingerprint'],'Saved-result fingerprint must come from its complete current source row')
      derivation=self.selection(row.get('evidenceFingerprintDerivation',{}))
      need(isinstance(derivation,dict) and derivation.get('schemaVersion')=='haiedu-source-fingerprint-derivation-v1' and derivation.get('sourceAssetSha256')==row['sha256'] and derivation.get('savedFingerprint')==row['evidenceFingerprint'] and nonempty(derivation.get('method')),'Saved-result fingerprint requires current content-bound derivation; an old QA receipt cannot supply it')
     if kind=='questions':
      need(row.get('grading') in ('option','finite','human','ungraded'),'Every question must declare its actual grading capability')
      need(pointer(actual,row.get('gradingPointer','/grading'))==row['grading'],'Declared grading capability differs from frozen question row')
      if 'requiresControls' in row:need(row['requiresControls'] is (row['grading']=='finite'),'Contradictory finite-control declaration')
      if row['grading']=='option':
       options=pointer(actual,row.get('optionsPointer','/options'))
       need(isinstance(options,list) and len(options)>=2,'Option-graded item must expose actual options')
       ids=[canonical(pointer(x,row.get('optionIdentityPointer',''))) for x in options]
       need(len(ids)==len(set(ids)),'Duplicate option identities')
       row=dict(row,_optionIds=ids)
     if kind=='controls':
      need(nonempty(row.get('questionId')) and row.get('category') in ('positive','negative','alternate','blank','normalization','boundary'),'Control question/category missing')
      need(type(row.get('expectedCorrect')) is bool and type(row.get('expectedScore')) in (int,float),'Control expected grading result missing')
      for field in ('questionId','questionVersion','questionSha256','category','expectedCorrect','expectedScore','expectedSchemaVersion'):
       need(field in row and same(pointer(actual,row.get(field+'Pointer','/'+field)),row[field]),'Control metadata differs from frozen row: '+field)
      if row['category']=='positive':need(row['expectedCorrect'] is True,'Positive control must expect a correct response')
      if row['category']=='negative':need(row['expectedCorrect'] is False,'Negative control must expect an incorrect response')
      for field in ('inputContent','executedContent'):
       need(isinstance(row.get(field),dict),'Control must retain original input AND actual versioned executed response')
       value=self.selection(row[field]);hashfield='inputSha256' if field=='inputContent' else 'executedSha256'
       need(SHA.fullmatch(row.get(hashfield,'')) is not None and digest(canonical(value))==row[hashfield],'Control '+hashfield+' differs from actual input')
      executed=self.selection(row['executedContent'])
      original=self.selection(row['inputContent'])
      need(same(original,pointer(actual,row.get('inputPointer','/input'))) and same(executed,pointer(actual,row.get('executedPointer','/executed'))),'Control input/executed selection does not match its complete frozen case')
      schema=row['expectedSchemaVersion'];need((type(schema) is int and schema>0) or (isinstance(schema,str) and nonempty(schema)),'Actual response schema version must be a positive number or named version')
      need(same(pointer(executed,row.get('schemaVersionPointer','/schemaVersion')),schema),'Actual response envelope schema version missing/different')
      need(same(original,pointer(executed,row.get('executedFieldsPointer','/fields'))),'Executed answer fields differ from original frozen input; envelope adapters cannot replace answers')
     contract={k:x for k,x in row.items() if not k.startswith('_') and k not in ('content','inputContent','executedContent','evidenceFingerprintRef')}
     self.assets[kind][key]=dict(row,_contractSha256=digest(canonical(contract)))
    except (Invalid,OSError,ValueError,TypeError) as e:self.error('inventory '+kind+': '+str(e))
  bindings=m.get('inventoryBindings',{});need(isinstance(bindings,dict),'inventoryBindings must be an object')
  for kind,ref in bindings.items():
   try:
    need(kind in KINDS,'Unknown inventory binding kind')
    rows=self.selection(ref);need(isinstance(rows,list),'Inventory source must be the actual full array')
    ids=[]
    for row in rows:
     id=str(pointer(row,ref.get('idPointer','/id')))
     version=pointer(row,ref['versionPointer']) if 'versionPointer' in ref else ref.get('versionLiteral')
     need(version is not None,'Inventory source needs actual versionPointer or explicit unversioned source revision')
     key=kind+':'+id+'@'+str(version);ids.append(key)
     need(key in self.assets[kind],'Source inventory contains undeclared asset')
     declared=self.assets[kind][key]
     need(same(self.selection(declared['content']),row),'Declared asset is not its complete full-array source row')
    need(len(ids)==len(set(ids)) and set(ids)==set(self.assets[kind]),'Full source inventory differs from declared assets')
   except (Invalid,ValueError,TypeError) as e:self.error('inventory binding '+kind+': '+str(e))
  unknown=set(m.get('gates',{}))-set(g['id'] for g in self.catalog['gates'])
  if unknown:self.error('Unknown gate IDs: '+', '.join(sorted(unknown)))
  self.groups={'scope':digest(canonical(self.scope))};self.group_nonempty={'scope':True}
  for group,roles in ROLE_GROUPS.items():
   rows={id:a['row']['sha256'] for id,a in self.artifacts.items() if a['row']['role'] in roles}
   self.groups[group]=digest(canonical(rows));self.group_nonempty[group]=bool(rows)
  for group,kinds in ASSET_GROUPS.items():
   rows={key:a['_contractSha256'] for k in kinds for key,a in self.assets[k].items()}
   if group=='outcomes':rows.update({'source_map:'+id:a['row']['sha256'] for id,a in self.artifacts.items() if a['row']['role']=='source_map'})
   self.groups[group]=digest(canonical(rows));self.group_nonempty[group]=bool(rows)
 def selection(self,ref):
  need(isinstance(ref,dict) and ref.get('artifact') in self.artifacts,'Referenced artifact is missing/unverified')
  a=self.artifacts[ref['artifact']]
  if 'json' not in a:
   try:a['json']=json_load(a['raw'].decode('utf-8'))
   except (UnicodeError,ValueError) as e:raise Invalid('JSON selection requires valid JSON: '+ref['artifact']) from e
  return pointer(a['json'],ref.get('pointer',''))
 def expected_coverage(self,g):return {k:a['_contractSha256'] for kind in g['coverage'] for k,a in self.assets[kind].items()}
 def applicable(self,g):
  when=g.get('when')
  if when=='supplementary':return bool(self.assets['templates'] or self.assets['texts'])
  if when=='typed':return any(a.get('grading')=='finite' for a in self.assets['questions'].values())
  if when=='assessed':return self.m['unit']['profile']=='assessed'
  return True
 def assert_ref(self,ref,kind=None):
  need(isinstance(ref,dict),'Assertion must be an object')
  op=ref.get('op','equals')
  if op=='quote':
   need(kind is None,'Exact-set assertion cannot be replaced by a quote')
   need(ref.get('artifact') in self.artifacts,'Quote artifact missing')
   quote=ref.get('quote');need(nonempty(quote),'Empty/TODO quote is not evidence')
   text=self.artifacts[ref['artifact']]['raw'].decode('utf-8');need(quote in text,'Exact cited passage missing');return
  value=self.selection(ref)
  if kind is not None:
   need(op=='inventory_ids','This check requires exact per-ID/version set evidence')
   need(isinstance(value,list) and len(value)>0,'Per-ID result rows must be nonempty')
   need(ref.get('kind')==kind,'Wrong inventory kind for exact-set evidence')
   ids=[]
   for row in value:
    id=str(pointer(row,ref.get('idPointer','/id')));version=pointer(row,ref.get('versionPointer','/version'))
    key=kind+':'+id+'@'+str(version);need(key in self.assets[kind],'Unexpected result asset/version: '+key)
    need(nonempty(ref.get('hashPointer')),'Exact result-set evidence requires the saved fingerprint pointer')
    need(pointer(row,ref['hashPointer'])==self.assets[kind][key].get('evidenceFingerprint',self.assets[kind][key]['sha256']),'Result asset fingerprint differs')
    if kind in ('questions','guides'):need(pointer(row,ref.get('passedPointer','/passed')) is True,'An exact-version technical QA row failed')
    ids.append(key)
   need(len(ids)==len(set(ids)),'Duplicate per-ID result rows')
   need(set(ids)==set(self.assets[kind]),'Per-ID result set has missing/extra assets');return
  if op=='outcome_links':
   need(isinstance(value,list) and value,'Per-outcome alignment rows must be nonempty')
   seen=[]
   for row in value:
    id=str(pointer(row,ref.get('idPointer','/id')));version=pointer(row,ref['versionPointer']) if 'versionPointer' in ref else ref.get('versionLiteral')
    need(version is not None,'Outcome alignment needs actual source revision')
    key='outcomes:'+id+'@'+str(version);need(key in self.assets['outcomes'],'Unexpected outcome alignment row');seen.append(key)
    need(same(row,self.selection(self.assets['outcomes'][key]['content'])),'Alignment must be in the complete bound outcome row')
    for which,role in [('national','national_framework'),('subject','subject_standard')]:
     citations=pointer(row,ref.get(which+'Pointer','/'+which+'Refs'))
     need(isinstance(citations,list) and citations,'Each outcome needs structured '+which+' references; top-level notes are insufficient')
     for citation in citations:
      art=pointer(citation,ref.get('citationArtifactPointer','/artifact'))
      need(art in self.artifacts and self.artifacts[art]['row']['role']==role,'Normative citation must bind its actual official-source artifact')
      need(nonempty(pointer(citation,ref.get('citationLocatorPointer','/locator'))),'Normative citation needs a precise source locator')
      relation=pointer(citation,ref.get('citationRelationPointer','/relation'))
      need(relation in ('direct','partial','editorial_partial','supporting'),'Normative link relation must be explicit')
      if relation!='direct':
       need(nonempty(pointer(citation,ref.get('citationRationalePointer','/rationale'))) and nonempty(pointer(citation,ref.get('citationLimitsPointer','/limits'))),'Partial/editorial links need rationale and limits')
   need(len(seen)==len(set(seen)) and set(seen)==set(self.assets['outcomes']),'Structured alignment omits/duplicates an outcome')
  elif op=='semantic_dispositions':
   need(isinstance(value,list) and value,'Per-question semantic review rows must be nonempty')
   seen=[]
   for row in value:
    id=str(pointer(row,ref.get('idPointer','/id')));version=pointer(row,ref.get('versionPointer','/version'))
    key='questions:'+id+'@'+str(version);need(key in self.assets['questions'],'Unexpected semantic-review question/version');seen.append(key)
    need(pointer(row,ref.get('hashPointer','/questionSha256'))==self.assets['questions'][key]['sha256'],'Semantic review belongs to different question content')
    disposition=pointer(row,ref.get('dispositionPointer','/disposition'))
    need(disposition in ('new_reasoning','intentional_practice_variant','authorized_protected_parallel'),'Retained questions cannot keep a rework/omit or unknown disposition')
    need(nonempty(pointer(row,ref.get('rationalePointer','/rationale'))),'Semantic disposition needs educational rationale')
    profile=pointer(row,ref.get('profilePointer','/demandProfile'))
    need(isinstance(profile,dict),'Missing scenario/solution/inference profile')
    for field in ('scenario','solutionSteps','inference','answerReasoning','distractorReasoning','illustration'):
     detail=profile.get(field);need((isinstance(detail,str) and nonempty(detail)) or (isinstance(detail,list) and detail),'Incomplete semantic demand profile: '+field)
    nearest=pointer(row,ref.get('nearestPointer','/nearestMatches'))
    need(isinstance(nearest,list),'Nearest-match inventory missing')
    if not nearest:need(nonempty(pointer(row,ref.get('noNearestPointer','/noNearestRationale'))),'No nearest match needs an explicit corpus-bound rationale')
   need(len(seen)==len(set(seen)) and set(seen)==set(self.assets['questions']),'Semantic dispositions omit/duplicate a retained question')
  elif op=='option_cases':
   need(isinstance(value,list) and value,'Actual option cases must be a nonempty array')
   expected=set()
   for a in self.assets['questions'].values():
    if a.get('grading')=='option':
     for id in a['_optionIds']:expected.add((a['id'],str(a['version']),id))
   actual=[]
   for row in value:
    actual.append((str(pointer(row,ref.get('questionIdPointer','/questionId'))),str(pointer(row,ref.get('versionPointer','/version'))),canonical(pointer(row,ref.get('optionIdPointer','/optionId')))))
    need(pointer(row,ref.get('passedPointer','/passed')) is True,'An actual option case failed')
   need(expected and len(actual)==len(set(actual)) and set(actual)==expected,'Actual option cases omit, duplicate or add an option/version')
  elif op in ('graded_controls','production_graded_controls'):
   need(isinstance(value,list) and value,'Actual graded controls must be nonempty')
   seen=[]
   for row in value:
    if isinstance(row,dict):
     for field in ('sqlState','errorMessage','error'):need(row.get(field) is None,'Actual grading result contains an error')
    key='controls:'+str(pointer(row,ref.get('idPointer','/id')))+'@'+str(pointer(row,ref.get('versionPointer','/version')))
    need(key in self.assets['controls'],'Unknown control in actual grading result')
    a=self.assets['controls'][key];seen.append(key)
    question_key='questions:'+a['questionId']+'@'+str(a['questionVersion'])
    need(question_key in self.assets['questions'],'Actual graded control targets an undeclared question version')
    question=self.assets['questions'][question_key]
    need(question['sha256']==a['questionSha256'],'Control frozen key fingerprint differs from current question')
    need(str(pointer(row,ref.get('questionIdPointer','/questionId')))==a['questionId'] and str(pointer(row,ref.get('questionVersionPointer','/questionVersion')))==str(a['questionVersion']),'Actual grader used a different question ID/version')
    need(pointer(row,ref.get('questionHashPointer','/questionSha256'))==question.get('evidenceFingerprint',question['sha256']),'Actual grader used a different saved key fingerprint')
    need(pointer(row,ref.get('refusedPointer','/validationRefused')) is False,'Control was refused before grading')
    need(same(pointer(row,ref.get('correctPointer','/actualCorrect')),a['expectedCorrect']),'Actual correct flag differs from frozen expectation')
    score=pointer(row,ref.get('scorePointer','/actualScore'))
    need(type(score) in (int,float) and score==a['expectedScore'],'Actual numeric score differs from frozen expectation')
    need(pointer(row,ref.get('inputHashPointer','/inputSha256'))==a['inputSha256'],'Actual control input hash differs')
    need(pointer(row,ref.get('executedHashPointer','/executedSha256'))==a['executedSha256'],'Actual executed response hash differs')
   need(len(seen)==len(set(seen)) and set(seen)==set(self.assets['controls']),'Actual controls omit, duplicate or add frozen cases')
   if op=='production_graded_controls':
    binding=self.selection(ref.get('executionBinding',{}));project=self.m['unit'].get('productionProjectRef')
    need(nonempty(project) and binding.get('projectRef')==project,'Actual production execution project differs/missing')
    need(binding.get('readOnlyExecuted') is True and nonempty(binding.get('connector')),'Actual read-only execution binding missing')
    need(binding.get('resultFileSha256')==self.artifacts[ref['artifact']]['row']['sha256'],'Production execution is not bound to actual graded-result file bytes')
    need(ref.get('queryArtifact') in self.artifacts and binding.get('querySha256')==self.artifacts[ref['queryArtifact']]['row']['sha256'],'Production execution query-byte binding differs')
    need(nonempty(binding.get('executedAt')),'Actual production execution time missing')
    at=datetime.datetime.fromisoformat(binding['executedAt'].replace('Z','+00:00'));need(at.tzinfo is not None,'Production execution timestamp needs timezone')
  elif op=='equals':need('expected' in ref and same(value,ref['expected']),'JSON value does not exactly equal expected value')
  elif op=='nonempty':need(isinstance(value,(str,list,dict)) and len(value)>0,'Required source/review evidence is empty')
  elif op=='zero':need(type(value) in (int,float) and value==0,'Expected a numeric zero')
  elif op=='positive':need(type(value) in (int,float) and value>0,'Expected a positive numeric result')
  elif op=='all_true':need(isinstance(value,list) and value and all(v is True for v in value),'Expected nonempty all-true results')
  else:raise Invalid('Unsupported assertion operator: '+str(op))
 def validate_gate(self,g):
  errors=[];row=self.m.get('gates',{}).get(g['id'],{})
  try:
   need(isinstance(row,dict),'Gate record must be an object')
   if not self.applicable(g):
    need(row.get('status')=='not_applicable' and nonempty(row.get('note')),'Record not_applicable and explain the genuine conditional omission')
    return {'id':g['id'],'phase':g['phase'],'title':g['title'],'status':'NOT_APPLICABLE','errors':[]}
   need(row.get('status') in ('complete','reused'),'Missing, pending or blocked gate; no automatic waiver')
   need(nonempty(row.get('note')),'Specific observed result/limit note required')
   bindings=row.get('bindings',{})
   need(isinstance(bindings,dict),'bindings must be an object')
   for group in g['groups']:
    optional_empty=(group=='controls' and g['id']=='L01' and not any(a.get('grading')=='finite' for a in self.assets['questions'].values()))
    need(self.group_nonempty.get(group) or optional_empty,'Required input group is empty: '+group)
    need(bindings.get(group)==self.groups[group],'Missing/stale dependency binding: '+group)
   need(row.get('covers')==self.expected_coverage(g),'Exact asset/version/hash coverage differs')
   checks=row.get('checks',{})
   need(isinstance(checks,dict),'checks must map required check IDs to actual evidence assertions')
   signatures=set()
   for check in g['checks']:
    refs=checks.get(check);need(isinstance(refs,list) and refs,'Missing evidence for '+check)
    expected_kind=g.get('sets',{}).get(check)
    for ref in refs:
     need(isinstance(ref,dict),'Each assertion must be an object')
     need(not(ref.get('op','equals')=='equals' and ref.get('pointer') in ('/passed','/success','/status')),'An aggregate status alone is not evidence for a specific check')
     if g['id']=='I02' and check=='every_choice_option' and any(a.get('grading')=='option' for a in self.assets['questions'].values()):need(ref.get('op')=='option_cases','Every actual choice option needs exact-case evidence')
     if g['id']=='S05' and check in ('per_outcome_national_links','per_outcome_subject_links'):need(ref.get('op')=='outcome_links','Per-outcome alignment needs actual structured reference arrays')
     if g['id']=='R04' and check=='meaningful_disposition':need(ref.get('op')=='semantic_dispositions','Semantic review needs current per-question profiles and dispositions')
     if g['id']=='I03' and check=='actual_grades_vs_expected':need(ref.get('op')=='graded_controls','Actual typed grades/envelopes require per-control result rows')
     if g['id']=='L01' and check=='production_saved_key_controls' and any(a.get('grading')=='finite' for a in self.assets['questions'].values()):need(ref.get('op')=='production_graded_controls','Production saved-key probes need their own actual execution and query/result bindings')
     self.assert_ref(ref,expected_kind)
     signatures.add((ref.get('artifact'),ref.get('pointer'),ref.get('quote'),ref.get('op','equals')))
   need(len(signatures)>=min(2,len(g['checks'])),'Repeated aggregate evidence cannot stand in for distinct checks')
   if g.get('review'):
    who=row.get('reviewer',{});need(isinstance(who,dict),'Reviewer provenance missing')
    need(who.get('kind') in ('automated','human','technical') and nonempty(who.get('identity')) and nonempty(who.get('method')),'Record actual reviewer/method; automated review is not SME')
    need(who.get('keyAccess') in ('visible','blind_before_comparison','mixed','not_applicable'),'Record actual answer-key visibility')
    need(isinstance(who.get('limitations'),list),'Explicit reviewer limitations array required')
   if row['status']=='reused':
    reuse=row.get('reuse',{});need(isinstance(reuse,dict),'Reuse record missing')
    need(nonempty(reuse.get('reason')) and nonempty(reuse.get('originalScope')) and nonempty(reuse.get('unchangedInputs')),'Reused evidence needs exact scope, equivalence and reason')
    need(isinstance(reuse.get('originalLimitations'),list),'Retain original limitations')
    need(reuse.get('rerunPerformed') is False,'Do not describe reused proof as a fresh run')
    need(isinstance(reuse.get('originalEvidence'),dict),'Reuse must identify original raw receipt')
    self.assert_ref(reuse['originalEvidence'])
  except (Invalid,ValueError,TypeError,UnicodeError) as e:errors.append(str(e))
  return {'id':g['id'],'phase':g['phase'],'title':g['title'],'status':('REUSED' if row.get('status')=='reused' else 'COMPLETE') if not errors else 'BLOCKED','errors':errors}
 def report(self,phase):
  phases=self.catalog['phases'];need(phase in phases,'Unknown phase');index=phases.index(phase)
  selected=[g for g in self.catalog['gates'] if phases.index(g['phase'])<=index]
  roles={a['row']['role'] for a in self.artifacts.values()}
  for role in ('textbook','programme','national_framework','subject_standard','source_currentness','source_map'):
   if role not in roles:self.error('Required source artifact role missing: '+role)
  if not self.assets['outcomes']:self.error('Sources need the actual nonempty outcome inventory')
  for kind in KINDS:
   if kind not in self.m.get('inventoryBindings',{}):self.error('Full source inventory binding missing: '+kind+'; an actual empty array proves absence')
  if index>=1:
   modes=self.m.get('contract',{}).get('configuredModes')
   if not isinstance(modes,list) or not modes or any(not nonempty(x) for x in modes) or len(set(modes))!=len(modes):self.error('Explicit unique configured learning modes required')
   if self.m['unit']['profile']=='learning_only':
    if isinstance(modes,list) and any(x not in ('diagnostic','practice') for x in modes):self.error('Learning-only profile cannot silently configure formal assessment/review modes')
   for kind in ('questions','guides','outcomes','components'):
    if not self.assets[kind]:self.error('Required nonempty inventory missing: '+kind)
  if index>=2:
   typed={(a['id'],str(a['version']),a['sha256']) for a in self.assets['questions'].values() if a.get('grading')=='finite'}
   categories={id:set() for id in typed}
   for c in self.assets['controls'].values():
    question=(c.get('questionId'),str(c.get('questionVersion')),c.get('questionSha256'))
    if question not in typed:self.error('Control references a non-typed/unknown question version/key: '+c.get('id',''))
    else:categories[question].add(c.get('category'))
   for id,cats in categories.items():
    if not {'positive','negative'}.issubset(cats):self.error('Typed question needs its own positive and negative control: '+id[0]+'@'+id[1])
  rows=[self.validate_gate(g) for g in selected]
  blockers=self.errors+[r['id']+': '+s for r in rows for s in r['errors']]
  return {'schemaVersion':'haiedu-unit-preparation-validation-report-v1','verifiedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'unit':self.m['unit']['id'],'phase':phase,'passed':not blockers,'meaning':'Evidence completeness and consistency only. Does not establish educational correctness, independent SME validation, empirical calibration or authority to publish.','blockers':blockers,'gates':rows,'counts':{k:len(v) for k,v in self.assets.items()},'inputFingerprints':self.groups,'validatorSha256':digest(Path(__file__).read_bytes()),'catalogSha256':digest((HERE/'gate-catalog.json').read_bytes()),'sourceManifestSha256':digest(canonical(self.m)),'sideEffects':{'network':False,'sql':False,'projectTests':False,'productionWrites':False,'githubActions':False},'qualitativeReviewStillRequiresActualJudgment':True}

def template(catalog):
 return {'schemaVersion':'haiedu-unit-preparation-manifest-v1','unit':{'id':'UNIT-ID','subject':'SUBJECT','grade':'GRADE','title':'TITLE','profile':'learning_only'},'contract':{'configuredModes':[],'deferred':['recordings'],'unassessedOutcomes':[]},'artifacts':{},'inventory':{k:[] for k in KINDS},'inventoryBindings':{},'gates':{g['id']:{'status':'pending','note':'','bindings':{},'covers':{},'checks':{c:[] for c in g['checks']}} for g in catalog['gates']}}

def write_json(path,value):
 p=Path(path);need(not p.exists(),'Refusing to overwrite existing output; choose a new report path')
 p.parent.mkdir(parents=True,exist_ok=True)
 with p.open('x') as f:f.write(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
 p.chmod(0o600)

def main(argv=None):
 parser=argparse.ArgumentParser(description=__doc__);sub=parser.add_subparsers(dest='command',required=True)
 a=sub.add_parser('template');a.add_argument('--out',required=True)
 for name in ('fingerprints','validate'):
  a=sub.add_parser(name);a.add_argument('--manifest',required=True);a.add_argument('--root',required=True)
  if name=='validate':a.add_argument('--phase',choices=['sources','authoring','preparation','publication_ready','released'],default='preparation');a.add_argument('--report')
 args=parser.parse_args(argv)
 try:
  catalog=json_load((HERE/'gate-catalog.json').read_text());need(catalog.get('schemaVersion')=='haiedu-unit-gate-catalog-v1','Wrong catalogue')
  if args.command=='template':write_json(args.out,template(catalog));print('Created pending template; no gate is passed and no approval is conferred.');return 0
  raw=Path(args.manifest).read_bytes();manifest=json_load(raw.decode('utf-8'));v=Validator(manifest,args.root,catalog);v.prepare()
  if args.command=='fingerprints':
   print(json.dumps({'errors':v.errors,'groups':v.groups,'nonemptyGroups':v.group_nonempty,'coverageByGate':{g['id']:v.expected_coverage(g) for g in catalog['gates']}},ensure_ascii=False,indent=2));return 1 if v.errors else 0
  report=v.report(args.phase)
  if args.report:
   out=Path(args.report).resolve();need(out!=Path(args.manifest).resolve() and all(out!=a['path'].resolve() for a in v.artifacts.values()),'Report must not overwrite an input')
   write_json(out,report)
  for row in report['gates']:print(row['status'].ljust(15)+row['id']+' '+row['title'])
  print(('EVIDENCE COMPLETE' if report['passed'] else 'BLOCKED')+': '+args.phase+'; '+str(len(report['blockers']))+' blocker(s).')
  for s in report['blockers']:print(' - '+s)
  print(report['meaning']);return 0 if report['passed'] else 1
 except (Invalid,OSError,ValueError,KeyError,TypeError) as e:
  print('INVALID INPUT: '+str(e),file=sys.stderr);return 2

if __name__=='__main__':sys.exit(main())
