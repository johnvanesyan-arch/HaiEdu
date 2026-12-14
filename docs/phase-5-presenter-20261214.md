# Present HaiEdu in six minutes

**Start with a question.** A seventh grader got 12 out of 14. What should the teacher cover tomorrow?

[Armenian PowerPoint with presenter notes](evidence/phase-5/HaiEdu-Grade-7.hy.pptx) · [Offline slides for a browser](evidence/phase-5/HaiEdu-Grade-7.hy.html) · [Release checks and limits](phase-5-release-20261214.md)

## Before sharing your screen

1. Download the slides to the presentation computer. On GitHub use **Download raw file**. Open the HTML file directly for a version with the Armenian lettering built in. Use the arrow keys, tap either side or swipe. F toggles fullscreen in supporting browsers. For the editable PowerPoint version install Noto Sans Armenian first and check the projector.
2. For the interactive part use Node 24 and a checkout of `codex/phase5-release-preparation`. Run the following in the repository root. Install once before going offline. The demonstration needs no account, environment file, Docker or hosted database.

```sh
npm ci
npm run build:web
node scripts/preview-grade7-mastery.mjs --present
```

3. Allow time for setup. Open the printed `127.0.0.1` address on the same computer. Keep the terminal running and off the shared screen. Share just the browser window with the slides and the classroom in separate tabs. Start with **Հանրահաշիվ 13/14** and **Հայոց լեզու 0/12**. These are counts of responses in progress.
4. Use one window for the student and both summaries. All tabs pointed at this address share one fictional learner. Keep the teacher and school links described as local summaries. The demonstration never signs in as a teacher or school administrator.

## Walkthrough

| Time | On screen | What to point out |
| --- | --- | --- |
| 0:00–0:40 | Slide 1 | «Աշակերտը տասնչորս հարցից տասներկուսին ճիշտ է պատասխանել։ Ի՞նչ կրկնենք հաջորդ դասին»։ Pause for a response. This is a fictional record and the scoring rules are provisional. |
| 0:40–1:35 | Slide 2, then **Ուսուցիչ** → **Բոլոր հմտությունները** under Algebra | The last completed score is 12/14, or 86%. Both missed items concern powers. The example requires 75% overall and at least one correct response for every required skill. In **Դպրոց**, neither subject has passed yet. |
| 1:35–2:35 | Slide 3, then **Աշակերտ** → **Հայոց լեզու** → **Շարունակել կրկնությունը** → **Օգնություն** | Ask what the hint helps the student notice. Use the actual question on screen. The slide shows one example. Leave the answer open and use **← Վերադառնալ ցուցադրությանը**. |
| 2:35–3:45 | **Հանրահաշիվ** → **Շարունակել ստուգումը** | The student has finished the required Review and answered 13 questions on a different form. There are no hints here. Ask how to write seven multiplied by itself four times. Choose **7⁴**, then **Ուղարկել պատասխանը** and **Հաջորդը**. Show the 14/14 result and return to the demonstration. Slide 4 shows the same outcome. |
| 3:45–4:40 | **Ուսուցիչ** → **Դպրոց**, then slide 5 | Two completed Algebra attempts, latest result 14/14. Armenian remains at 10/12 with Review open. The school view now shows one passed subject out of two attempted by one learner. The 50% figure describes those two subjects only. |
| 4:40–5:20 | Slide 6 | English writing still needs a teacher. Ask what a Physics practical should demonstrate. These examples come from separate local exercises. Only Algebra and Armenian are interactive in this launcher. |
| 5:20–6:00 | Slide 7 | «Ո՞ր հմտությունը կստուգեիք առաջինը և ինչպե՞ս կհամոզվեիք, որ աշակերտն այն յուրացրել է»։ Invite a teacher to name one missing piece of evidence. Specialist review, access recovery and observed classroom use remain open. |

## Reset and fallback

- **Wrong starting state or an unintended answer** — Press Ctrl+C in the terminal, rerun the last command and open the new printed address. Refresh alone preserves progress. The data lives only for the lifetime of that process.
- **No setup time, browser issue or missing dependencies** — Stay in the seven slides. Slides 2–5 cover the missed skill, guided help, independent retry and interpretation. Describe these as recorded examples.
- **An audience member asks to try a fresh lesson** — Stop the prepared demo. Run `node scripts/preview-grade7-mastery.mjs` without the flag. This opens a blank student classroom. Stop it with Ctrl+C when finished.
- **Questions about availability** — This rehearsal changes no school accounts. Hosted sign-in, school rollout and live AI remain outside this demonstration. Avoid using personal information or real school work.
