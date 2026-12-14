import {uiText} from './interface-locale.mjs';
import {aiAssistanceTextHy} from './ai-assistance-copy.hy.mjs';

function el(tag,style,...children){
  const node=document.createElement(tag);
  if(style)node.className=style;
  node.append(...children.filter(v=>v!=null));
  return node;
}
function mark(node,id){
  node.dataset.testid='ai-'+id;
  return node;
}
function button(id,label,fn,style='ghost'){
  const node=mark(el('button',style,label),id);
  node.type='button';
  node.addEventListener('click',fn);
  return node;
}
const actions=(...nodes)=>el('div','year-actions',...nodes);
const note=text=>el('p','year-muted',text);
const label=(text,input)=>el('label','',el('span','',text),input);
const disclaimer=()=>el('span','ai-badge',uiText('assist.simulation',undefined,aiAssistanceTextHy));
const title={
  summary:uiText('assist.summary',undefined,aiAssistanceTextHy),
  remediation:uiText('assist.remediate',undefined,aiAssistanceTextHy),
  feedback:uiText('assist.feedback',undefined,aiAssistanceTextHy),
  explanation:uiText('assist.explanation',undefined,aiAssistanceTextHy),
  hint:uiText('assist.hint',undefined,aiAssistanceTextHy),
  author:uiText('assist.author',undefined,aiAssistanceTextHy)
};

