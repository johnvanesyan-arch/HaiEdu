import {expect} from '@playwright/test';

// Production QA navigation must follow the same visible controls as a person,
// including the phone overflow disclosure. Do not fall back to direct URLs or
// click hidden duplicates: either would hide a broken navigation control.
const assignmentTabs = {tasks: 'drafts', sent: 'sent', assign: 'assign'};
const views = new Set(['home', 'classes', 'review', 'assignments', ...Object.keys(assignmentTabs), 'profile', 'archive', 'library']);
export async function openTeacherNavigation(page, view, {timeout = 45000} = {}) {
  if (!views.has(view)) throw new Error('Unknown teacher navigation target: ' + view);
  // Archived classes are the second half of Classes, not a menu item.
  if (view === 'archive') {
    await openTeacherNavigation(page, 'classes', {timeout});
    const archive = page.getByTestId('teacher-classes-archive').filter({visible: true});
    await expect(archive).toHaveCount(1, {timeout});
    await archive.click({timeout});
    return;
  }
  const tab = assignmentTabs[view];
  const target = page.getByTestId('teacher-nav-' + (tab ? 'assignments' : view)).filter({visible: true});
  if (await target.count() === 0) {
    const more = page.getByTestId('teacher-nav-more').filter({visible: true});
    await expect(more).toHaveCount(1, {timeout});
    await more.click({timeout});
  }
  await expect(target).toHaveCount(1, {timeout});
  const choice = tab ? page.getByTestId('teacher-assignments-' + tab).filter({visible: true}) : null;
  // A tab is already the visible destination inside Assignments. Reopening the
  // sidebar first would reset to Drafts and ask twice about unsaved work.
  const withinAssignments = tab && await target.getAttribute('aria-current') === 'page' && await choice.count() > 0;
  if (!withinAssignments) await target.click({timeout});
  if (tab) {
    await expect(choice).toHaveCount(1, {timeout});
    await choice.click({timeout});
  }
}

export async function expectTeacherAssignmentsTab(page, tab, {timeout = 45000} = {}) {
  if (!Object.values(assignmentTabs).includes(tab)) throw new Error('Unknown teacher assignments tab: ' + tab);
  await expect(page.getByTestId('teacher-nav-assignments').filter({visible: true})).toHaveAttribute('aria-current', 'page', {timeout});
  await expect(page.getByTestId('teacher-assignments-' + tab).filter({visible: true})).toHaveAttribute('aria-current', 'page', {timeout});
  await expect(page.getByRole('heading', {name: 'Առաջադրանքներ', exact: true})).toBeVisible({timeout});
}
