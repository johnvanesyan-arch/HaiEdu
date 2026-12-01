// A ready Practice target list is not a passed or available Mastery check.
// Accept the former response during a rolling frontend/runtime deployment.
export function practiceSelectionComplete(data, mode = 'practice') {
  if (mode !== 'practice' || !data || typeof data !== 'object' || Array.isArray(data) || data.session) return false;
  return Object.hasOwn(data, 'practiceSelectionComplete')
    ? data.practiceSelectionComplete === true
    : data.unitReadyForMasteryCheck === true;
}

export const practiceSelectionMessage = Object.freeze({
  title: 'Վարժանքի ընթացիկ նպատակներին հասել եք։',
  description: 'Կարող եք ընտրել հմտություն և շարունակել վարժվել։',
  chooseSkill: 'Ընտրել հմտություն',
});
