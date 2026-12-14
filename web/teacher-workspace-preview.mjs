import {uiText} from './interface-locale.mjs';
import {teacherPreviewTextHy} from './teacher-preview-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import { installNavigationFocus } from './navigation-focus.mjs';
installNavigationFocus();

import {subjectArtwork} from './subject-visuals.mjs';

// A deliberately local, synthetic specimen. No auth, storage, analytics or API calls.
const classes = [
  {id:'english',code:'english',name:uiText('teacherPreview.teacher-workspace-preview.classes.001', undefined, teacherPreviewTextHy),school:uiText('teacherPreview.teacher-workspace-preview.classes.002', undefined, teacherPreviewTextHy),unit:uiText('teacherPreview.teacher-workspace-preview.classes.003', undefined, teacherPreviewTextHy),work:[{id:'a',name:uiText('teacherPreview.teacher-workspace-preview.classes.004', undefined, teacherPreviewTextHy),prompt:'Describe a friend and their personal style.',response:'My friend is thoughtful and friendly. She likes comfortable clothes. She usually wears jeans and a green jacket.'},{id:'b',name:uiText('teacherPreview.teacher-workspace-preview.classes.005', undefined, teacherPreviewTextHy),prompt:'Describe a friend and their personal style.',response:'My friend likes bright clothes. He is kind and helps our classmates. We have different styles but enjoy working together.'}]},
  {id:'physics',code:'physics',name:uiText('teacherPreview.teacher-workspace-preview.classes.006', undefined, teacherPreviewTextHy),school:uiText('teacherPreview.teacher-workspace-preview.classes.002', undefined, teacherPreviewTextHy),unit:uiText('teacherPreview.teacher-workspace-preview.classes.007', undefined, teacherPreviewTextHy),work:[{id:'c',name:uiText('teacherPreview.teacher-workspace-preview.classes.008', undefined, teacherPreviewTextHy),prompt:uiText('teacherPreview.teacher-workspace-preview.classes.009', undefined, teacherPreviewTextHy),response:uiText('teacherPreview.teacher-workspace-preview.classes.010', undefined, teacherPreviewTextHy)}]},
  {id:'math',code:'mathematics',name:uiText('teacherPreview.teacher-workspace-preview.classes.011', undefined, teacherPreviewTextHy),school:uiText('teacherPreview.teacher-workspace-preview.classes.002', undefined, teacherPreviewTextHy),unit:uiText('teacherPreview.teacher-workspace-preview.classes.012', undefined, teacherPreviewTextHy),work:[]},
];
const root = document.getElementById('previewContent');
const title = document.getElementById('previewTitle');
const message = document.getElementById('previewMessage');
const scenario = document.getElementById('previewScenario');
const reviewed = new Set();
let selected = classes[0];
let itemId = selected.work[0]?.id;
const labels = {home:uiText('teacherPreview.teacher-workspace-preview.labels.013', undefined, teacherPreviewTextHy),classes:uiText('teacherPreview.teacher-workspace-preview.labels.014', undefined, teacherPreviewTextHy),review:uiText('teacherPreview.teacher-workspace-preview.labels.015', undefined, teacherPreviewTextHy)};
const view = () => Object.hasOwn(labels,location.hash.slice(1)) ? location.hash.slice(1) : 'home';
const pending = () => selected.work.filter(item=>!reviewed.has(item.id));
const classCard = cls => `<article class="card preview-class-card">${subjectArtwork(cls.code)}<h3>${cls.name}</h3><p class="subtle">${cls.school} ${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.classCard.016', undefined, teacherPreviewTextHy))}</p><p>${cls.unit}</p><div class="preview-actions"><button type="button" class="ghost" data-preview-class="${cls.id}">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.classCard.017', undefined, teacherPreviewTextHy))}</button></div></article>`;

