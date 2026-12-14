import {uiText} from './interface-locale.mjs';
import {interventionsTextHy} from './interventions-copy.hy.mjs';

// A pointer for the return trip only. The course still resolves its current
// enrollment, release and unit. My Work reads the plan again on arrival.
export function readFocusPlanId(search){
  const values=new URLSearchParams(search).getAll('focusPlanId');
  return values.length===1&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(values[0])?values[0]:null;
}

export function assignmentReturnHref(planId){
  return './index.html?'+new URLSearchParams({view:'work',focusPlanId:planId});
}

export function appendAssignmentReturn(root,planId){
  if(!planId||root.querySelector('[data-testid="assignment-return"]'))return;
  const link=document.createElement('a');
  link.className='button-link';
  link.dataset.testid='assignment-return';
  link.href=assignmentReturnHref(planId);
  link.textContent=uiText('work.backToAssignment',undefined,interventionsTextHy);
  root.insertBefore(link,root.querySelector(':scope > button, :scope > a'));
}
