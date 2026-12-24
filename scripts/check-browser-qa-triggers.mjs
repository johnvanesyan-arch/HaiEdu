import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// These production acceptance workflows are deliberately main-only. This check
// routes relevant changes to existing QA; it does not turn live QA into a PR
// test, attest the deployed revision, or replace isolated browser acceptance.
export const browserQaTargets = [
  {workflow:".github/workflows/mobile-browser-qa.yml",entries:["web/index.html","web/course.html","web/teacher.html","scripts/mobile-browser-acceptance.mjs","docs/qa/additional-programme-fixtures.json"],runner:"scripts/mobile-browser-acceptance.mjs"},
  {workflow:".github/workflows/teacher-feedback-acceptance.yml",entries:["web/teacher.html","web/course.html","web/privacy.html","scripts/teacher-feedback-acceptance.mjs","docs/qa/additional-programme-fixtures.json"],runner:"scripts/teacher-feedback-acceptance.mjs"},
  {
    workflow: ".github/workflows/resource-assignments-acceptance.yml",
    entries: ["web/index.html", "web/resource-library.html", "web/teacher.html", "web/teacher-workflows.html", "scripts/resource-assignments-acceptance.mjs", "docs/qa/additional-programme-fixtures.json"],
    runner: "scripts/resource-assignments-acceptance.mjs",
  },
  {
    workflow: ".github/workflows/english-unit3-pilot-read-acceptance.yml",
    entries: ["web/index.html", "web/course.html", "scripts/english-unit3-pilot-read-acceptance.mjs",
      "docs/content/english-7-unit-03-configuration-summary.json", "docs/content/english-7-unit-03-release-decision.json",
      "docs/content/english-7-unit-03-read-contract.json", "docs/qa/additional-programme-fixtures.json",
      "docs/qa/english-unit3-fixture-plan.json"],
    runner: "scripts/english-unit3-pilot-read-acceptance.mjs",
    activationEvidence: "docs/evidence/english-7-unit-03-pilot-activation.json",
  },
  {
    workflow: ".github/workflows/english-unit2-pilot-read-acceptance.yml",
    entries: ["web/index.html", "web/course.html", "scripts/english-unit2-pilot-read-acceptance.mjs",
      "docs/content/english-7-unit-02-configuration-summary.json", "docs/content/english-7-unit-02-release-decision.json",
      "docs/content/english-7-unit-02-read-contract.json", "docs/qa/additional-programme-fixtures.json"],
    runner: "scripts/english-unit2-pilot-read-acceptance.mjs",
    activationEvidence: "docs/evidence/english-7-unit-02-pilot-activation.json",
  },
  {
    workflow: ".github/workflows/english-unit1-pilot-read-acceptance.yml",
    entries: ["web/index.html", "web/course.html", "scripts/english-unit1-pilot-read-acceptance.mjs"],
    runner: "scripts/english-unit1-pilot-read-acceptance.mjs",
    activationEvidence: "docs/evidence/english-7-unit-01-pilot-activation.json",
  },
  {
    workflow: ".github/workflows/chapter-vi-pilot-read-acceptance.yml",
    entries: ["web/index.html", "web/course.html", "web/teacher.html", "scripts/chapter-vi-pilot-read-acceptance.mjs"],
    runner: "scripts/chapter-vi-pilot-read-acceptance.mjs",
    activationEvidence: "docs/evidence/chapter-vi-pilot-activation-20261020.json",
  },
  {
    workflow: ".github/workflows/chapter-v-pilot-read-acceptance.yml",
    entries: ["web/index.html", "web/course.html", "scripts/chapter-v-pilot-read-acceptance.mjs"],
    runner: "scripts/chapter-v-pilot-read-acceptance.mjs",
    activationEvidence: "docs/evidence/chapter-v-pilot-activation-20261019.json",
  },
  {
    workflow: ".github/workflows/chapter-iv-pilot-read-acceptance.yml",
    entries: ["web/index.html", "web/course.html", "scripts/chapter-iv-pilot-read-acceptance.mjs"],
    runner: "scripts/chapter-iv-pilot-read-acceptance.mjs",
    activationEvidence: "docs/evidence/chapter-iv-pilot-activation-20261018.json",
  },
  {
    workflow: ".github/workflows/chapter-iii-pilot-read-acceptance.yml",
    entries: ["web/index.html", "web/course.html", "scripts/chapter-iii-pilot-read-acceptance.mjs"],
    runner: "scripts/chapter-iii-pilot-read-acceptance.mjs",
    activationEvidence: "docs/evidence/chapter-iii-pilot-activation-20261017.json",
  },
  {
    workflow: ".github/workflows/sprint-14-actions-qa.yml",
    entries: ["web/teacher.html", "web/teacher-workflows.html", "web/school-admin.html", "web/school-teacher.html", "scripts/sprint-14-actions.mjs"],
    runner: "scripts/sprint-14-actions.mjs",
  },
  {
    workflow: ".github/workflows/sprint-14d-analytics-qa.yml",
    entries: ["web/account-access.html", "web/school-admin.html", "web/admin.html", "scripts/sprint-14d-analytics-qa.mjs"],
    runner: "scripts/sprint-14d-analytics-qa.mjs",
  },
];

