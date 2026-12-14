import {staticInterfaceSource} from "./fixtures/static-interface-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {mappedErrorLabel,errorTextHy} from '../web/interface-errors.hy.mjs';
import {isTerminalAuthError} from '../web/account-signout.mjs';

const migration = readFileSync("supabase/migrations/20261001070000_content_revision_preserve_draft_misconceptions.sql", "utf8");
const editor = staticInterfaceSource("web/content.js");
const ux = readFileSync("web/ux.js", "utf8");

test("content revisions preserve an already-attached draft misconception", () => {
  assert.match(migration, /mc\.status = 'draft'[\s\S]*existing\.item_id = v_item\.id/);
  assert.match(migration, /count\(\*\) = 1 then max\(mc\.code\)/);
  assert.match(migration, /mc\.status <> 'retired'/);
});

test("editor retains the current misconception code even when it is not active yet", () => {
  assert.match(editor, /existingOnly: true/);
  assert.match(editor, /m\.titleHy \|\| "Ընթացիկ կապակցում"/);
  assert.match(editor, /response instanceof Response[\s\S]*response\.clone\(\)\.json/);
});

test("generic Edge Function errors no longer falsely claim account suspension", () => {
  const error=new Error('Edge Function returned a non-2xx status code');
  assert.equal(isTerminalAuthError(error),false);
  assert.equal(mappedErrorLabel({},[error.message],errorTextHy.operationRetry),'Գործողությունը չհաջողվեց։ Ստուգեք տվյալները և կրկին փորձեք։');
  assert.doesNotMatch(ux,/friendlyErrors|localizeNode/,'shared UX must not rewrite arbitrary content as an account diagnostic');
});
