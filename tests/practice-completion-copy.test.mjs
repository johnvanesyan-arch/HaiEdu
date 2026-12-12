import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {uiText} from "../web/interface-locale.mjs";
import {learningPagesTextHy} from "../web/learning-pages-copy.hy.mjs";

const source = await readFile(new URL("../web/practice.js", import.meta.url), "utf8");
const copy=(key,value)=>{assert.ok(source.includes(`uiText("${key}",`));assert.equal(learningPagesTextHy[key],value);};

test("Practice completion uses learner-facing Armenian instead of raw completion codes", () => {
  copy("learn.pages.practice.renderCompletion.061","Հմտությունը յուրացված է");
  copy("learn.pages.practice.renderCompletion.064","հմտության յուրացումը հաստատվել է։");
  copy("learn.pages.practice.renderCompletion.062","Դուք բավարար արդյունք ցույց տվեցիք այս հմտության վերաբերյալ, ուստի վարժանքն ավարտվեց նախատեսված առավելագույն {planned} հարցից շուտ։ Ձեր գիտելիքը հետագայում կրկին կստուգվի ինքնուրույն առաջադրանքներով։");
  copy("learn.pages.practice.renderCompletion.052","{answered} հարց");
  assert.match(source,/uiText\("learn\.pages\.practice\.renderCompletion\.052",\{answered:`\$\{answered\}`\},learningPagesTextHy\)/);
  assert.equal(uiText("learn.pages.practice.renderCompletion.052",{answered:"7"},learningPagesTextHy),"7 հարց");
  assert.match(source,/uiText\("learn\.pages\.practice\.renderCompletion\.074",\{reason:`\$\{message\.reason\}`\}/);
  assert.doesNotMatch(source, /Ավարտման պատճառ՝ \$\{reason\}/);
});
