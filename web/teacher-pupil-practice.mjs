import { escapeHtml as esc } from './text-safety.mjs';
import { teacherDate } from './teacher-dates.mjs';
import { skillEstimates } from './teacher-skill-status.mjs';

// Practice a teacher sent, shown beside the pupil it was sent to. It is never part of a skill result:
// the server scores a skill from course work only, and this file only says what happened to the practice.
const time = value => { const t = Date.parse(value ?? ''); return Number.isFinite(t) ? t : -Infinity; };
const day = value => /^\d{4}-\d\d-\d\d$/.test(value ?? '') ? value.split('-').reverse().join('.') : '';
const whole = value => Number.isSafeInteger(value) && value >= 0;
const states = ['not_started', 'started', 'finished'];
const valid = row => Boolean(row?.studentId && row.skillId && row.id && states.includes(row.state) && whole(row.questionCount)
  && (row.state !== 'finished' || whole(row.correct) && row.correct <= row.questionCount && time(row.finishedAt) > -Infinity));

// Keeps the newest practice on each skill with its pupil, and counts it as work: a pupil who finished a
// practice today has worked today. Returns whether anything on the page can have changed.
export function rememberSentPractice(students = [], rows = []) {
  if (!Array.isArray(rows)) return false;
  const known = rows.filter(valid);
  let changed = false;
  for (const student of students) {
    const own = known.filter(row => row.studentId === student.id);
    const next = Object.fromEntries(own.map(row => [row.skillId, row]));
    if (JSON.stringify(student.sentPractice ?? {}) === JSON.stringify(next)) continue;
    student.sentPractice = next; changed = true;
    if (student.courseActivityAt === undefined) student.courseActivityAt = student.latestActivityAt ?? null;
    student.latestActivityAt = own.reduce((latest, row) => time(row.workedAt) > time(latest) ? row.workedAt : latest, student.courseActivityAt);
  }
  return changed;
}

// What to say about one skill, or null. A finished practice is news until the pupil does newer course work on the skill.
export function sentPracticeStatus(student = {}, skill = {}) {
  const row = student?.sentPractice?.[skill.skillId ?? skill.id];
  if (!row) return null;
  if (row.state !== 'finished') return { ...row, kind: row.overdue === true ? 'overdue' : 'open' };
  const course = Math.max(...[skill, ...skillEstimates(skill)].map(item => time(item.lastAttemptAt)));
  return course >= time(row.finishedAt) ? null : { ...row, kind: 'finished' };
}

const score = row => `<span class="nowrap">${row.correct ? `${row.questionCount}-ից ${row.correct}-ը ճիշտ` : 'ճիշտ պատասխան չկա'}</span>`;
export function sentPracticeNote(status) {
  if (!status) return '';
  const due = day(status.dueOn), last = status.kind === 'overdue' ? `ժամկետն անցել է՝ ${due}` : due ? `մինչև ${due}` : '';
  return `<span class="sent-practice-note" data-sent-practice="${status.kind}">${status.kind === 'finished'
    ? `<strong>Ուղարկված վարժանք՝ ${score(status)}</strong> · ${esc(teacherDate(status.finishedAt))}`
    : [`<strong>Վարժանքն ուղարկված է</strong>`, status.state === 'started' ? 'սկսել է, բայց չի ավարտել' : 'դեռ չի սկսել', esc(last)].filter(Boolean).join(' · ')}</span>`;
}

// The next step once practice was sent on the skill this page would suggest. Null keeps the usual step.
export function sentPracticeStep(status, name, percent) {
  if (status?.kind === 'finished') {
    return { text: status.correct === status.questionCount ? `Բոլոր հարցերին ճիշտ է պատասխանել «${name}» վարժանքում` : `Նայել, թե որտեղ է սխալվել «${name}» վարժանքում`,
      reason: `Ուղարկված վարժանքն ավարտել է ${esc(teacherDate(status.finishedAt))}, ${score(status)}։ Հմտության արդյունքը (${esc(percent)}%) դրանից չի փոխվում․ այն հաշվվում է դասընթացի աշխատանքներից։` };
  }
  if (status?.kind === 'open') return { text: `Սպասել, մինչև ավարտի «${name}» վարժանքը`, reason: sentPracticeNote(status) };
  return null;
}
