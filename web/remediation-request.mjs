import {uiText} from './interface-locale.mjs';
import {learningTextHy} from './learning-copy.hy.mjs';
import {invokeLearnerFunction} from './answer-response-recovery.mjs';

export const hintConflictMessage = uiText('learning.hint.hintConflictMessage.literal.1', undefined, learningTextHy);
export const hintRefreshLabel = uiText('learning.hint.hintRefreshLabel.literal.1', undefined, learningTextHy);

export async function invokeForHint(supabase, name, body, isCurrent) {
  const identity = async () => (await supabase.auth.getSession()).data?.session?.user?.id;
  let actor;
  const result = await invokeLearnerFunction(supabase, name, {
    body,
    beforeRequest: async () => {
      actor = await identity();
      return Boolean(actor) && isCurrent();
    },
    afterRequest: async () => isCurrent() && actor === await identity(),
  });
  return isCurrent() ? result : {stale:true};
}

export function focusHint(panel) {
  panel.focus({preventScroll:true});
  panel.scrollIntoView({block:'start'});
}
