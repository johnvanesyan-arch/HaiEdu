import {hyText} from '../web/locale.hy.mjs';
import {uiText} from '../web/interface-locale.mjs';

const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const RAW = new Set(['script', 'style', 'textarea']);
const FORBIDDEN = new Set(['script', 'style', 'textarea', 'code', 'pre']);
const ATTRIBUTES = new Set(['aria-label', 'title', 'placeholder', 'alt']);
const EXEMPTIONS = new Set(['brand', 'technical', 'curriculum', 'runtime-data']);
const NAMED = Object.freeze({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0',copy:'©',reg:'®',ndash:'–',mdash:'—',hellip:'…',laquo:'«',raquo:'»',lrm:'\u200e',rlm:'\u200f'});
// HTML legacy names may decode without ';' (including as a prefix in text).
// Reject those unsupported spellings rather than change their visible meaning.
const LEGACY_BARE = 'AElig AMP Aacute Acirc Agrave Aring Atilde Auml COPY Ccedil ETH Eacute Ecirc Egrave Euml GT Iacute Icirc Igrave Iuml LT Ntilde Oacute Ocirc Ograve Oslash Otilde Ouml QUOT REG THORN Uacute Ucirc Ugrave Uuml Yacute aacute acirc acute aelig agrave amp aring atilde auml brvbar ccedil cedil cent copy curren deg divide eacute ecirc egrave eth euml frac12 frac14 frac34 gt iacute icirc iexcl igrave iquest iuml laquo lt macr micro middot nbsp not ntilde oacute ocirc ograve ordf ordm oslash otilde ouml para plusmn pound quot raquo reg sect shy sup1 sup2 sup3 szlig thorn times uacute ucirc ugrave uml uuml yacute yen yuml'.split(' ');
const trimParts = value => {
  const leading=value.match(/^[\t\n\f\r ]*/)[0], trailing=value.match(/[\t\n\f\r ]*$/)[0];
  return {leading, value:value.slice(leading.length, value.length-trailing.length || undefined), trailing};
};
const ownString = (object,key) => {
  if (!object || typeof object !== 'object' || typeof key !== 'string') return undefined;
  const property=Object.getOwnPropertyDescriptor(object,key);
  return property && Object.hasOwn(property,'value') && typeof property.value==='string' ? property.value : undefined;
};
export function decodeInterfaceHtml(value) {
  for(const match of value.matchAll(/&(?:#[xX]?[\da-fA-F]*|[A-Za-z][A-Za-z0-9]*);?/g)) {
    const token=match[0];
    if(token.startsWith('&#')&&!/^&#(?:x[\da-f]+|\d+);$/i.test(token))throw Error('interface_html_unterminated_entity');
    if(!token.endsWith(';')&&LEGACY_BARE.some(name=>token.slice(1).startsWith(name)))throw Error('interface_html_unterminated_entity');
  }
  return value.replace(/&(#(?:x[\da-f]+|\d+)|[a-z][\da-z]+);/gi,(whole,key) => {
    if(key[0]!=='#') {
      if(!Object.hasOwn(NAMED,key)) throw Error('interface_html_unsupported_entity:'+key);
      return NAMED[key];
    }
    const code=key[1].toLowerCase()==='x'?Number.parseInt(key.slice(2),16):Number(key.slice(1));
    // Reject invalid/legacy control references instead of approximating browser decoding.
    if(!Number.isInteger(code)||code===0||code>0x10ffff||(code>=0xd800&&code<=0xdfff)||(code>=0x80&&code<=0x9f)) throw Error('interface_html_invalid_entity');
    return String.fromCodePoint(code);
  });
}
const escapeText = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const escapeAttribute = value => escapeText(value).replaceAll('"','&quot;').replaceAll("'",'&#39;');

// Source-range parser: preserves authored bytes and never serializes a DOM tree.
// This deliberately accepts only balanced authored markup, not arbitrary HTML repair.
export function parseInterfaceHtml(source,{filename='<html>'}={}) {
  if(typeof source!=='string') throw TypeError('interface_html_source_required');
  const root={tag:'#document',children:[],texts:[],parent:null},nodes=[],stack=[root];
  let cursor=0;
  const fail=message=>{throw Error(filename+': '+message+' at '+cursor);};
  function text(start,end) {if(end>start)stack.at(-1).texts.push({start,end,raw:source.slice(start,end)});}
  while(cursor<source.length) {
    const parent=stack.at(-1);
    if(RAW.has(parent.tag)) {
      const close=new RegExp('</'+parent.tag+'\\s*>','ig');close.lastIndex=cursor;
      const match=close.exec(source);if(!match)fail('unclosed '+parent.tag);
      text(cursor,match.index);cursor=match.index;
    }
    if(source[cursor]!=='<') {const end=source.indexOf('<',cursor);text(cursor,end<0?source.length:end);cursor=end<0?source.length:end;continue;}
    if(source.startsWith('<!--',cursor)) {const end=source.indexOf('-->',cursor+4);if(end<0)fail('unclosed comment');cursor=end+3;continue;}
    if(/^<!doctype\b/i.test(source.slice(cursor))) {const end=source.indexOf('>',cursor);if(end<0)fail('unclosed doctype');cursor=end+1;continue;}
    const closing=source.slice(cursor).match(/^<\/([a-z][\w:-]*)\s*>/i);
    if(closing) {
      const node=stack.at(-1);if(node.tag!==closing[1].toLowerCase())fail('unbalanced closing '+closing[1]);
      node.closeStart=cursor;node.end=cursor+closing[0].length;stack.pop();cursor=node.end;continue;
    }
    const opening=source.slice(cursor).match(/^<([a-z][\w:-]*)\b/i);if(!opening)fail('unsupported markup');
    const start=cursor,tag=opening[1].toLowerCase(),attributes=new Map();cursor+=opening[0].length;
    let selfClosing=false;
    while(cursor<source.length) {
      while(/[\t\n\f\r ]/.test(source[cursor]??''))cursor++;
      if(source.startsWith('/>',cursor)){selfClosing=true;cursor+=2;break;}
      if(source[cursor]==='>'){cursor++;break;}
      const nameMatch=source.slice(cursor).match(/^[^\s=<>/"']+/);if(!nameMatch)fail('invalid attribute');
      const name=nameMatch[0].toLowerCase(),attributeStart=cursor;cursor+=nameMatch[0].length;
      while(/[\t\n\f\r ]/.test(source[cursor]??''))cursor++;
      let value='',valueStart=cursor,valueEnd=cursor,quote=null;
      if(source[cursor]==='=') {
        cursor++;while(/[\t\n\f\r ]/.test(source[cursor]??''))cursor++;
        if(source[cursor]==='"'||source[cursor]==="'") {quote=source[cursor++];valueStart=cursor;const end=source.indexOf(quote,cursor);if(end<0)fail('unclosed attribute');valueEnd=end;value=source.slice(cursor,end);cursor=end+1;}
        else {valueStart=cursor;const match=source.slice(cursor).match(/^[^\s>]+/);if(!match)fail('empty attribute');value=match[0];cursor+=value.length;valueEnd=cursor;}
      }
      if(attributes.has(name))fail('duplicate attribute '+name);
      attributes.set(name,{name,value:decodeInterfaceHtml(value),raw:value,start:attributeStart,end:cursor,valueStart,valueEnd,quote});
    }
    if(cursor>source.length||source[cursor-1]!=='>')fail('unclosed start tag');
    const svg=tag==='svg'||Boolean(stack.at(-1).svg);
    if(selfClosing&&!VOID.has(tag)&&!svg)fail('non-void self-closing element '+tag);
    const node={tag,start,startTagEnd:cursor,attributes,parent:stack.at(-1),children:[],texts:[],end:cursor,svg};
    node.parent.children.push(node);nodes.push(node);
    if(!VOID.has(tag)&&!selfClosing)stack.push(node);
  }
  if(stack.length!==1)fail('unclosed '+stack.at(-1).tag);
  return {source,filename,root,nodes};
}
function forbidden(node) {for(let n=node;n&&n.tag!=='#document';n=n.parent)if(FORBIDDEN.has(n.tag)||n.attributes.has('contenteditable'))return true;return false;}
function exemption(node) {
  return node.attributes.get('data-ui-copy-exempt')?.value??null;
}
function describe(node) {return {tag:node.tag,id:node.attributes.get('id')?.value??null,offset:node.start};}
export function inventoryInterfaceHtml(source,{filename='<html>'}={}) {
  const parsed=parseInterfaceHtml(source,{filename}),candidates=[],references=[],exceptions=[],failures=[];
  for(const segment of parsed.root.texts)if(trimParts(segment.raw).value)failures.push({tag:'#document',id:null,offset:segment.start,error:'unmarked_root_text'});
  for(const node of parsed.nodes) {
    const context=describe(node),reason=exemption(node),banned=forbidden(node);
    if(node.attributes.has('data-ui-copy-exempt')&&!EXEMPTIONS.has(reason))failures.push({...context,error:'unknown_exemption',reason});
    if(reason&&['html','body','main','header','nav','form'].includes(node.tag))failures.push({...context,error:'broad_exemption'});
    const markers=[...node.attributes.values()].filter(a=>a.name.startsWith('data-ui-copy')&&a.name!=='data-ui-copy-exempt');
    for(const marker of markers) {
      if(!['data-ui-copy','data-ui-copy-text','data-ui-copy-fragments',...Array.from(ATTRIBUTES,a=>'data-ui-copy-'+a)].includes(marker.name))failures.push({...context,error:'unsafe_marker',marker:marker.name});
      if(banned)failures.push({...context,error:'forbidden_marker',marker:marker.name});
      if(!marker.value)failures.push({...context,error:'empty_key',marker:marker.name});
    }
    if(['data-ui-copy','data-ui-copy-text','data-ui-copy-fragments'].filter(name=>node.attributes.has(name)).length>1)failures.push({...context,error:'conflicting_text_markers'});
    const segments=node.texts.map(t=>({...t,...trimParts(t.raw)})).filter(t=>t.value);
    if(!banned&&segments.length) {
      const marker=node.attributes.get('data-ui-copy')??node.attributes.get('data-ui-copy-text')??node.attributes.get('data-ui-copy-fragments');
      if(marker) {
        if(reason)failures.push({...context,error:'marked_exemption'});
        if(marker.name==='data-ui-copy'&&node.children.length)failures.push({...context,error:'text_marker_has_children'});
        if(marker.name==='data-ui-copy-fragments') {
          const keys=marker.value.trim().split(/\s+/);
          if(keys.length!==segments.length||segments.length<2)failures.push({...context,error:'fragment_count_mismatch',segments:segments.length,keys:keys.length});
          else segments.forEach((segment,index)=>references.push({...context,kind:'text',key:keys[index],marker:marker.name,fragment:index,fallback:decodeInterfaceHtml(segment.value),range:segment}));
        } else {
          if(segments.length!==1)failures.push({...context,error:'ambiguous_direct_text',segments:segments.length});
          if(segments.length===1)references.push({...context,kind:'text',key:marker.value,marker:marker.name,fallback:decodeInterfaceHtml(segments[0].value),range:segments[0]});
        }
      }
      for(const segment of segments) {
        const item={...context,kind:'text',fallback:decodeInterfaceHtml(segment.value),marked:Boolean(marker),reason};candidates.push(item);
        if(reason)exceptions.push(item);else if(!marker)failures.push({...item,error:'unmarked_text'});
      }
    } else if(['data-ui-copy','data-ui-copy-text','data-ui-copy-fragments'].some(name=>node.attributes.has(name))) failures.push({...context,error:'empty_or_forbidden_text'});
    for(const name of ATTRIBUTES) {
      const attr=node.attributes.get(name),marker=node.attributes.get('data-ui-copy-'+name);
      if(marker&&!attr)failures.push({...context,error:'missing_target_attribute',attribute:name});
      // Raw body text stays excluded; a presentation attribute must still be
      // explicitly inventoried, even on a textarea holding user-authored data.
      if(!attr?.value)continue;
      const item={...context,kind:'attribute',attribute:name,fallback:attr.value,marked:Boolean(marker),reason};candidates.push(item);
      if(marker) {
        if(reason)failures.push({...context,error:'marked_exemption'});
        if(!attr.quote)failures.push({...context,error:'unquoted_target_attribute',attribute:name});
        references.push({...item,key:marker.value,range:attr});
      } else if(reason)exceptions.push(item);else failures.push({...item,error:'unmarked_attribute'});
    }
  }
  return {filename,candidates,references,exceptions,failures};
}
export function compileInterfaceHtml(source,{dictionary=hyText,filename='<html>'}={}) {
  const inventory=inventoryInterfaceHtml(source,{filename}),failures=[...inventory.failures],edits=[];
  for(const reference of inventory.references) {
    let text;
    if(ownString(dictionary,reference.key)===undefined)failures.push({...reference,error:'missing_key'});
    else {
      try {text=uiText(reference.key,undefined,dictionary);}
      catch(error) {failures.push({...reference,error:error.code==='interface_copy_parameters_invalid'?'static_parameters_forbidden':'invalid_copy_template'});}
      if(text!==undefined&&text!==reference.fallback)failures.push({...reference,error:'fallback_drift'});
    }
    if(text!==undefined&&text===reference.fallback&&reference.kind==='text') {
      const {range}=reference;edits.push({start:range.start+range.leading.length,end:range.end-range.trailing.length,text:escapeText(text)});
    } else if(text!==undefined&&text===reference.fallback)edits.push({start:reference.range.valueStart,end:reference.range.valueEnd,text:escapeAttribute(text)});
  }
  if(failures.length) {
    const error=new Error(filename+': interface localization invalid: '+failures.map(f=>f.error+'@'+f.offset).join(', '));
    error.code='interface_localization_invalid';error.failures=failures;throw error;
  }
  let html=source;
  for(const edit of edits.sort((a,b)=>b.start-a.start))html=html.slice(0,edit.start)+edit.text+html.slice(edit.end);
  return {html,references:inventory.references.map(({range,...entry})=>entry),inventory:{candidates:inventory.candidates,exceptions:inventory.exceptions}};
}
