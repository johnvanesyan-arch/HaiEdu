import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {compileInterfaceHtml,inventoryInterfaceHtml,parseInterfaceHtml} from '../scripts/interface-localization-html.mjs';
import {hyText} from '../web/locale.hy.mjs';
import {staticTextHy} from '../web/static-interface.hy.mjs';

const compile=(html,dictionary)=>compileInterfaceHtml(html,{dictionary,filename:'fixture.html'});
const errors=(html,dictionary)=>{
  let failure;try{compile(html,dictionary);}catch(error){failure=error;}
  assert.equal(failure?.code,'interface_localization_invalid');return failure.failures.map(f=>f.error);
};
const removeMarkers=source=>source.replace(/ data-ui-copy(?:-(?:text|fragments|aria-label|title|placeholder|alt|exempt))?="[^"]*"/g,'');
const web=fileURLToPath(new URL('../web/',import.meta.url));

test('leaf copy validates its exact fallback and retains attributes and whitespace',()=>{
  const html='<button id="save" type="submit" disabled data-ui-copy="save">\n  Պահպանել \t</button>';
  assert.equal(compile(html,{save:'Պահպանել'}).html,html);
  assert.equal(compile(html,{save:'Պահպանել'}).references[0].fallback,'Պահպանել');
  assert.ok(errors(html,{save:'Փակել'}).includes('fallback_drift'));
  assert.ok(errors(html,{}).includes('missing_key'));
});

test('dictionary inheritance, getters and non-string values cannot resolve keys',()=>{
  const html='<button data-ui-copy="constructor">Պահպանել</button>';let calls=0;
  for(const dictionary of [Object.create({constructor:'Պահպանել'}),{constructor:()=>''},{constructor:{}}])assert.ok(errors(html,dictionary).includes('missing_key'));
  const getter=Object.defineProperty({},'constructor',{get(){calls++;return 'Պահպանել';}});
  assert.ok(errors(html,getter).includes('missing_key'));assert.equal(calls,0);
});

test('one direct text segment preserves input/icon children and the original order',()=>{
  const html='<label data-ui-copy-text="email">Էլ. հասցե<input id="email" name="email" type="email" required></label>';
  const result=compile(html,{email:'Էլ. հասցե'});
  assert.equal(result.html,html);
  assert.deepEqual(parseInterfaceHtml(result.html).nodes.map(n=>n.tag),['label','input']);
  assert.ok(errors(html.replace('data-ui-copy-text','data-ui-copy'),{email:'Էլ. հասցե'}).includes('text_marker_has_children'));
  assert.ok(errors('<label data-ui-copy-text="email">Առաջ<input>Հետո</label>',{email:'Առաջ'}).includes('ambiguous_direct_text'));
});

test('ordered fragments preserve links and independently validate each surrounding text range',()=>{
  const html='<p data-ui-copy-fragments="before after">Կարդացել եմ <a href="./privacy.html" data-ui-copy="privacy">տեղեկությունը</a> և համաձայն եմ։</p>';
  const dictionary={before:'Կարդացել եմ',privacy:'տեղեկությունը',after:'և համաձայն եմ։'};
  assert.equal(compile(html,dictionary).html,html);
  assert.deepEqual(compile(html,dictionary).references.filter(r=>r.fragment!==undefined).map(r=>r.key),['before','after']);
  assert.ok(errors(html.replace('before after','after before'),dictionary).includes('fallback_drift'));
  assert.ok(errors(html.replace('before after','before'),dictionary).includes('fragment_count_mismatch'));
  assert.ok(errors(html.replace('data-ui-copy-fragments','data-ui-copy-text'),dictionary).includes('ambiguous_direct_text'));
  assert.ok(errors(html.replace('data-ui-copy-fragments','data-ui-copy="before" data-ui-copy-fragments'),dictionary).includes('conflicting_text_markers'));
});

test('presentation attributes resolve safely without changing routes, values or relationship/state attributes',()=>{
  const html='<input id="q" value="keep" aria-describedby="help" aria-invalid="false" placeholder="Անուն &amp; հասցե" data-ui-copy-placeholder="name">';
  assert.equal(compile(html,{name:'Անուն & հասցե'}).html,html);
  for(const attribute of ['href','src','value','id','aria-expanded','aria-controls','data-testid']) {
    assert.ok(errors('<a data-ui-copy-'+attribute+'="x" data-ui-copy="label">Բացել</a>',{x:'x',label:'Բացել'}).includes('unsafe_marker'));
  }
  assert.ok(errors('<input data-ui-copy-title="x">',{x:'x'}).includes('missing_target_attribute'));
});