function attribute(tag, name) {
  return tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i"))?.[1];
}

// Follow the repository's static local imports, re-exports, literal dynamic
// imports, stylesheet links and CSS imports. Remote CDN modules are not files
// in this repository. Computed imports/URLs still require consumer review.
export function localReferences(filename, source) {
  const refs = [];
  if (filename.endsWith(".html")) {
    for (const [tag] of source.matchAll(/<script\b[^>]*>/gi)) {
      const src = attribute(tag, "src");
      if (src) refs.push(src);
    }
    for (const [tag] of source.matchAll(/<link\b[^>]*>/gi)) {
      const rel=attribute(tag,"rel")?.toLowerCase().split(/\s+/)??[];
      if (rel.includes("stylesheet") || (rel.includes("preload")&&attribute(tag,"as")?.toLowerCase()==="font")) {
        const href = attribute(tag, "href");
        if (href) refs.push(href);
      }
    }
  } else if (/\.[cm]?[jt]s$/.test(filename)) {
    for (const match of source.matchAll(/\b(?:import|export)\b\s*(?:[^"'`;]*?\bfrom\s*)?["']([^"']+)["']/g)) refs.push(match[1]);
    for (const match of source.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g)) refs.push(match[1]);
  } else if (filename.endsWith(".css")) {
    for (const match of source.matchAll(/@import\s+(?:url\(\s*)?["']([^"']+)["']/g)) refs.push(match[1]);
    for (const match of source.matchAll(/url\(\s*["']?([^"')\s]+\.(?:ttf|woff2)(?:[?#][^"')\s]*)?)["']?\s*\)/gi)) refs.push(match[1]);
  }
  const documentUrl = /\.(?:html|css)$/.test(filename);
  return [...new Set(refs.filter((ref) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\?)/i.test(ref)) return false;
    // HTML/CSS URLs such as "widget.js" are local relative files; JavaScript
    // bare specifiers such as "some-package" belong to the package resolver.
    return documentUrl || ref.startsWith("./") || ref.startsWith("../") || ref.startsWith("/");
  })
    .map((ref) => {
      const clean = ref.split(/[?#]/, 1)[0];
      const resolved = ref.startsWith("/")
        ? path.posix.join("web", clean.slice(1))
        : path.posix.normalize(path.posix.join(path.posix.dirname(filename), clean));
      if (resolved === ".." || resolved.startsWith("../")) throw new Error(`Dependency escapes repository: ${filename} -> ${ref}`);
      return resolved;
    }))];
}

export async function collectDependencies(root, entries) {
  const sources = new Map();
  async function visit(filename) {
    if (sources.has(filename)) return;
    const raw = await readFile(path.join(root, filename));
    const source = /\.(?:ttf|woff2)$/i.test(filename) ? "" : raw.toString("utf8");
    sources.set(filename, source);
    for (const dependency of localReferences(filename, source)) await visit(dependency);
    const generatedInputs={"web/supabase-browser.bundle.mjs":["web/supabase-browser.mjs","scripts/build-browser-sdk.mjs","package.json","package-lock.json"],"web/teacher-dependencies.bundle.mjs":["web/teacher-dependencies.mjs","scripts/build-teacher-entry.mjs","package.json","package-lock.json"],"web/teacher-startup.bundle.mjs":["web/teacher-startup.mjs","scripts/build-teacher-entry.mjs","package.json","package-lock.json"]};
    for(const dependency of generatedInputs[filename]??[])await visit(dependency);
  }
  for (const entry of entries) await visit(entry);
  return sources;
}

// Only the small literal subset used by these workflows is accepted. Fail
// closed on new trigger syntax rather than silently skipping its meaning.
export function assertProductionQaConcurrency(source) {
  const block = source.match(/^concurrency:\s*\n([\s\S]*?)(?=^\S|(?![\s\S]))/m)?.[1] ?? '';
  if (!/^  group: sprint-14-isolation-qa\s*$/m.test(block) ||
      !/^  cancel-in-progress: false\s*$/m.test(block) || !/^  queue: max\s*$/m.test(block)) {
    throw new Error("Production fixture workflows must retain their non-cancelling shared concurrency group and queue: max");
  }
}

// Cover manual-only and scheduled suites as well as browser path triggers:
// every workflow using the designated fixture registry shares the same lock.
export async function checkProductionQaConcurrency(root) {
  const directory = path.join(root, '.github/workflows');
  const checked = [];
  for (const filename of (await readdir(directory)).sort()) {
    if (!/\.ya?ml$/.test(filename)) continue;
    const source = await readFile(path.join(directory, filename), 'utf8');
    if (!source.includes('QA_TENANT_FIXTURES_JSON')) continue;
    try { assertProductionQaConcurrency(source); }
    catch (error) { throw new Error(`${filename}: ${error.message}`); }
    checked.push(filename);
  }
  return checked;
}

export function mainPushPaths(source) {
  if (/^  pull_request(?:_target)?:/m.test(source)) throw new Error("Production acceptance must not receive PR credentials");
  const push = source.match(/^  push:\s*\n([\s\S]*?)(?=^  \S|^\S|(?![\s\S]))/m)?.[1];
  if (!push || !/^    branches:\s*\[main\]\s*$/m.test(push)) throw new Error("Production acceptance must push only from main");
  if (!source.split("\n").some((line) => /^(?:- )?run: test "\$GITHUB_REF" = refs\/heads\/main$/.test(line.trim()))) {
    throw new Error("Reviewed-main execution guard missing");
  }
  assertProductionQaConcurrency(source);
  const pathsBlock = push.match(/^    paths:\s*\n([\s\S]*?)(?=^    \S|(?![\s\S]))/m)?.[1];
  if (!pathsBlock) throw new Error("Main push must declare dependency paths");
  return pathsBlock.split("\n").filter((line) => line.trim() && !line.trim().startsWith("#")).map((line) => {
    const item = line.match(/^      - (?:'([^']+)'|"([^"]+)"|([^\s]+))\s*$/);
    if (!item) throw new Error(`Unsupported workflow path syntax: ${line.trim()}`);
    return item[1] ?? item[2] ?? item[3];
  });
}

function globRegex(pattern) {
  let expression = "^";
  for (let i = 0; i < pattern.length; i += 1) {
    const character = pattern[i];
    if (character === "*" && pattern[i + 1] === "*") {
      i += 1;
      if (pattern[i + 1] === "/") { i += 1; expression += "(?:.*/)?"; }
      else expression += ".*";
    } else if (character === "*") expression += "[^/]*";
    else if (character === "?") expression += "[^/]";
    else if (/[\[\]{}+]/.test(character)) throw new Error(`Unsupported workflow path glob: ${pattern}`);
    else expression += character.replace(/[.()^$|\\]/g, "\\$&");
  }
  return new RegExp(`${expression}$`);
}

export function pathCovered(filename, patterns) {
  let covered = false;
  for (const pattern of patterns) {
    const negative = pattern.startsWith("!");
    if (globRegex(negative ? pattern.slice(1) : pattern).test(filename)) covered = !negative;
  }
  return covered;
}

export async function checkBrowserQaTriggers(root, targets = browserQaTargets) {
  const results = [];
  for (const target of targets) {
    const workflow = await readFile(path.join(root, target.workflow), "utf8");
    const patterns = mainPushPaths(workflow);
    const commands = workflow.split("\n").map((line) => line.trim().replace(/^- /, ""));
    const waitCommand = commands.indexOf("run: node scripts/wait-for-production-release.mjs");
    const runnerCommand = commands.indexOf(`run: node ${target.runner}`);
    if (waitCommand < 0 || runnerCommand < waitCommand) {
      throw new Error(`${target.workflow} must verify the production frontend revision before live QA`);
    }
    // A prepared release has no live chapter to accept. Its first trigger is
    // the verified activation record. Once that record exists, require the
    // complete dependency graph below in the same activation change.
    if (target.activationEvidence) {
      let activated = true;
      try { await readFile(path.join(root, target.activationEvidence)); }
      catch (error) { if (error.code === 'ENOENT') activated = false; else throw error; }
      if (!activated) {
        const activationGuard = commands.indexOf(`run: test -f ${target.activationEvidence}`);
        if (patterns.length !== 1 || patterns[0] !== target.activationEvidence || activationGuard < 0 || activationGuard > waitCommand) {
          throw new Error(`${target.workflow} must remain activation-only during preparation`);
        }
        results.push({ workflow: target.workflow, prepared: true, dependencyCount: 0, missing: [] });
        continue;
      }
    }
    const sources = await collectDependencies(root, target.entries);
    const required = new Set([...sources.keys(), target.workflow, "scripts/wait-for-production-release.mjs", "scripts/stamp-release.mjs", "scripts/build-web-assets.mjs", "scripts/check-web-archive.mjs", "scripts/verify-built-release.mjs", "web-build/current.json", "package.json", "package-lock.json", "vercel.json"]);
    const apiEntries = new Set();
    for (const [filename, source] of sources) {
      if (!filename.startsWith("scripts/")) continue;
      // Literal API targets used by the runner or its imported QA helpers.
      for (const match of source.matchAll(/["'`](?:\/functions\/v1\/)?((?:get|manage|redeem)-[a-z][a-z0-9-]*)["'`]/g)) {
        apiEntries.add(`supabase/functions/${match[1]}/index.ts`);
      }
    }
    // Authentication/context helpers are bundled into these API entrypoints.
    // Follow their real imports so removing shared-code trigger coverage fails.
    for (const filename of (await collectDependencies(root, [...apiEntries])).keys()) required.add(filename);
    const missing = [...required].filter((filename) => !pathCovered(filename, patterns)).sort();
    results.push({ workflow: target.workflow, dependencyCount: required.size, missing });
  }
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  try {
    const queues = await checkProductionQaConcurrency(root);
    console.log(`${queues.length} designated-fixture workflows retain shared serialization and queue: max.`);
    const results = await checkBrowserQaTriggers(root);
    for (const result of results) {
      if (result.missing.length) {
        console.error(`${result.workflow} omits ${result.missing.join(", ")}`);
        process.exitCode = 1;
      } else console.log(result.prepared ? `${result.workflow}: prepared; live QA requires verified activation and expanded dependency triggers.` : `${result.workflow}: ${result.dependencyCount} dependency paths covered; production QA remains main-only.`);
    }
  } catch (error) {
    console.error(`Browser QA trigger coverage failed: ${error.message}`);
    process.exitCode = 1;
  }
}
