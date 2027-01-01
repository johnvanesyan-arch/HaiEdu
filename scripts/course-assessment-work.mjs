// The course page's Assessments tab, by its stable hooks: the four kinds of work in their learning
// order and the final check's rules, whose details stay folded until the learner opens them.
const modes = ['diagnostic', 'practice', 'mastery_check', 'chapter_review'];
export function courseAssessmentWork(page) {
  return {
    all: page.locator('[data-testid^="unit-step-"]'),
    nth: index => page.getByTestId(`unit-step-${modes[index]}`),
    rules: page.getByTestId('check-rules'),
  };
}
// A finished diagnostic shows its result out of the same number of questions; the final check's number is in its rules.
export async function expectQuestionCounts(expect, work, counts) {
  for (const [index, count] of counts.entries()) {
    await expect(modes[index] === 'mastery_check' ? work.rules : work.nth(index)).toContainText(index === 0 ? new RegExp(`(?:^|\\D)${count} հարց|/${count}(?!\\d)`) : `${count} հարց`);
  }
}
