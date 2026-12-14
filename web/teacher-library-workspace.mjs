import {uiText} from './interface-locale.mjs';
import {teacherHomeTextHy} from './teacher-home-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
// The teacher shell owns routing; the existing Library owns permissions,
// resources and publication. Context labels are never authorization evidence.
export function teacherLibraryUrl(current, context) {
  const url = new URL(current);
  url.searchParams.set('view', 'library');
  for (const key of ['class', 'source', 'enrollment', 'assignment', 'release', 'unit',
    'todayWork', 'queueAssignment', 'queue', 'taskKind', 'taskSubmission', 'state', 'workKind', 'tab']) {
    url.searchParams.delete(key);
  }
  for (const [field, parameter] of [['assignmentId', 'assignment'], ['curriculumReleaseId', 'release'], ['unitId', 'unit']]) {
    if (context?.[field]) url.searchParams.set(parameter, context[field]);
  }
  url.hash = '';
  return url;
}

export function mountTeacherLibrary({root, client, isCurrent, onRoute = () => {}}) {
  let disposed = false, controller = null, attempt = 0;
  const events = new AbortController();
  const current = () => !disposed && isCurrent();
  async function start() {
    const run = ++attempt;
    root.innerHTML = `<p role="status">${escapeCopy(uiText('teacherHome.teacher-library-workspace.start.001', undefined, teacherHomeTextHy))}</p>`;
    try {
      const {mountResourceLibrary} = await import('./supplementary-resources.mjs');
      if (!current() || run !== attempt) return;
      const params = new URLSearchParams(window.location.search);
      const initialContext = Object.fromEntries([
        ['assignmentId', 'assignment'], ['curriculumReleaseId', 'release'], ['unitId', 'unit'],
      ].map(([field, parameter]) => [field, params.get(parameter)]));
      controller = mountResourceLibrary({
        root, client, staff: true, teacherWorkspace: true, isCurrent: current,
        initialContext,
        onContextChange(context) {
          if (!current() || run !== attempt) return;
          const url = teacherLibraryUrl(window.location.href, context);
          window.history.replaceState({}, '', url.pathname + url.search);
          onRoute(url);
        },
      });
    } catch {
      if (!current() || run !== attempt) return;
      root.innerHTML = `<section class="card" role="alert"><p>${escapeCopy(uiText('teacherHome.teacher-library-workspace.start.002', undefined, teacherHomeTextHy))}</p><button type="button" data-teacher-library-retry>${escapeCopy(uiText('teacherHome.teacher-library-workspace.start.003', undefined, teacherHomeTextHy))}</button></section>`;
    }
  }
  root.addEventListener('click', event => {
    if (event.target.closest('[data-teacher-library-retry]') && current()) void start();
  }, {signal: events.signal});
  const dispose = () => {
    disposed = true; attempt++; events.abort(); controller?.(); controller = null;
    root.replaceChildren();
  };
  dispose.canLeave = () => controller?.canLeave?.() ?? true;
  dispose.hasUnsaved = () => controller?.hasUnsaved?.() ?? false;
  dispose.isBusy = () => controller?.isBusy?.() ?? false;
  void start();
  return dispose;
}
