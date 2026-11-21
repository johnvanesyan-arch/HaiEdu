import {expect} from '@playwright/test';

// Production QA navigation must follow the same visible controls as a person,
// including the phone overflow disclosure. Do not fall back to direct URLs or
// click hidden duplicates: either would hide a broken navigation control.
const views = new Set(['home', 'classes', 'review', 'assign', 'tasks', 'sent', 'profile', 'archive', 'library']);
export async function openTeacherNavigation(page, view, {timeout = 45000} = {}) {
  if (!views.has(view)) throw new Error('Unknown teacher navigation target: ' + view);
  const target = page.getByTestId('teacher-nav-' + view).filter({visible: true});
  if (await target.count() === 0) {
    const more = page.getByTestId('teacher-nav-more').filter({visible: true});
    await expect(more).toHaveCount(1, {timeout});
    await more.click({timeout});
  }
  await expect(target).toHaveCount(1, {timeout});
  await target.click({timeout});
}
