import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import { escapeHtml as esc } from './learning-navigation.mjs';
import { studentIcon } from './student-visuals.mjs';
import { subjectArtwork } from './subject-visuals.mjs';
const views = {
 course: [uiText("learn.workspace.student-course-presentation._top_.070",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.student-course-presentation._top_.071",undefined,learnerWorkspaceTextHy), 'courses'],
 assessment: [uiText("learn.workspace.student-course-presentation._top_.072",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.student-course-presentation._top_.073",undefined,learnerWorkspaceTextHy), 'assessment'],
 progress: [uiText("learn.workspace.student-course-presentation._top_.074",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.student-course-presentation._top_.075",undefined,learnerWorkspaceTextHy), 'progress'],
 guides: [uiText("learn.workspace.student-course-presentation._top_.076",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.student-course-presentation._top_.077",undefined,learnerWorkspaceTextHy), 'courses'],
 writing: [uiText("learn.workspace.student-course-presentation._top_.078",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.student-course-presentation._top_.079",undefined,learnerWorkspaceTextHy), 'work'],
};
// Readiness is factual evidence, not decoration: it is shared by the banner and
// by the course tab, which shows it beside the skills it summarizes.
export function readinessSummary(data) {
 const required=(data.skills || []).filter(s=>s.requiredForReadiness!==false);
 const known=required.length>0 && required.every(s=>typeof s.ready==='boolean');
 if(!known) return '';
 const ready=required.filter(s=>s.ready===true).length;
 return `<div class="student-course-readiness"><strong>${ready} / ${required.length}</strong><span>${uiText("learn.workspace.student-course-presentation.readinessSummary.080",undefined,learnerWorkspaceTextHy)}</span><meter min="0" max="${required.length}" value="${ready}" aria-label="${uiText("learn.workspace.student-course-presentation.readinessSummary.081",undefined,learnerWorkspaceTextHy)}">${ready}/${required.length}</meter></div>`;
}
// summary: optional markup that replaces the generic description (Progress puts the
// learner's baseline result there instead of a separate card; Phase 4, R5).
export function courseHero(tab, data, summary = '') {
 const [title,description,icon] = views[tab] || views.course;
 const evidence=['course','progress'].includes(tab) ? readinessSummary(data) : '';
 return `<section class="student-course-hero" data-hero-tab="${esc(tab)}" aria-labelledby="studentViewTitle"><div>${tab === 'course' ? `<span class="student-course-subject-art">${subjectArtwork(data.context?.subjectCode)}</span>` : `<span class="student-feature-icon">${studentIcon(icon)}</span>`}<h2 id="studentViewTitle">${title}</h2>${summary ? `<div class="student-course-hero-summary">${summary}</div>` : `<p>${description}</p>`}</div>${evidence}</section>`;
}
export function modeIcon(mode) {
 return `<span class="student-feature-icon">${studentIcon(({diagnostic:'assessment',practice:'practice',mastery_check:'progress',chapter_review:'review'})[mode])}</span>`;
}
// "Too few answers yet" mirrors the server's own mastery status (insufficient_evidence);
// the browser applies no answer-count threshold of its own.
function readinessState(skill) {
 const few=skill.ready!==true && skill.mastery?.status==='insufficient_evidence';
 return skill.ready===true?'ready':few?'insufficient':skill.ready===false?'developing':'unknown';
}
export function readinessBadge(skill) {
 const state=readinessState(skill);
 const label={ready:uiText("learn.workspace.student-course-presentation.readinessBadge.082",undefined,learnerWorkspaceTextHy),insufficient:uiText("learn.workspace.student-course-presentation.readinessBadge.083",undefined,learnerWorkspaceTextHy),developing:skill.needsUnaidedAnswer===true?uiText("learn.workspace.student-course-presentation.readinessBadge.unaided",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.student-course-presentation.readinessBadge.084",undefined,learnerWorkspaceTextHy),unknown:uiText("learn.workspace.student-course-presentation.readinessBadge.085",undefined,learnerWorkspaceTextHy)}[state];
 return `<span class="student-evidence-badge" data-readiness="${state}">${label}</span>`;
}
// The score is high enough and only a recent right answer without help is missing; the server decides this.
export function unaidedNote(skill) {
 return skill.needsUnaidedAnswer===true && skill.ready!==true ? `<small class="student-skill-note" data-testid="needs-unaided-answer">${uiText("learn.workspace.student-course-presentation.unaidedNote",undefined,learnerWorkspaceTextHy)}</small>` : '';
}
export function skillEvidence(skill) {
 if(!skill.mastery) return uiText("learn.workspace.student-course-presentation.skillEvidence.086",undefined,learnerWorkspaceTextHy);
 const {percent,evidenceCount}=skill.mastery;
 // 16.5B review, Phase 4 (R1): the bar takes the colour of the server's readiness status,
 // because readiness is not a percentage threshold the learner could read off the bar.
 const bar=Number.isFinite(percent) && percent>=0 && percent<=100 ? `<meter min="0" max="100" value="${percent}" data-evidence-state="${readinessState(skill)}" aria-label="${esc(skill.nameHy)}${uiText("learn.workspace.student-course-presentation.skillEvidence.087",undefined,learnerWorkspaceTextHy)}">${percent}%</meter>` : '';
 return `<span class="student-skill-evidence">${esc(percent)}% · ${esc(evidenceCount)}${uiText("learn.workspace.student-course-presentation.skillEvidence.088",undefined,learnerWorkspaceTextHy)}${bar}</span>`;
}
// One skill row on the course and progress tabs. A skill without any answer says only that
// it has not been started; a skill the server gives no readiness for (the unit has no final
// check) shows its real score without a contradictory "no data" label. While a diagnostic or
// check is open the server withholds both, which is not the same as "not started".
export function skillStatus(skill, withheld = false) {
 if(withheld) return {evidence:'',badge:'',started:false,group:'',state:''};
 if(!skill.mastery) return {evidence:'',started:false,state:readinessState(skill),group:skill.ready===true?'ready':'unstarted',badge:skill.ready===true ? readinessBadge(skill)
  : `<span class="student-evidence-badge" data-readiness="none">${uiText("learn.workspace.student-course-presentation.skillStatus.071",undefined,learnerWorkspaceTextHy)}</span>`};
 return {evidence:skillEvidence(skill),started:true,state:readinessState(skill),group:skill.ready===true?'ready':'practise',badge:readinessState(skill)==='unknown' ? '' : readinessBadge(skill)};
}