// Each panel only owns its own request. A provider outage cannot disable
// the underlying teacher workflow or replace the student's result.
export function assistance({api,current,fields,board}){
  const skills=new Map(board.bank?.map(item=>[item.skillId,item.skill])??[]);
  function panel(){
    const controls=actions(disclaimer());
    const status=el('div','ai-status');
    status.setAttribute('role','status');
    status.setAttribute('aria-live','polite');
    const output=el('div','ai-output');
    const root=mark(el('fieldset','ai-panel',controls,status,output),'panel');
    let busy=false;
    const live=()=>current()&&root.isConnected;
    const message=text=>{status.replaceChildren(note(text))};
    async function send(command,paint){
      if(busy||!live())return;
      busy=root.disabled=true;
      root.setAttribute('aria-busy','true');
      message(uiText('assist.wait',undefined,aiAssistanceTextHy));
      try{
        const result=await api('assistant',{command:{...fields,...command}});
        if(!live())return;
        status.replaceChildren();
        paint(result);
      }catch(e){
        if(!live())return;
        if(e?.status===429){
          message(e.code==='ai_budget_exhausted'?uiText('assist.quota',undefined,aiAssistanceTextHy):
            uiText('assist.later',undefined,aiAssistanceTextHy));
        }else if([401,403,409].includes(e?.status)){
          output.replaceChildren();
          message(uiText('assist.changed',undefined,aiAssistanceTextHy));
        }else if(e?.status===400){
          message(uiText('assist.invalid',undefined,aiAssistanceTextHy));
        }else{
          message(uiText('assist.unavailable',undefined,aiAssistanceTextHy));
          // A response may have been lost after commit. Reuse its receipt.
          status.append(button('retry',uiText('assist.retry',undefined,aiAssistanceTextHy),()=>send(command,paint)));
        }
      }finally{
        busy=root.disabled=false;
        root.removeAttribute('aria-busy');
      }
    }
    function editor(d){
      const card=mark(el('section','ai-draft'),'draft');
      const heading=el('h4','',skills.get(d.skillId)??uiText('assist.idea',undefined,aiAssistanceTextHy));
      const state=d.status==='pending'?uiText('assist.pending',undefined,aiAssistanceTextHy):
        d.status==='kept'?uiText('assist.kept',undefined,aiAssistanceTextHy):uiText('assist.rejected',undefined,aiAssistanceTextHy);
      card.append(heading,el('span','year-tag',state),note(uiText('assist.revision',{number:d.revision},aiAssistanceTextHy)));
      if(d.original!==d.text)card.append(el('details','work-fold',el('summary','',uiText('assist.original',undefined,aiAssistanceTextHy)),el('p','ai-body',d.original)));
      if(d.reason)card.append(note(uiText('assist.lastReason',{reason:d.reason},aiAssistanceTextHy)));
      if(d.status!=='pending'){
        card.append(el('p','ai-body',d.text));
        return card;
      }
      const text=mark(el('textarea'),'text'),reason=mark(el('input'),'reason');
      text.maxLength=1400;
      text.value=d.text;
      text.rows=6;
      reason.maxLength=300;
      reason.type='text';
      function decide(decision){
        const edited=text.value.trim();
        if(!edited||!reason.value.trim()){
          message(uiText('assist.reasonNeeded',undefined,aiAssistanceTextHy));
          (edited?reason:text).focus();
          return;
        }
        if((decision==='edit')===(edited===d.text)){
          message(decision==='edit'?uiText('assist.unchanged',undefined,aiAssistanceTextHy):
            uiText('assist.saveFirst',undefined,aiAssistanceTextHy));
          text.focus();
          return;
        }
        void send({op:'review',draftId:d.id,requestId:crypto.randomUUID(),revision:d.revision,
          decision,text:decision==='edit'?edited:'',reason:reason.value.trim()},data=>{
          const next=editor(data.draft);
          card.replaceWith(next);
          next.tabIndex=-1;
          next.focus();
          message(uiText('assist.stored',undefined,aiAssistanceTextHy));
        });
      }
      card.append(label(uiText('assist.draftText',undefined,aiAssistanceTextHy),text),
        label(uiText('assist.reason',undefined,aiAssistanceTextHy),reason),
        note(uiText('assist.privacy',undefined,aiAssistanceTextHy)),
        actions(button('edit',uiText('assist.edit',undefined,aiAssistanceTextHy),()=>decide('edit')),
          button('keep',uiText('assist.keep',undefined,aiAssistanceTextHy),()=>decide('keep'),''),
          button('reject',uiText('assist.reject',undefined,aiAssistanceTextHy),()=>decide('reject'))));
      return card;
    }
    function add(task,selection=()=>({})){
      controls.append(button(task,title[task],()=>{
        const select=selection();
        output.replaceChildren();
        void send({op:'generate',task,requestId:crypto.randomUUID(),...select},data=>{
          if(data?.simulated!==true||data.task!==task||typeof data.text!=='string')throw Error();
          const response=mark(el('div','ai-response',el('strong','',title[task]),el('p','ai-body',data.text)),'response');
          if(data.draft){
            // The initial text is already editable below. Fold its read-only
            // copy to avoid presenting the same exercise twice.
            response.replaceChildren(el('strong','',uiText('assist.created',undefined,aiAssistanceTextHy)));
            response.append(editor(data.draft));
          }
          output.replaceChildren(response);
          message(uiText('assist.remaining',{count:data.remaining},aiAssistanceTextHy));
          response.tabIndex=-1;
          response.focus();
        });
      }));
    }
    function drafts(offset=0){
      void send({op:'drafts',offset},data=>{
        output.replaceChildren(...data.drafts.map(editor));
        if(!data.drafts.length)output.append(note(uiText('assist.empty',undefined,aiAssistanceTextHy)));
        const nav=actions();
        if(offset)nav.append(button('previous',uiText('assist.prev',undefined,aiAssistanceTextHy),()=>drafts(offset-20)));
        if(data.hasMore)nav.append(button('next',uiText('assist.next',undefined,aiAssistanceTextHy),()=>drafts(offset+20)));
        if(nav.childElementCount)output.append(nav);
      });
    }
    return {root,controls,add,drafts,output,status};
  }
  return {
    overview(){
      const p=panel();
      if(!board.manualOnly)p.add('summary');
      const menu=mark(el('select'),'skill');
      for(const [id,skill] of skills)menu.add(new Option(skill,id));
      if(skills.size){
        p.controls.append(label(uiText('assist.skill',undefined,aiAssistanceTextHy),menu));
        p.add('author',()=>({skillId:menu.value}));
        menu.onchange=()=>{p.output.replaceChildren();p.status.replaceChildren()};
      }
      p.controls.append(button('drafts',uiText('assist.list',undefined,aiAssistanceTextHy),()=>p.drafts()));
      p.controls.after(note(uiText('assist.human',undefined,aiAssistanceTextHy)));
      return p.root;
    },
    remediation(skillId){
      const p=panel();
      p.add('remediation',()=>({skillId}));
      return p.root;
    },
    feedback(planId){
      const p=panel();
      p.add('feedback',()=>({planId}));
      p.controls.after(note(uiText('assist.teacher',undefined,aiAssistanceTextHy)));
      return p.root;
    },
    learner(planId){
      const p=panel();
      p.add('explanation',()=>({planId}));
      p.add('hint',()=>({planId}));
      p.controls.after(note(uiText('assist.score',undefined,aiAssistanceTextHy)));
      return p.root;
    }
  };
}
