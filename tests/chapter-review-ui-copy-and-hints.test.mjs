import {staticInterfaceSource} from "./fixtures/static-interface-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {uiText} from "../web/interface-locale.mjs";
import {learnerWorkspaceTextHy} from "../web/learner-workspace-copy.hy.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const teacherUi = staticInterfaceSource("web/teacher.js");
const remediation = read("web/remediation.js");

test("Chapter Review teacher analytics use natural Armenian labels", () => {
  for (const label of [
    "Տեսած տարբեր հարցեր",
    "Նույն հարցի կրկնություններ",
    "Դեպքեր, երբ նոր հարց չէր մնացել",
    "Ինքնուրույն ճիշտ պատասխանների տոկոս",
    "Օգնություն օգտագործած պատասխաններ",
  ]) {
    assert.match(teacherUi, new RegExp(label));
  }

  assert.doesNotMatch(teacherUi, /Եզակի հարցեր՝ ամբողջ ընթացքում/);
  assert.doesNotMatch(teacherUi, /Ճշգրիտ կրկնություններ/);
  assert.doesNotMatch(teacherUi, /Բանկի սպառման դեպքեր/);
  assert.doesNotMatch(teacherUi, /Անկախ ճշգրտություն/);
});

test("Hinting controls are available in ordinary Practice and Chapter Review", () => {
  const ordinary="learn.workspace.remediation.syncHelpVisibility.532";
  const review="learn.workspace.remediation.syncHelpVisibility.533";
  assert.equal(learnerWorkspaceTextHy[ordinary],"Վարժանք");
  assert.equal(learnerWorkspaceTextHy[review],"Գլխի կրկնություն");
  const predicate=remediation.match(/const isHelpEnabledMode = (.*);/)?.[1];
  assert.ok(predicate?.includes(`uiText("${ordinary}",`));
  assert.ok(predicate?.includes(`uiText("${review}",`));
  const enabled=Function("uiText","learnerWorkspaceTextHy","sessionMode","return "+predicate);
  for(const mode of ["Վարժանք","Գլխի կրկնություն"])assert.equal(enabled(uiText,learnerWorkspaceTextHy,{textContent:" "+mode+" "}),true);
  for(const mode of ["Ախտորոշիչ","Յուրացման ստուգում"])assert.equal(enabled(uiText,learnerWorkspaceTextHy,{textContent:mode}),false);
  assert.match(
    remediation,
    /practiceVisible && isHelpEnabledMode \? question : null/,
  );
});
