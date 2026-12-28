import {numericDate} from './local-dates.mjs';
import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {ownErrorLabel} from './interface-errors.hy.mjs';
import {escapeHtml as esc} from './text-safety.mjs';
import {renderReportRows, reportPlace, reportPublished, reportYear} from './region-report.mjs';

// Regions group schools for one yearly report. The server decides who may do this and what the report may show.
const $ = (id) => document.getElementById(id);
const countText = (count) => `· ${count}`;
const empty = (text) => `<li class="admin-empty">${esc(text)}</li>`;

export function regionError(code) {
  return ownErrorLabel({
    region_name_taken: uiText('admin.regions.error.taken', undefined, adminTextHy),
    region_name_invalid: uiText('admin.regions.error.name', undefined, adminTextHy),
    region_limit: uiText('admin.regions.error.limit', undefined, adminTextHy),
    region_in_use: uiText('admin.regions.error.inUse', undefined, adminTextHy),
    region_unavailable: uiText('admin.regions.error.gone', undefined, adminTextHy),
    region_school_unavailable: uiText('admin.platform.error.school', undefined, adminTextHy),
    region_viewer_unavailable: uiText('admin.regions.error.viewer', undefined, adminTextHy),
    region_viewer_exists: uiText('admin.regions.error.viewerExists', undefined, adminTextHy),
    region_report_changed: uiText('admin.regions.error.reportChanged', undefined, adminTextHy),
    region_report_exists: uiText('admin.regions.error.reportExists', undefined, adminTextHy),
    region_report_empty: uiText('admin.regions.error.reportEmpty', undefined, adminTextHy),
  }, code);
}

