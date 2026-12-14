// Local-only student shell. Only display lesson labels. Never serialize the bank.
import {escapeHtml as esc} from '../../web/text-safety.mjs';
import {subjectArtwork} from '../../web/subject-visuals.mjs';

export function launcher(courses, tokens){
  const links=courses.map(({slug,name,title,href})=>
    `<a href="${esc(href)}" data-course="${esc(slug)}">
      ${subjectArtwork(slug==='algebra'?'mathematics':slug)}
      <strong>${esc(name)}</strong><span>${esc(title)}</span>
      <b>Բացել <span aria-hidden="true">→</span></b>
    </a>`).join('');
  return `<!doctype html>
<html lang="hy"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>7-րդ դասարան · Փորձնական դասընթացներ — HaiEdu</title>
  <link rel="icon" href="/assets/haiedu-icon.svg">
  <link rel="stylesheet" href="${esc(tokens)}">
  <style>
    body{margin:0;background:var(--forest-canvas);color:var(--forest-ink);font:1rem/1.65 "Noto Sans Armenian",sans-serif;overflow-wrap:anywhere}
    main{max-width:52rem;margin:auto;padding:clamp(1rem,5vw,4rem)}
    header,nav{display:flex;flex-wrap:wrap;gap:1rem}
    header{justify-content:space-between;align-items:center;color:var(--forest-muted)}
    header img{width:8rem;max-width:100%}
    h1{font-size:clamp(1.65rem,5vw,2.25rem);line-height:1.35;margin:1.25em 0 .25em}
    nav{margin:1.5rem 0}
    a{flex:1 1 17rem;display:flex;flex-direction:column;padding:clamp(.9rem,3vw,1.75rem);min-width:0;background:white;color:inherit;border:1px solid var(--forest-divider);border-radius:1.25rem;text-decoration:none}
    a:hover{border-color:var(--forest-control)}
    a:focus-visible{outline:3px solid var(--forest-focus);outline-offset:3px}
    a svg{width:8rem;max-width:100%;color:var(--forest-accent)}
    strong{font-size:1.4rem;margin:.5rem 0 .2rem}
    b{margin-top:auto;padding-top:1rem;color:var(--forest-accent);text-decoration:underline;text-underline-offset:.22em}
    aside{background:var(--forest-hero);border-radius:1rem;padding:1rem 1.3rem}
    aside p{margin:.3rem 0}
    @media (max-width:30rem){
      main{padding:4vw}
      a,aside{padding:4vw}
      h1{font-size:1.35rem}
      strong{font-size:1.18rem}
    }
  </style>
</head><body><main>
  <header><img src="/assets/haiedu-primary.svg" alt="HaiEdu"><span>7-րդ դասարան · Տեղային փորձարկում</span></header>
  <h1>Ընտրեք առարկան</h1>
  <p>Սկսեք ախտորոշիչից, ապա վարժվեք։ Երբ բոլոր պարտադիր հմտությունների դիմաց նշվի «Պատրաստ է», անցեք յուրացման ստուգումը։ Հաջորդ փորձից առաջ ավարտեք գլխի կրկնությունը։</p>
  <nav aria-label="Փորձնական դասընթացներ">${links}</nav>
  <aside><p>Հարցերն ու գնահատման կանոնները փորձնական են։ Արդյունքները դպրոց չեն ուղարկվում։</p>
  <p>Բոլորը նույն փորձնական աշակերտի անունից են աշխատում։ Ծրագիրը դադարեցնելիս արդյունքները կջնջվեն։</p></aside>
</main></body></html>`;
}

// This runs before the compiled course modules. All learning calls use the same
// temporary learner. No SDK sign-in, hosted URL or browser credential is needed.
export function connectPreview(actorId){
  const session={user:{id:actorId}};
  window.__haieduSupabaseClient={
    auth:{
      getSession:async()=>({data:{session}}),
      getUser:async()=>({data:{user:session.user}}),
      onAuthStateChange(fn){
        queueMicrotask(()=>fn('INITIAL_SESSION',session));
        return {data:{subscription:{unsubscribe(){}}}};
      }
    },
    functions:{async invoke(name,{body}){
      const response=await fetch('/_learning/'+name,{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
      });
      const data=await response.clone().json();
      return response.ok?{data,response}:{data,error:{...data,status:response.status,context:response},response};
    }}
  };
}

export function courseShell(html,present=false){
  const label=present?'<a href="/">← Վերադառնալ ցուցադրությանը</a>':'Տեղային փորձարկում · Փորձնական գնահատում';
  return html.replace('</head>',`<script src="/preview.js"></script>
    <style>
      body[data-student-page] :is(.amp-nav-utility,.student-account-link,.course-tabs-more,
        #courseCurriculumWork,#coursePreviousHistory,a[href*="view=work"],a[href*="materials.html"],a[href*="privacy.html"]) {display:none!important}
      #localPreview{margin:0 0 .75rem;color:var(--forest-hero-ink);font-weight:650;overflow-wrap:anywhere}
    </style></head>`)
    .replace('<header class="topbar">','<p id="localPreview">'+label+'</p><header class="topbar">');
}
