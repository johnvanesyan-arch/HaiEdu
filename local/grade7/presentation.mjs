// A local presenter can move between the same student's two lessons and
// purpose-built readouts from the normal teacher and school analytics readers.
// Keep these readouts out of the public application and the blank classroom.
import {escapeHtml as esc} from '../../web/text-safety.mjs';
import {subjectArtwork} from '../../web/subject-visuals.mjs';

const pages=[
  ['/', 'Աշակերտ', 'Շարունակեք աշխատանքը'],
  ['/teacher-summary', 'Ուսուցիչ', 'Ո՞ր հմտությունը կրկնել'],
  ['/school-summary', 'Դպրոց', 'Դպրոցի ամփոփ պատկերը'],
];
const style=`
*{box-sizing:border-box}
body{margin:0;color:var(--forest-ink);background:var(--forest-canvas);font:1rem/1.6 "Noto Sans Armenian",sans-serif;overflow-wrap:anywhere}
main{width:min(100% - 8vw,62rem);margin:clamp(1rem,5vh,3.5rem) auto}
header,nav,.line{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}
header img{width:8.5rem}
header span,footer,.subtitle{color:var(--forest-muted)}
nav{margin-top:2rem;justify-content:flex-start;gap:.3rem 1.75rem;border-bottom:1px solid var(--forest-control)}
nav a{font-weight:650;padding:.65rem 0;color:var(--forest-muted);text-decoration:none;border-bottom:4px solid transparent}
nav a[aria-current]{color:var(--forest-accent);border-color:currentColor}
a:focus-visible,summary:focus-visible{outline:3px solid var(--forest-focus);outline-offset:4px}
nav a:hover,summary:hover{text-decoration:underline}
h1,h2{line-height:1.36}
h1{margin:1em 0 .45em;font-size:clamp(1.65rem,4vw,2.35rem)}
h2{margin:0;font-size:1.32rem}
p{margin:0}
section{margin:1.5rem 0;display:grid;gap:1.15rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr));align-items:start}
article{min-width:0;background:var(--forest-surface);border:1px solid var(--forest-divider);border-radius:1.15rem;padding:clamp(.875rem,3vw,1.75rem)}
article>p{margin-top:.4rem}
.lesson{display:flex;flex-direction:column;align-self:stretch}
.lesson svg{width:min(10rem,100%);color:var(--forest-accent);margin-bottom:1rem}
.lesson .subtitle{margin-bottom:1.4rem}
.lesson .progress{margin-top:auto}
.open{display:block;text-align:center;background:var(--forest-accent);color:white;text-decoration:none;border-radius:.7rem;font-weight:600;padding:.65rem 1rem;margin-top:1rem}
.open:hover{background:var(--forest-hover)}
.score{font-size:1.9rem;line-height:1.3;font-weight:750}
.line{margin-top:1.15rem}
.review{color:var(--forest-attention)}
.passed{color:var(--forest-success)}
details{margin-top:1rem;padding-top:.8rem;border-top:1px solid var(--forest-divider)}
summary{cursor:pointer;color:var(--forest-accent);font-weight:650}
dl{margin:0}
dl>div{display:flex;align-items:baseline;gap:.8rem;justify-content:space-between;padding:.7rem 0;border-bottom:1px solid var(--forest-divider)}
dl>div:last-child{border:none}
dd{font-weight:700;margin:0;white-space:nowrap;font-variant-numeric:tabular-nums}
.result{background:var(--forest-hero);align-self:stretch}
.result .score{font-size:clamp(2.3rem,7vw,4.5rem);margin-block:.1em}
footer{margin-top:1rem}
@media(max-width:32rem){
  main{margin-top:1rem}
  header{gap:.4rem}
  header img{width:6.5rem}
  nav{gap:0 1rem;margin-top:1rem}
  .lesson svg{width:7rem;margin-bottom:.5rem}
  .line{gap:.25rem 1rem}
  dl>div{flex-wrap:wrap;gap:.25rem .75rem}
}
`;

const resumeLabels=new Map([
  ['chapter_review',['Գլխի կրկնություն','Շարունակել կրկնությունը']],
  ['mastery_check',['Յուրացման ստուգում','Շարունակել ստուգումը']],
  ['practice',['Վարժանք','Շարունակել վարժանքը']],
  ['diagnostic',['Սկզբնական ստուգում','Շարունակել ստուգումը']],
]);