export function createAdminRegions({invoke, ask, say, explain, session, pager, reload}) {
  let overview = null, region = null, freePage = 1, schoolPage = 1, busy = false;
  const read = (operation, body = {}) => invoke('get-admin-dashboard', {view: 'regions', operation, ...body});
  const regionId = () => { try { return decodeURIComponent(location.hash.slice('#region='.length)); } catch { return ''; } };

  // One change at a time. The page is read again before the result is reported.
  async function change(operation, body, done, after = reload) {
    if (busy) return;
    const mine = session(), current = () => mine === session();
    busy = true;
    say(uiText('admin.regions.saving', undefined, adminTextHy), false, true);
    try {
      await invoke('manage-admin-account', {action: 'region', operation, ...body});
      if (!current()) return;
      await after();
      if (current()) say(done);
    } catch (error) { if (current()) say(explain(error), true); }
    finally { busy = false; }
  }

  const nameField = (value = '') => `<label>${esc(uiText('admin.regions.name', undefined, adminTextHy))}<input type="text" name="name" maxlength="80" autocomplete="off" value="${esc(value)}" /></label>`;
  const typedName = (form) => form.querySelector('input[name=name]').value.trim() || null;
  const option = (value, label, selected = false) => `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;
  const select = (name, label, options) => `<label class="admin-field">${esc(label)}<select name="${name}">${options}</select></label>`;
  const picked = (form, name) => form.querySelector(`select[name=${name}]`).value;

  async function addRegion() {
    const name = await ask({title: uiText('admin.regions.add', undefined, adminTextHy), body: nameField(), submit: uiText('admin.regions.addAction', undefined, adminTextHy), answer: typedName});
    if (name) await change('create', {name}, uiText('admin.regions.added', undefined, adminTextHy));
  }
  async function renameRegion() {
    const {id, name: before} = region;
    const name = await ask({title: uiText('admin.regions.rename', undefined, adminTextHy), body: nameField(before), submit: uiText('admin.regions.save', undefined, adminTextHy), answer: typedName});
    if (name && name !== before) await change('rename', {regionId: id, name}, uiText('admin.platform.saved', undefined, adminTextHy));
  }
  async function removeRegion() {
    if (!confirm(uiText('admin.regions.removeConfirm', {name: String(region.name)}, adminTextHy))) return;
    await change('remove', {regionId: region.id}, uiText('admin.regions.removed', undefined, adminTextHy), async () => { location.hash = '#regionsSection'; });
  }

  async function placeSchool(school, from) {
    const mine = session();
    let regions = overview?.regions;
    // A region's own page can be opened directly, without the list of regions.
    try { regions ??= (await read('overview')).regions; } catch (error) { if (mine === session()) say(explain(error), true); return; }
    if (mine !== session()) return;
    const choices = regions.filter((item) => item.id !== from).map((item) => option(item.id, item.name)).join('');
    const target = await ask({
      title: from ? uiText('admin.regions.moveTitle', undefined, adminTextHy) : uiText('admin.regions.placeTitle', undefined, adminTextHy), submit: uiText('admin.regions.save', undefined, adminTextHy),
      body: `<p><strong>${esc(school.name)}</strong></p>${select('region', uiText('admin.regions.region', undefined, adminTextHy),
        option('', uiText('admin.regions.choose', undefined, adminTextHy)) + choices + (from ? option('none', uiText('admin.regions.noRegion', undefined, adminTextHy)) : ''))}
        ${from ? `<p>${esc(uiText('admin.regions.moveNote', undefined, adminTextHy))}</p>` : ''}`,
      answer: (form) => picked(form, 'region') || null,
    });
    if (target) await change('set_school', {schoolId: school.id, regionId: target === 'none' ? null : target}, uiText('admin.regions.placed', undefined, adminTextHy));
  }

  async function addViewer() {
    const {id, candidates} = region;
    const answer = await ask({
      title: uiText('admin.regions.viewerAdd', undefined, adminTextHy), submit: uiText('admin.regions.viewerSubmit', undefined, adminTextHy),
      body: select('person', uiText('admin.regions.viewerPerson', undefined, adminTextHy), option('', uiText('admin.regions.choose', undefined, adminTextHy))
          + candidates.map((item) => option(item.membershipId, [item.name || uiText('admin.regions.unnamed', undefined, adminTextHy), item.schoolName].join(' · '))).join(''))
        + select('scope', uiText('admin.regions.viewerScope', undefined, adminTextHy), option('region', uiText('admin.regions.viewerRegion', undefined, adminTextHy)) + option('country', uiText('admin.regions.viewerCountry', undefined, adminTextHy)))
        + select('days', uiText('admin.regions.viewerDays', undefined, adminTextHy), option('30', uiText('admin.regions.days30', undefined, adminTextHy)) + option('90', uiText('admin.regions.days90', undefined, adminTextHy)) + option('365', uiText('admin.regions.days365', undefined, adminTextHy), true)),
      answer: (form) => picked(form, 'person') ? {membershipId: picked(form, 'person'), country: picked(form, 'scope') === 'country', days: Number(picked(form, 'days'))} : null,
    });
    if (answer && region?.id === id) await change('grant', answer, uiText('admin.regions.viewerAdded', undefined, adminTextHy));
  }
  async function removeViewer(viewer) {
    if (confirm(uiText('admin.regions.viewerRemoveConfirm', {name: String(viewer.name || viewer.schoolName)}, adminTextHy)))
      await change('revoke', {viewerId: viewer.id}, uiText('admin.regions.viewerRemoved', undefined, adminTextHy));
  }

  // Shows what would be published before anything is, because a year's report cannot be changed afterwards.
  async function publish() {
    if (busy) return;
    const mine = session(), button = $('regionPublishBtn');
    button.disabled = true;
    say(uiText('admin.regions.checking', undefined, adminTextHy), false, true);
    let preview;
    try { preview = await read('preview'); if (mine === session()) say(''); }
    catch (error) { if (mine === session()) say(explain(error), true); return; }
    finally { button.disabled = false; }
    if (mine !== session() || location.hash !== '#regionsSection') return;
    const ready = preview.rows.some((row) => row.shown);
    const agreed = await ask({
      title: uiText('admin.regions.publishTitle', {year: String(reportYear(preview.year))}, adminTextHy), submit: uiText('admin.regions.publishSubmit', undefined, adminTextHy),
      body: `<p>${esc(ready ? uiText('admin.regions.publishNote', undefined, adminTextHy) : uiText('admin.regions.publishTooSmall', undefined, adminTextHy))}</p>
        <ul class="admin-preview" data-testid="admin-region-preview">${preview.rows.map((row) => `<li><strong>${esc(reportPlace(row))}</strong><span>${esc(uiText('admin.regions.previewNumbers',
          {schools: String(row.schools), pupils: String(row.pupils)}, adminTextHy))}</span><span>${esc(row.shown ? uiText('admin.regions.previewShown', undefined, adminTextHy) : uiText('admin.regions.previewHidden', undefined, adminTextHy))}</span></li>`).join('')}</ul>`,
      answer: () => ready || null,
    });
    if (agreed) await change('publish', {year: preview.year}, uiText('admin.regions.publishDone', undefined, adminTextHy));
  }

  function schoolRows(list, schools, from) {
    list.innerHTML = schools.map((school) => `<li data-testid="admin-region-school"><div><strong>${esc(school.name)}</strong><span>${esc(school.schoolCode)}</span></div>
      <button type="button" class="ghost">${esc(from ? uiText('admin.regions.move', undefined, adminTextHy) : uiText('admin.regions.place', undefined, adminTextHy))}</button></li>`).join('');
    list.querySelectorAll('button').forEach((button, index) => button.addEventListener('click', () => placeSchool(schools[index], from)));
  }

  function renderOverview(free) {
    const {regions, report, year} = overview;
    $('regionsCount').textContent = countText(regions.length);
    $('regionRows').innerHTML = regions.length ? regions.map((item) => `<li><a class="sa-row" data-testid="admin-region-row" href="#region=${esc(encodeURIComponent(item.id))}"><div><strong>${esc(item.name)}</strong><span>${esc(uiText('admin.regions.schoolCount', {count: String(item.schools)}, adminTextHy))}</span></div><i aria-hidden="true">›</i></a></li>`).join('')
      : empty(uiText('admin.regions.none', undefined, adminTextHy));
    // Placing a school needs a region to place it in.
    $('regionFree').hidden = !regions.length || (!free.total && !$('regionFreeSearch').value.trim());
    $('regionFreeCount').textContent = countText(free.total);
    schoolRows($('regionFreeRows'), free.schools, null);
    if (!free.schools.length) $('regionFreeRows').innerHTML = empty(uiText('admin.regions.noSchoolFound', undefined, adminTextHy));
    pager('regionFreePager', free.page, free.total, (page) => { freePage = page; void reload(); });
    $('regionReportCard').hidden = !regions.length;
    $('regionReportState').textContent = report ? reportPublished(report) : uiText('admin.regions.notPublished', undefined, adminTextHy);
    renderReportRows($('regionReportRows'), report?.rows ?? []);
    $('regionReportNote').hidden = !report;
    $('regionPublishBtn').hidden = report?.year === year;
    $('regionPublishBtn').textContent = uiText('admin.regions.publish', {year: String(reportYear(year))}, adminTextHy);
  }

  async function loadRegions(current) {
    const [data, free] = await Promise.all([read('overview'), read('schools', {page: freePage, search: $('regionFreeSearch').value.trim()})]);
    if (!current()) return;
    overview = data;
    renderOverview(free);
  }

  async function loadRegion(current, arrived) {
    const id = regionId();
    if (arrived) { schoolPage = 1; region = null; $('regionTitle').textContent = uiText('admin.regions.region', undefined, adminTextHy); }
    const [data, schools] = await Promise.all([read('region', {regionId: id}), read('schools', {regionId: id, page: schoolPage})]);
    if (!current()) return;
    region = data;
    $('regionTitle').textContent = data.name;
    $('regionSchoolsCount').textContent = countText(schools.total);
    schoolRows($('regionSchoolRows'), schools.schools, id);
    if (!schools.schools.length) $('regionSchoolRows').innerHTML = empty(uiText('admin.regions.emptyRegion', undefined, adminTextHy));
    pager('regionSchoolPager', schools.page, schools.total, (page) => { schoolPage = page; void reload(); });
    $('regionViewerRows').innerHTML = data.viewers.length ? data.viewers.map((viewer) => `<li data-testid="admin-region-viewer"><div><strong>${esc(viewer.name || uiText('admin.regions.unnamed', undefined, adminTextHy))}</strong><span>${esc(viewer.schoolName)}</span>
      <span>${esc(viewer.country ? uiText('admin.regions.viewerSeesCountry', {date: String(numericDate(viewer.expiresAt) ?? '—')}, adminTextHy) : uiText('admin.regions.viewerSeesRegion', {date: String(numericDate(viewer.expiresAt) ?? '—')}, adminTextHy))}</span></div>
      <button type="button" class="ghost">${esc(uiText('admin.regions.viewerRemove', undefined, adminTextHy))}</button></li>`).join('') : empty(uiText('admin.regions.noViewers', undefined, adminTextHy));
    $('regionViewerRows').querySelectorAll('button').forEach((button, index) => button.addEventListener('click', () => removeViewer(data.viewers[index])));
    $('regionViewerAdd').hidden = !data.candidates.length;
    $('regionRemove').hidden = !data.removable;
  }

  $('regionAddBtn').addEventListener('click', addRegion);
  $('regionPublishBtn').addEventListener('click', publish);
  $('regionRename').addEventListener('click', () => region && renameRegion());
  $('regionRemove').addEventListener('click', () => region && removeRegion());
  $('regionViewerAdd').addEventListener('click', () => region && addViewer());

  return {
    loadRegions, loadRegion, firstFreePage() { freePage = 1; },
    // Nothing about the previous account stays on the page.
    forget() {
      overview = null; region = null; freePage = schoolPage = 1; busy = false;
      for (const id of ['regionRows', 'regionFreeRows', 'regionFreePager', 'regionReportRows', 'regionSchoolRows', 'regionSchoolPager', 'regionViewerRows']) $(id).replaceChildren();
      for (const id of ['regionsCount', 'regionFreeCount', 'regionReportState', 'regionTitle', 'regionSchoolsCount']) $(id).textContent = '';
      $('regionFreeSearch').value = '';
    },
  };
}
