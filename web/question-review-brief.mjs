import {escapeHtml as esc} from './text-safety.mjs';

// Reviewer-only reading aids. Nothing here changes an item or is shown to learners.

/** The one rule for «this question still waits for a reviewer». */
export function needsReviewAction(item) {
  return Boolean(item) && !item.retiredAt &&
    (['unreviewed','needs_review','in_review','changes_requested'].includes(item.reviewStatus) || item.latestQa?.passed === false);
}

/** The next waiting question after the current one; earlier skipped questions come last. */
export function nextWaitingId(ids, currentId, items) {
  const byId = new Map((items ?? []).map(item => [item.id, item]));
  const at = ids.indexOf(currentId);
  return [...ids.slice(at + 1), ...ids.slice(0, Math.max(at, 0))].find(id => id !== currentId && needsReviewAction(byId.get(id))) ?? null;
}

const present = value => (typeof value === 'string' && value.trim() !== '') || Number.isFinite(value);
const list = value => (Array.isArray(value) ? value : [value]).filter(present).join(', ');

/** A stored source is plain text or a structured record. Only recognised fields are summarised. */
export function readSource(reference) {
  const text = String(reference ?? '').trim();
  if (!text) return {kind:'missing', rows:[]};
  if (!text.startsWith('{')) return {kind:'text', text, rows:[]};
  let record;
  try { record = JSON.parse(text); } catch { return {kind:'text', text, rows:[]}; }
  const rows = [
    ['Գիրք', list(record.book)],
    ['Գլուխ', list(record.chapter)],
    ['Բաժին', list(record.section)],
    ['Էջ', list(record.printedPages)],
    ['Տեղը գրքում', list(record.exactAnchor)],
    ['Ծրագիր', list(record.programme) || list(record.programmeReferences)],
  ].filter(([, value]) => value);
  return {kind:'record', rows};
}

export function sourceHtml(reference) {
  const source = readSource(reference);
  if (source.kind === 'missing') return '<p class="subtle">Աղբյուրը նշված չէ։</p>';
  if (source.kind === 'text') return `<p class="review-brief-text">${esc(source.text)}</p>`;
  if (!source.rows.length) return '<p class="subtle">Աղբյուրի գրառումը բացեք «Մետատվյալներ» բաժնում։</p>';
  return `<dl class="review-source">${source.rows.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}

/** Plain lines with the saved correct answer, or null when it cannot be read. */
export function correctAnswerLines(detail) {
  const {item, options} = detail, key = detail.answerKey, answer = key?.answer, definition = item?.config?.responseDefinition;
  if (answer === undefined || answer === null) return null;
  const label = (rows, id) => rows?.find(row => row.id === id)?.label ?? id;
  try {
    let lines;
    if (item.type === 'single_choice') {
      const option = options?.find(value => value.key === answer);
      lines = option ? [`${option.key}. ${option.contentHy || option.contentEn || ''}`] : null;
    } else if (item.type === 'true_false') lines = typeof answer === 'boolean' ? [answer ? 'Ճիշտ է' : 'Սխալ է'] : null;
    else if (item.type === 'matching') lines = Object.entries(answer.pairs).map(([from, to]) => `${label(definition.sources, from)} → ${label(definition.targets, to)}`);
    else if (item.type === 'ordering') lines = answer.acceptedSequences.map(sequence => sequence.map(id => label(definition.segments, id)).join(' → '));
    else if (item.type === 'typed_fields') lines = definition.fields.map(field => `${field.label}՝ ${answer.fields[field.id].accepted.join(' / ')}`);
    else if (item.type === 'exact_number') lines = present(answer.value) ? [answer.value] : null;
    else if (present(answer)) {
      lines = [[answer, key.canonicalUnit].filter(present).join(' ')];
      if (Number(key.tolerance) > 0) lines.push(`Թույլատրելի շեղում՝ ±${key.tolerance}`);
      if (key.acceptedUnits?.length) lines.push(`Ընդունվող միավորներ՝ ${key.acceptedUnits.join(', ')}`);
    }
    return lines?.length ? lines.map(String) : null;
  } catch { return null; }
}

/** Everything a reviewer compares with the question: answer, explanation, hint and source. */
export function reviewBriefHtml(detail) {
  const lines = correctAnswerLines(detail), config = detail.item?.config ?? {};
  const note = (title, value) => present(value) ? `<h4>${title}</h4><p class="review-brief-text">${esc(value)}</p>` : '';
  const explanation = note('Բացատրություն', config.feedback);
  return `<section class="review-brief" data-testid="question-review-brief" aria-labelledby="reviewBriefTitle">
    <h3 id="reviewBriefTitle">Ստուգողի համար</h3>
    <p class="subtle tiny">Հարցին պատասխանելիս սովորողն այս մասը և ճիշտ պատասխանի նշումը չի տեսնում։</p>
    <h4>Ճիշտ պատասխան</h4>
    ${lines ? `<div class="review-answer" data-testid="question-correct-answer">${lines.map(line => `<p>${esc(line)}</p>`).join('')}</div>` : '<p class="message bad" data-testid="question-correct-answer">Ճիշտ պատասխանը նշված չէ կամ չի կարդացվում։ Ստուգեք այն «Բովանդակություն» բաժնում։</p>'}
    ${explanation || (detail.authoringReview ? '' : '<h4>Բացատրություն</h4><p class="subtle">Այս հարցի տվյալներում բացատրություն չկա։</p>')}
    ${note('Հուշում', config.hint)}
    <h4>Աղբյուր</h4>${sourceHtml(detail.item?.sourceReference)}
  </section>`;
}