test('canonical plain text is escaped exactly once in text and attribute contexts',()=>{
  const html='<button title="&quot;&lt;img&gt;&amp;" data-ui-copy-title="tip" data-ui-copy="label">&lt;script&gt;&amp; &quot;բացել&quot;</button>';
  const result=compile(html,{tip:'"<img>&',label:'<script>& "բացել"'});
  assert.equal(result.html,'<button title="&quot;&lt;img&gt;&amp;" data-ui-copy-title="tip" data-ui-copy="label">&lt;script&gt;&amp; "բացել"</button>');
  assert.equal(parseInterfaceHtml(result.html).nodes.length,1);
  assert.equal(result.references[0].fallback,'<script>& "բացել"');
  assert.equal(compile(result.html,{tip:'"<img>&',label:'<script>& "բացել"'}).html,result.html);
});

test('missing markers and forbidden raw/editable targets are rejected instead of silently omitted',()=>{
  assert.ok(errors('<button>Պահպանել</button>',{}).includes('unmarked_text'));
  assert.ok(errors('<input placeholder="Անուն">',{}).includes('unmarked_attribute'));
  assert.ok(errors('Stray copy<p data-ui-copy="x">Բացել</p>',{x:'Բացել'}).includes('unmarked_root_text'));
  for(const tag of ['script','style','textarea','code','pre'])assert.ok(errors('<'+tag+' data-ui-copy="x">Պատասխան</'+tag+'>',{x:'Պատասխան'}).includes('forbidden_marker'));
  assert.ok(errors('<div contenteditable="true"><span data-ui-copy="x">Պատասխան</span></div>',{x:'Պատասխան'}).includes('forbidden_marker'));
  assert.ok(errors('<p data-ui-copy="x">{count}</p>',{x:'{count}'}).includes('static_parameters_forbidden'));
  assert.equal(compile('<p data-ui-copy="x">{count}</p>',{x:'{{count}}'}).html,'<p data-ui-copy="x">{count}</p>');
});

test('exemptions are explicit, scoped, inventoried and never hide descendant interface controls',()=>{
  const result=compile('<section data-ui-copy-exempt="curriculum">Ֆիզիկա 7<button data-ui-copy="start">Սկսել</button></section>',{start:'Սկսել'});
  assert.equal(result.inventory.exceptions.length,1);assert.equal(result.references.length,1);
  assert.ok(errors('<main data-ui-copy-exempt="curriculum">Ֆիզիկա 7</main>',{}).includes('broad_exemption'));
  assert.ok(errors('<p data-ui-copy-exempt="unknown">Պահպանել</p>',{}).includes('unknown_exemption'));
  assert.ok(errors('<p data-ui-copy-exempt="technical" data-ui-copy="x">QA</p>',{x:'QA'}).includes('marked_exemption'));
  const textarea='<textarea placeholder="student@example.com" data-ui-copy-exempt="technical">Untouched saved response</textarea>';
  const technical=compile(textarea,{});assert.equal(technical.html,textarea);
  assert.deepEqual(technical.inventory.exceptions.map(e=>[e.kind,e.attribute,e.fallback]),[['attribute','placeholder','student@example.com']]);
  assert.ok(errors('<textarea placeholder="Անուն">saved response</textarea>',{}).includes('unmarked_attribute'));
});

test('malformed or ambiguous source markup fails closed before source-range replacement',()=>{
  for(const html of ['<button data-ui-copy="x" data-ui-copy="y">x</button>','<button data-ui-copy="x">x</a>','<button data-ui-copy="x"/>'])assert.throws(()=>compile(html,{x:'x',y:'x'}));
  assert.throws(()=>compile('<button data-ui-copy="x">&unknown;</button>',{x:'x'}),/unsupported_entity/);
  for(const raw of ['&copy','&copycat','&amp','&nbsp','&#65','&#x41'])assert.throws(()=>compile('<button data-ui-copy="x">'+raw+'</button>',{x:raw}),/unterminated_entity/);
  const url='<a href="./page?first=1&next=2" data-ui-copy="x">Բացել</a>';
  assert.equal(compile(url,{x:'Բացել'}).html,url);
});

test('all thirty authored pages have complete bounded markup inventories and retain every non-marker byte',async()=>{
  const pages=(await readdir(web)).filter(f=>f.endsWith('.html')).sort();assert.equal(pages.length,30);
  let references=0,fragments=0,exceptions=0;const used=new Set();
  for(const filename of pages){
    const source=await readFile(web+filename,'utf8'),result=compileInterfaceHtml(source,{dictionary:hyText,filename});
    assert.equal(inventoryInterfaceHtml(source,{filename}).failures.length,0,filename);
    assert.equal(removeMarkers(result.html),removeMarkers(source),filename);
    assert.ok(result.references.length>0,filename);references+=result.references.length;exceptions+=result.inventory.exceptions.length;
    fragments+=new Set(result.references.filter(r=>r.marker==='data-ui-copy-fragments').map(r=>r.offset)).size;
    result.references.forEach(r=>used.add(r.key));
  }
  assert.equal(fragments,7);assert.ok(references>1200);assert.ok(exceptions>0);
  assert.deepEqual(Object.keys(staticTextHy).filter(key=>!used.has(key)),[]);
});
