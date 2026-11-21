import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {isSafeHttpsUrl} from './text-safety.mjs';
import {studentMaterialCard,previewExplanation} from './resource-learner-view.mjs';
import {mountTeacherResourceAssignments} from './resource-assignments.mjs';

// Assignment selection only. Editing/publication stays in the existing library.
export function mountTeacherMaterialChoice({root,client,actorId,context,isCurrent=()=>true,onClose=()=>{}}){
 const ctx=Object.freeze(Object.fromEntries(['assignmentId','curriculumReleaseId','unitId'].map(k=>[k,context?.[k]])));
 const available=Boolean(actorId)&&Object.values(ctx).every(Boolean)&&context?.isActive!==false&&!context?.readOnly;
 let alive=true,invalid=false,epoch=0,busy=false,rows=[],delivery=null,dialog=null;
 let pages={teacher:{offset:0,more:true},platform:{offset:0,more:true}};
 const urls=new Set(),$=s=>root.querySelector(s),current=()=>alive&&!invalid&&isCurrent()&&root.isConnected;
 const status=(text,bad=false)=>{if(current()){const el=$('[data-material-status]');el.textContent=text;el.classList.toggle('bad',bad);}};
 function clearPreview(){dialog?.remove();dialog=null;for(const url of urls)URL.revokeObjectURL(url);urls.clear();}
 function invalidate(){if(!current())return;invalid=true;epoch++;clearPreview();delivery?.dispose();delivery=null;root.removeAttribute('aria-busy');root.innerHTML='<p role="status">Հաշիվը փոխվել է։ Նորից բացեք ձեր աշխատանքային էջը։</p>';}
 async function identity(ticket){if(!current()||ticket!==epoch)throw Error('stale');const session=await client.auth.getSession();if(!current()||ticket!==epoch)throw Error('stale');if(session.data?.session?.user?.id!==actorId){invalidate();throw Error('stale');}}
 async function request(service,action,payload,ticket){
  await identity(ticket);
  const r=await invokeRateAware(client,service,{body:{action,context:ctx,payload}});
  await identity(ticket);
  if(r.error||r.data?.error){if(rateLimitMessage(r.error))throw r.error;let code=r.data?.error;try{code||=(await r.error.context?.json())?.error;}catch{}throw Error(code??'material_unavailable');}
  return r.data;
 }
 const denied=e=>['resource_forbidden','assignment_forbidden','unauthorized','account_or_session_inactive'].includes(e.message);
 function failure(e){if(!current()||e.message==='stale')return;if(denied(e)){rows=[];$('[data-material-list]').replaceChildren();$('[data-material-more]').hidden=true;}status(rateLimitMessage(e)??(denied(e)?'Այս դասարանի հասանելիությունն ավարտվել է։ Նորից ընտրեք հասանելի դասարան։':'Նյութերը չբեռնվեցին։ Փորձեք թարմացնել ցանկը։'),true);}
 function lock(){if(!current())return;$('[data-material-list]').setAttribute('aria-busy',String(busy));for(const button of root.querySelectorAll('[data-material-catalog] button'))button.disabled=busy;}
 function draw(){
  $('[data-material-list]').innerHTML=rows.map(m=>`<article class="card teacher-material-card"><h3 lang="${esc(m.definition.locale)}">${esc(m.definition.title)}</h3><p>${m.provider==='teacher'?'Ուսուցչից':'Հարթակից'} · ${m.definition.format==='pdf'?'PDF':'Հղում'} · v${esc(m.version)}</p><p lang="${esc(m.definition.locale)}">${esc(m.definition.goal||m.definition.description)}</p><div class="wa-actions"><button type="button" class="secondary" data-material-preview="${esc(m.id)}">Աշակերտի տեսքի նախադիտում</button><button type="button" data-material-select="${esc(m.id)}">Ընտրել ստացողներին</button></div></article>`).join('')||'<p>Այս բաժնում հրապարակված նյութ չկա։</p>';
  $('[data-material-more]').hidden=!Object.values(pages).some(p=>p.more);
 }
 async function load(more=false){
  if(!current()||!available||busy||delivery)return;
  const ticket=++epoch;busy=true;clearPreview();status('Նյութերը բեռնվում են…');lock();
  try{
   const before=more?pages:{teacher:{offset:0,more:true},platform:{offset:0,more:true}};
   const parts=await Promise.all(Object.entries(before).filter(([,page])=>page.more).map(async([kind,page])=>{
    const data=await request(kind==='teacher'?'manage-supplementary-resources':'manage-resource-assignments',kind==='teacher'?'list':'catalog',{offset:page.offset},ticket);
    if(!Array.isArray(data?.materials)||typeof data.hasMore!=='boolean')throw Error('material_unavailable');
    const next=data.nextOffset??page.offset+data.materials.length;
    if(data.hasMore&&(!Number.isSafeInteger(next)||next<=page.offset))throw Error('material_unavailable');
    return {kind,items:data.materials.filter(m=>m.status==='published'&&(kind==='platform'||m.qa?.passed&&m.qa.fingerprint===m.fingerprint)),page:{offset:next,more:data.hasMore}};
   }));
   if(!current()||ticket!==epoch)return;
   const updated={...before};for(const part of parts)updated[part.kind]=part.page;pages=updated;
   rows=[...new Map([...(more?rows:[]),...parts.flatMap(p=>p.items)].map(m=>[m.id,m])).values()];draw();status('');
  }catch(e){if(current()&&ticket===epoch)failure(e);}
  finally{if(current()&&ticket===epoch){busy=false;lock();}}
 }
 async function preview(id,trigger){
  if(!current()||busy||delivery)return;const ticket=++epoch;busy=true;clearPreview();lock();
  try{
   // This existing read rechecks publication, QA and the exact writable context.
   // It does not create an assignment or acquire platform editorial permission.
   const data=await request('manage-resource-assignments','preview',{materialId:id},ticket),material=data.material;
   if(!material||material.id!==id||material.status!=='published')throw Error('material_unavailable');
   if(!current()||ticket!==epoch)return;
   const modal=document.createElement('dialog');dialog=modal;modal.className='resource-dialog learner-preview-dialog';modal.setAttribute('aria-labelledby','teacherMaterialPreviewTitle');
   modal.innerHTML=`<h2 id="teacherMaterialPreviewTitle" tabindex="-1">Աշակերտի տեսքի նախադիտում</h2><p>${esc(previewExplanation)}</p>${studentMaterialCard(material,{preview:true})}${material.provider==='teacher'?`<button type="button" class="ghost" data-material-file>${material.definition.format==='pdf'?'Ներբեռնել ստուգման համար':'Ստուգել հղումը'}</button>`:''}<p data-material-preview-status role="status"></p><button type="button" data-material-preview-close>Փակել նախադիտումը</button>`;
   const close=()=>{modal.remove();if(dialog===modal)dialog=null;if(current()&&ticket===epoch&&trigger.isConnected)trigger.focus();};
   modal.addEventListener('close',close,{once:true});modal.querySelector('[data-material-preview-close]').addEventListener('click',()=>modal.close());
   modal.querySelector('[data-material-file]')?.addEventListener('click',async e=>{
    const button=e.currentTarget;button.disabled=true;
    try{
     const result=await request('manage-supplementary-resources','open',{id},ticket);
     if(!current()||ticket!==epoch||dialog!==modal)return;
     if(result instanceof Blob){const url=URL.createObjectURL(result);urls.add(url);const a=document.createElement('a');a.href=url;a.download='haiedu-material-'+id+'.pdf';root.append(a);a.click();a.remove();setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},1000);}
     else{if(!isSafeHttpsUrl(result?.url))throw Error('material_unavailable');const link=document.createElement('a');link.href=result.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Բացել արտաքին կայքը';modal.querySelector('[data-material-preview-status]').replaceChildren(link);}
    }catch(error){if(current()&&dialog===modal)modal.querySelector('[data-material-preview-status]').textContent=rateLimitMessage(error)??'Նյութը հիմա հասանելի չէ։ Փորձեք թարմացնել ցանկը։';}
    finally{if(button.isConnected)button.disabled=false;}
   });
   root.append(modal);modal.showModal();modal.querySelector('h2').focus();status('');
  }catch(e){if(current()&&ticket===epoch)failure(e);}
  finally{if(current()&&ticket===epoch){busy=false;lock();}}
 }
 function choose(id){
  if(!current()||busy||delivery||!rows.some(m=>m.id===id))return;
  const ticket=++epoch;clearPreview();$('[data-material-catalog]').hidden=true;$('[data-material-assignment]').hidden=false;
  delivery=mountTeacherResourceAssignments({root:$('[data-material-assignment]'),client,actorId,context:{...context,...ctx},materialId:id,isCurrent:()=>current()&&ticket===epoch,onClose:()=>{
   if(!current())return;delivery?.dispose();delivery=null;epoch++;$('[data-material-assignment]').hidden=true;$('[data-material-catalog]').hidden=false;void load();
  }});
 }
 const canLeave=()=>!current()||delivery?.canLeave?.()!==false;
 const hasUnsaved=()=>current()&&Boolean(delivery?.hasUnsaved?.()||delivery?.isBusy?.());
 root.classList.add('teacher-material-choice');
 root.innerHTML='<section class="card" data-material-catalog><div class="wa-heading"><h2>Ընտրեք նյութը</h2><button type="button" class="ghost" data-material-close>Վերադառնալ ընտրությանը</button></div><p data-material-status role="status" aria-live="polite"></p><div data-material-list aria-busy="true"></div><div class="wa-actions"><button type="button" class="ghost" data-material-more hidden>Բեռնել ավելին</button><button type="button" class="ghost" data-material-refresh>Թարմացնել</button></div></section><section data-material-assignment hidden></section>';
 const click=e=>{const button=e.target.closest('button');if(!button||!current())return;if(button.hasAttribute('data-material-close')){if(canLeave())onClose();}else if(button.hasAttribute('data-material-refresh'))void load();else if(button.hasAttribute('data-material-more'))void load(true);else if(button.dataset.materialPreview)void preview(button.dataset.materialPreview,button);else if(button.dataset.materialSelect)choose(button.dataset.materialSelect);};
 const unload=e=>{if(hasUnsaved()){e.preventDefault();e.returnValue='';}};
 const subscription=client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||session?.user?.id!==actorId)invalidate();});
 root.addEventListener('click',click);window.addEventListener('beforeunload',unload);
 if(!actorId||Object.values(ctx).some(v=>!v)){$('[data-material-list]').setAttribute('aria-busy','false');status('Այս գործիքը հասանելի է դպրոցի դասարանի համար։');$('[data-material-refresh]').disabled=true;}
 else if(context.isActive===false||context.readOnly){$('[data-material-list]').setAttribute('aria-busy','false');status('Այս համատեքստը հասանելի է միայն դիտման համար։ Նոր աշխատանք հանձնարարելու համար ընտրեք ընթացիկ դասարանն ու բաժինը։');$('[data-material-refresh]').disabled=true;}
 else void load();
 return{canLeave,hasUnsaved,dispose(){if(!alive)return;alive=false;epoch++;clearPreview();delivery?.dispose();delivery=null;subscription.data.subscription.unsubscribe();root.removeEventListener('click',click);window.removeEventListener('beforeunload',unload);root.removeAttribute('aria-busy');root.replaceChildren();}};
}
