import {escapeHtml as esc} from './text-safety.mjs';

// How many of how many, as a bar and as text. The text carries the meaning; the bar only repeats it.
const width = (part, whole) => whole > 0 ? Math.min(100, Math.max(0, 100 * part / whole)) : 0;
export const meterBar = (part, whole) => `<span class="sa-meter-track" aria-hidden="true"><i style="width:${width(Number(part), Number(whole)).toFixed(1)}%"></i></span>`;
export const meter = (part, whole) => `<div class="sa-meter">${meterBar(part, whole)}<span>${esc(part)} / ${esc(whole)}</span></div>`;

// A round top for the scale: four equal whole steps, never below the largest value.
export function chartScale(values) {
  const top = Math.max(0, ...values), rough = Math.max(1, top / 4), power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map(n => n * power).find(n => Number.isInteger(n) && n >= rough);
  return {top: step * 4, steps: [4, 3, 2, 1, 0].map(n => n * step)};
}

// One column for each row of {label, value}. The largest and the last value are written out, the others appear under
// the pointer. A hidden table holds every value for a screen reader.
export function columnChart(rows, {name, labelHead, valueHead}) {
  const values = rows.map(row => row.value), {top, steps} = chartScale(values), largest = values.indexOf(Math.max(...values));
  return `<div class="admin-chart" aria-hidden="true"><div class="admin-chart-scale">${steps.map(step => `<span>${step}</span>`).join('')}</div><div class="admin-chart-plot">${rows.map((row, index) =>
    `<div class="admin-chart-column"${row.value > 0 && (index === largest || index === rows.length - 1) ? ' data-shown' : ''}><div><i style="height:${(100 * row.value / top).toFixed(1)}%"><b>${esc(row.value)}</b></i></div><span>${esc(row.label)}</span></div>`).join('')}</div></div>
    <div class="sr-only"><table><caption>${esc(name)}</caption><thead><tr><th scope="col">${esc(labelHead)}</th><th scope="col">${esc(valueHead)}</th></tr></thead><tbody>${rows.map(row => `<tr><th scope="row">${esc(row.label)}</th><td>${esc(row.value)}</td></tr>`).join('')}</tbody></table></div>`;
}