function student(courses,rows){
  return `<p>Ընտրեք դասընթացը։ Արդյունքները կարող եք դիտել նաև ուսուցչի և դպրոցի էջերում։</p>
  <section aria-label="Դասընթացներ">${rows.map(row=>{
    const {slug,name,title,active,passed}=row;
    const course=courses.find(c=>c.slug===slug);
    const resume=resumeLabels.get(active?.mode);
    const href=resume?course.href+'&action='+active.mode:course.href;
    const message=resume
      ?resume[0]+' · '+active.answered+'/'+active.total+' պատասխան'
      :!active&&passed?'Ստուգարքն անցած է':'Բացեք դասընթացը՝ հաջորդ քայլն ընտրելու համար։';
    const button=resume?resume[1]:'Բացել դասընթացը';
    return `<article class="lesson" data-course="${esc(slug)}">
      ${subjectArtwork(slug==='algebra'?'mathematics':slug)}
      <h2>${esc(name)}</h2><p class="subtitle">${esc(title)}</p>
      <p class="progress">${esc(message)}</p><a class="open" href="${esc(href)}">${button}</a>
    </article>`;
  }).join('')}</section>`;
}

function teacher(rows){
  return `<p>Վերջին ավարտված ստուգարքի արդյունքները։ Անհրաժեշտ է հավաքել առնվազն 75% և յուրաքանչյուր պարտադիր հմտության համար տալ գոնե մեկ ճիշտ պատասխան։</p>
    <section aria-label="Արդյունքներն ըստ առարկայի">${rows.map(row=>{
      const gaps=row.groups.filter(g=>g.correct===0).map(g=>esc(g.label)+' ('+g.correct+'/'+g.total+')');
      return `<article data-course="${esc(row.slug)}">
        <h2>${esc(row.name)}</h2>
        <p class="subtitle">Ավարտված փորձեր՝ ${row.attempts}</p>
        <div class="line"><strong class="score">${row.correct}/${row.total}</strong>
          <strong class="${row.passed?'passed':'review'}">${row.percent}% · ${row.passed?'Անցել է':'Չի անցել'}</strong></div>
        <p>${gaps.length?'Կրկնել՝ '+gaps.join('։ '):row.passed?'Բոլոր պարտադիր հմտությունների համար նվազագույն պահանջը կատարված է։':'Ընդհանուր միավորը բավարար չէ։'}</p>
        <details><summary>Բոլոր հմտությունները</summary><dl>${row.groups.map(g=>
          `<div><dt>${esc(g.label)}</dt><dd>${g.correct}/${g.total}</dd></div>`).join('')}</dl></details>
      </article>`;
    }).join('')}</section>`;
}

function school(s){
  return `<p>Մեկ պայմանական աշակերտի արդյունքներն ամփոփված են ըստ առարկայի։ Նույն առարկայի կրկնակի փորձերը հաշվվում են մեկ անգամ։</p>
    <section aria-label="Դպրոցի ցուցանիշներ">
      <article class="result"><h2>Հաջողությամբ հանձնած ստուգարքներ</h2>
        <p class="score">${s.passedContexts}/${s.attemptedContexts}</p>
        <p>Անցած ստուգարքների բաժինը՝ ${s.passRate}%</p></article>
      <article><dl>
        <div><dt>Աշակերտներ</dt><dd>${s.students}</dd></div>
        <div><dt>Ստուգարք ունեցող առարկաներ</dt><dd>${s.attemptedContexts}</dd></div>
        <div><dt>Ավարտված կրկնություններ</dt><dd>${s.completedReviews}</dd></div>
        <div><dt>Դրանցից պարտադիր</dt><dd>${s.qualifyingReviews}</dd></div>
      </dl></article>
    </section>`;
}

export function presentationPage(path,courses,report,tokens){
  const [,role,title]=pages.find(([url])=>url===path);
  const content=path==='/'?student(courses,report.teacher):
    path==='/teacher-summary'?teacher(report.teacher):school(report.school);
  return `<!doctype html><html lang="hy"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${role} · HaiEdu</title>
    <link rel="icon" href="/assets/haiedu-icon.svg">
    <link rel="stylesheet" href="${esc(tokens)}"><style>${style}</style>
    </head><body><main>
      <header><img src="/assets/haiedu-primary.svg" alt="HaiEdu"><span>7-րդ դասարան · Տեղային ցուցադրություն</span></header>
      <nav aria-label="Դիտել որպես">${pages.map(([url,label])=>
        `<a href="${url}"${url===path?' aria-current="page"':''}>${label}</a>`).join('')}</nav>
      <h1>${title}</h1>${content}
      <footer>Օրինակները և գնահատման կանոնները փորձնական են։ Տվյալները դպրոց չեն ուղարկվում։</footer>
    </main></body></html>`;
}
