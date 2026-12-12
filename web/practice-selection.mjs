import {uiText} from './interface-locale.mjs';
import {learningTextHy} from './learning-copy.hy.mjs';
export function practiceSelectionComplete(data, mode = 'practice') {
  if (mode !== 'practice' || !data || typeof data !== 'object' || Array.isArray(data) || data.session) return false;
  return Object.hasOwn(data, 'practiceSelectionComplete')
    ? data.practiceSelectionComplete === true
    : data.unitReadyForMasteryCheck === true;
}

export const practiceSelectionMessage = Object.freeze({
  title: uiText('learning.selection.practiceSelectionMessage.title.literal.1', undefined, learningTextHy),
  description: uiText('learning.selection.practiceSelectionMessage.description.literal.1', undefined, learningTextHy),
  chooseSkill: uiText('learning.selection.practiceSelectionMessage.chooseSkill.literal.1', undefined, learningTextHy),
});
