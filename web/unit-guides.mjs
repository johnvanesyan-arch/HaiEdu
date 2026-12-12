import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';

// teaching-guide-v1 is an explicit content capability, available in any programme.
export function mountUnitGuides({root,supabase,context,isCurrent=()=>true}){
 let disposed=false,request=0,busy=false;
 const valid=n=>!disposed&&isCurrent()&&n===request;
 root.innerHTML=`<section class="card unit-guides" aria-labelledby="unitGuidesTitle"><div class="unit-guides-heading"><h2 id="unitGuidesTitle">${uiText("learn.workspace.unit-guides.mountUnitGuides.325",undefined,learnerWorkspaceTextHy)}</h2><button type="button" class="secondary" data-guides-refresh>${uiText("learn.workspace.unit-guides.mountUnitGuides.326",undefined,learnerWorkspaceTextHy)}</button></div><p class="subtle">${uiText("learn.workspace.unit-guides.mountUnitGuides.327",undefined,learnerWorkspaceTextHy)}</p><div data-guides-body aria-live="polite"></div></section>`;
 const body=root.querySelector('[data-guides-body]'),refresh=root.querySelector('[data-guides-refresh]');
 async function load(){
  if(disposed||!isCurrent()||busy||document.visibilityState==='hidden')return;
  busy=true;const n=++request;refresh.disabled=true;body.textContent=uiText("learn.workspace.unit-guides.mountUnitGuides.load.328",undefined,learnerWorkspaceTextHy);
  try{
   const {data,error}=await invokeRateAware(supabase,'get-unit-guides',{body:context});
   if(!valid(n))return;
   if(error||data?.guidesVersion!=='unit-guides-v1'||!Array.isArray(data.guides))throw (rateLimitMessage(error) ? error : (Error('unavailable')));
   if(data.availability==='diagnostic_required'){body.textContent=uiText("learn.workspace.unit-guides.mountUnitGuides.load.329",undefined,learnerWorkspaceTextHy);return;}
   if(data.availability==='assessment_active'){body.textContent=uiText("learn.workspace.unit-guides.mountUnitGuides.load.330",undefined,learnerWorkspaceTextHy);return;}
   if(data.availability!=='available'||data.guides.some(g=>g.schemaVersion!=='teaching-guide-v1'))throw Error('unsupported');
   if(!data.guides.length){body.textContent=uiText("learn.workspace.unit-guides.mountUnitGuides.load.331",undefined,learnerWorkspaceTextHy);return;}
   body.innerHTML='<ol class="unit-guide-list">'+data.guides.map(g=>`<li><details class="unit-guide" data-guide-id="${esc(g.id)}"><summary><span lang="${esc(g.locale)}">${esc(g.title)}</span></summary><div class="unit-guide-content"><p lang="${esc(g.locale)}">${esc(g.text)}</p><h3>${uiText("learn.workspace.unit-guides.mountUnitGuides.load.332",undefined,learnerWorkspaceTextHy)}</h3><p lang="${esc(g.locale)}">${esc(g.workedExample)}</p></div></details></li>`).join('')+'</ol>';
  }catch(rateError){if(valid(n))body.textContent=(rateLimitMessage(rateError) ?? (uiText("learn.workspace.unit-guides.mountUnitGuides.load.333",undefined,learnerWorkspaceTextHy)));}
  finally{if(valid(n)){busy=false;refresh.disabled=false;}}
 }
 function hide(){++request;busy=false;body.replaceChildren();refresh.disabled=false;}
 function visibility(){if(document.visibilityState==='hidden')hide();else load();}
 refresh.addEventListener('click',load);window.addEventListener('focus',load);document.addEventListener('visibilitychange',visibility);
 load();
 return()=>{disposed=true;++request;refresh.removeEventListener('click',load);window.removeEventListener('focus',load);document.removeEventListener('visibilitychange',visibility);root.replaceChildren();};
}