function render() {
  const current = view();
  message.textContent='';
  title.textContent = current==='home' ? uiText('teacherPreview.teacher-workspace-preview.render.018', undefined, teacherPreviewTextHy) : labels[current];
  document.getElementById('previewCrumb').textContent=labels[current];
  document.getElementById('previewSubtitle').textContent=current==='review' ? uiText('teacherPreview.teacher-workspace-preview.render.019', {name: String(selected.name), unit: String(selected.unit)}, teacherPreviewTextHy) : uiText('teacherPreview.teacher-workspace-preview.render.020', undefined, teacherPreviewTextHy);
  document.querySelectorAll('[data-preview-view]').forEach(a=>a.toggleAttribute('aria-current',false));
  document.querySelector(`[data-preview-view="${current}"]`).setAttribute('aria-current','page');
  root.removeAttribute('aria-busy');
  if(scenario.value==='loading') {
    root.setAttribute('aria-busy','true');
    root.innerHTML=`<section class="card preview-state" role="status"><h2>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.021', undefined, teacherPreviewTextHy))}</h2><p>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.022', undefined, teacherPreviewTextHy))}</p><div class="preview-skeleton" aria-hidden="true"></div></section>`;
  } else if(scenario.value==='error') {
    root.innerHTML=`<section class="card preview-state" role="alert"><span class="staff-status" data-state="error">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.023', undefined, teacherPreviewTextHy))}</span><h2>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.024', undefined, teacherPreviewTextHy))}</h2><p>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.025', undefined, teacherPreviewTextHy))}</p><button type="button" data-preview-retry>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.026', undefined, teacherPreviewTextHy))}</button></section>`;
  } else if(scenario.value==='empty') {
    root.innerHTML=`<section class="card preview-state"><h2>${current==='review'?uiText('teacherPreview.teacher-workspace-preview.render.027', undefined, teacherPreviewTextHy):uiText('teacherPreview.teacher-workspace-preview.render.028', undefined, teacherPreviewTextHy)}</h2><p>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.029', undefined, teacherPreviewTextHy))}</p><button type="button" class="ghost" data-preview-retry>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.030', undefined, teacherPreviewTextHy))}</button></section>`;
  } else if(scenario.value==='archived') {
    root.innerHTML=`<section class="card preview-archive"><h2>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.031', undefined, teacherPreviewTextHy))}</h2><p class="subtle">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.032', undefined, teacherPreviewTextHy))}</p><details><summary>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.033', undefined, teacherPreviewTextHy))}</summary><div class="preview-class-grid">${classes.slice(0,2).map(cls=>`<article class="card preview-class-card">${subjectArtwork(cls.code)}<h3>${cls.name}</h3><span class="staff-status">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.034', undefined, teacherPreviewTextHy))}</span><p>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.035', undefined, teacherPreviewTextHy))}</p></article>`).join('')}</div></details></section>`;
  } else if(current==='classes') {
    root.innerHTML=`<section aria-label="${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.036', undefined, teacherPreviewTextHy))}"><div class="preview-class-grid">${classes.map(classCard).join('')}</div></section>`;
  } else if(current==='home') {
    root.innerHTML=`<section class="preview-hero"><div><span class="staff-status">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.037', undefined, teacherPreviewTextHy))}</span><h2>${selected.name}</h2><p>${selected.unit}</p><p>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.038', undefined, teacherPreviewTextHy))} ${pending().length} ${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.039', undefined, teacherPreviewTextHy))}</p><div class="preview-actions"><a class="button-link" href="#review">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.040', undefined, teacherPreviewTextHy))}</a><a class="button-link ghost" href="#classes">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.render.041', undefined, teacherPreviewTextHy))}</a></div></div>${subjectArtwork(selected.code)}</section><h2>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.labels.014', undefined, teacherPreviewTextHy))}</h2><div class="preview-class-grid">${classes.map(classCard).join('')}</div>`;
  } else renderReview();
}

