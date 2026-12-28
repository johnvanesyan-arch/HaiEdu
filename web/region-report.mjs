import {numericDate} from './local-dates.mjs';
import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';

// The yearly report as the master admin and an allowed school admin both see it: rounded totals, or a plain
// statement that a group is too small. The server never sends the hidden numbers.
export const reportYear = (year) => `${year}–${year + 1}`;
export const reportPlace = (row) => row.regionId ? row.name : uiText('admin.regions.country', undefined, adminTextHy);

export function reportNumbers(row) {
  return row.pupils === null || row.pupils === undefined ? uiText('admin.regions.hidden', undefined, adminTextHy)
    : uiText('admin.regions.numbers', {schools: String(row.schools), pupils: String(row.pupils), share: String(row.participation)}, adminTextHy);
}

export const reportPublished = (report) => uiText('admin.regions.published',
  {year: String(reportYear(report.year)), date: String(numericDate(report.publishedAt) ?? '—')}, adminTextHy);

export function renderReportRows(list, rows) {
  list.replaceChildren(...rows.map((row) => {
    const item = document.createElement('li'), box = document.createElement('div'), name = document.createElement('strong'), text = document.createElement('span');
    item.dataset.testid = 'region-report-row';
    item.className = 'sa-row';
    name.textContent = reportPlace(row);
    text.textContent = reportNumbers(row);
    box.append(name, text);
    item.append(box);
    return item;
  }));
}
