export const curriculumBusy = (error) => error?.message === "curriculum_transition_busy";

// The database refuses these actions while another protected action is being saved, and changes nothing.
// That moment is short, so ask again before telling the person.
export async function retryWhileBusy(run, pause = (ms) => new Promise((done) => setTimeout(done, ms))) {
  for (const wait of [150, 400, 900]) {
    const result = await run();
    if (!curriculumBusy(result?.error)) return result;
    // Uneven waits, so two actions that refused each other do not meet again.
    await pause(wait * (.5 + Math.random()));
  }
  return run();
}