function renderReview() {
  const queue=pending();
  const item=queue.find(row=>row.id===itemId)||queue[0];
  itemId=item?.id;
  root.innerHTML=`<p class="preview-context"><span class="staff-status" data-state="pending">${queue.length} ${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.042', undefined, teacherPreviewTextHy))}</span> <a href="#classes">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.043', undefined, teacherPreviewTextHy))}</a></p><div class="preview-review-layout"><section class="card preview-queue"><h2>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.044', undefined, teacherPreviewTextHy))}</h2><p class="subtle">${selected.name} · ${selected.unit}</p><div class="preview-queue-list">${queue.map(row=>`<button type="button" class="ghost" data-preview-item="${row.id}" aria-pressed="${row.id===itemId}">${row.name} ${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.045', undefined, teacherPreviewTextHy))}</button>`).join('')||`<p>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.046', undefined, teacherPreviewTextHy))}</p>`}</div></section><section class="card preview-response">${item?`<span class="staff-status" data-state="pending">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.047', undefined, teacherPreviewTextHy))}</span><h2>${item.name} ${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.048', undefined, teacherPreviewTextHy))}</h2><p>${item.prompt}</p><blockquote lang="${selected.code==='english'?'en':'hy'}">${item.response}</blockquote><details open><summary>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.049', undefined, teacherPreviewTextHy))}</summary><ul><li>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.050', undefined, teacherPreviewTextHy))}</li><li>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.051', undefined, teacherPreviewTextHy))}</li><li>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.052', undefined, teacherPreviewTextHy))}</li></ul><p class="subtle">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.053', undefined, teacherPreviewTextHy))}</p></details><form id="previewFeedbackForm"><label for="previewFeedback">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.054', undefined, teacherPreviewTextHy))}<textarea id="previewFeedback" required maxlength="2000" placeholder="${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.055', undefined, teacherPreviewTextHy))}"></textarea></label><p id="previewDraftState" class="subtle">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.056', undefined, teacherPreviewTextHy))}</p><button type="submit">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.057', undefined, teacherPreviewTextHy))}</button></form>`:`<span class="staff-status" data-state="ready">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.058', undefined, teacherPreviewTextHy))}</span><h2>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.059', undefined, teacherPreviewTextHy))}</h2><p>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.060', undefined, teacherPreviewTextHy))}</p><div class="preview-actions"><a class="button-link ghost" href="#classes">${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.061', undefined, teacherPreviewTextHy))}</a><button class="ghost" type="button" data-preview-reset>${escapeCopy(uiText('teacherPreview.teacher-workspace-preview.renderReview.062', undefined, teacherPreviewTextHy))}</button></div>`}</section></div>`;
}

root.addEventListener('click', event=>{
  const button=event.target.closest('button');
  if(!button) return;
  if(button.hasAttribute('data-preview-retry')) {scenario.value='ready';render();}
  if(button.hasAttribute('data-preview-reset')) {reviewed.clear();render();}
  if(button.dataset.previewClass) {
    selected=classes.find(cls=>cls.id===button.dataset.previewClass);itemId=selected.work[0]?.id;
    // A changed hash owns the render through hashchange. Rendering immediately
    // as well would replace a just-filled feedback form on that queued event.
    if(view()==='review')render();else location.hash='review';
  }
  if(button.dataset.previewItem) {itemId=button.dataset.previewItem;render();document.getElementById('previewFeedback')?.focus();}
});
root.addEventListener('input',event=>{
  if(event.target.id==='previewFeedback') document.getElementById('previewDraftState').textContent=uiText('teacherPreview.teacher-workspace-preview.view.063', undefined, teacherPreviewTextHy);
});
root.addEventListener('submit',event=>{
  if(event.target.id!=='previewFeedbackForm')return;
  event.preventDefault();
  if(!itemId||reviewed.has(itemId))return;
  reviewed.add(itemId);
  render();
  message.textContent=uiText('teacherPreview.teacher-workspace-preview.view.064', undefined, teacherPreviewTextHy);
  (document.getElementById('previewFeedback')||title).focus();
});
scenario.addEventListener('change',render);
window.addEventListener('hashchange',()=>{
  if(!Object.hasOwn(labels,location.hash.slice(1)))return;
  render();title.focus({preventScroll:true});
});
render();
