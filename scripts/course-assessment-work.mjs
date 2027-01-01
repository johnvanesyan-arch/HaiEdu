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
// Every prepared row carries its number of questions. A row that is waiting or locked says why instead of
// showing the number, so the visible text is checked only where the learner can open the work.
export async function expectQuestionCounts(expect, work, counts) {
  for (const [index, count] of counts.entries()) {
    const row = work.nth(index);
    await expect(row).toHaveAttribute('data-question-count', String(count));
    if (modes[index] === 'mastery_check') await expect(work.rules).toContainText(`${count} հարց`);
    else if (await row.locator('a').count()) await expect(row).toContainText(`${count} հարց`);
  }
}
