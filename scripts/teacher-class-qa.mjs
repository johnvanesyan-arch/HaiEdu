import {expect} from '@playwright/test';

const tabs = {students:'Աշակերտներ', skills:'Հմտություններ', assignments:'Հանձնարարություններ', invites:'Հրավերներ'};

// Exercise the same visible class controls as a person. Never reveal a panel
// with script, click a hidden duplicate, or replace this journey with a URL.
export async function openTeacherClassTab(page, tab, {timeout=45000}={}) {
  if (!Object.hasOwn(tabs,tab)) throw new Error('Unknown teacher class tab: '+tab);
  const target=page.getByTestId('teacher-class-tabs').getByRole('tab',{name:tabs[tab],exact:true}).filter({visible:true});
  await expect(target).toHaveCount(1,{timeout});
  if (await target.getAttribute('aria-selected')!=='true') await target.click({timeout});
  await expect(target).toHaveAttribute('aria-selected','true',{timeout});
  await expect(page.getByTestId('teacher-class-panel-'+tab)).toBeVisible({timeout});
}

export async function openTeacherClassMore(page, {timeout=45000}={}) {
  const target=page.getByTestId('teacher-class-more').filter({visible:true});
  await expect(target).toHaveCount(1,{timeout});
  if (await target.getAttribute('aria-expanded')!=='true') await target.click({timeout});
  await expect(target).toHaveAttribute('aria-expanded','true',{timeout});
}

export async function confirmTeacherClassAction(page, {accept=true,timeout=45000}={}) {
  const confirmation=page.getByTestId('teacher-class-confirmation');
  await expect(confirmation).toBeVisible({timeout});
  const target=confirmation.getByTestId('teacher-class-confirm-'+(accept?'accept':'cancel')).filter({visible:true});
  await expect(target).toHaveCount(1,{timeout});
  await target.click({timeout});
  await expect(confirmation).toBeHidden({timeout});
}

export async function openTeacherClassLegacyWorkflows(page, options={}) {
  await openTeacherClassTab(page,'assignments',options);
  const details=page.getByTestId('teacher-class-legacy-workflows');
  await expect(details).toBeVisible(options);
  if (await details.getAttribute('open')===null) await details.locator('summary').click(options);
  await expect(details).toHaveAttribute('open','',options);
}

// The pupil table and the pupil's history are folded on the school pages. Open them as a person does.
async function openFold(page, testId, {timeout=45000}={}) {
  const fold=page.getByTestId(testId);
  await expect(fold).toBeVisible({timeout});
  if (await fold.getAttribute('open')===null) await fold.locator(':scope > summary').click({timeout});
  await expect(fold).toHaveAttribute('open','',{timeout});
  return fold;
}
export const openTeacherSkillsTable=(page,options)=>openFold(page,'skills-table',options);
export const openTeacherPupilHistory=(page,options)=>openFold(page,'school-work-history',options);
