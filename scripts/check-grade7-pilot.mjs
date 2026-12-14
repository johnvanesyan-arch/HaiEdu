// Reproduce local technical evidence only. No production runner, migration,
// account or learner activation is involved. Use a checkout with npm ci and
// Playwright Chromium installed. Private packet checks are separate opt-ins.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const present=process.argv.length===3&&process.argv[2]==='--present';
const mastery=present||(process.argv.length===3&&process.argv[2]==='--mastery');
if(!mastery&&process.argv.length!==2)throw Error('Usage: node scripts/check-grade7-pilot.mjs [--mastery|--present]');

const nodeFiles=mastery
  ? ['algebra','armenian','mastery','preview'].map(name=>'tests/phase45-'+name+'.test.mjs')
  : ['inventory','algebra','armenian','english','unit1-inventory','physics'].map(name=>'tests/phase4-'+name+'.test.mjs');
const browserFiles=mastery
  ? ['tests/browser/phase45-mastery.browser.test.mjs']
  : ['phase4-algebra','phase4-physics','phase4-practice','phase3-subjects','phase3-course-return','written-work']
    .map(name=>'tests/browser/'+name+'.browser.test.mjs');
if(present){
  nodeFiles.push('tests/phase5-story.test.mjs');
  browserFiles.push('tests/browser/phase5-presentation.browser.test.mjs');
}
const env={};
for(const key of ['PATH','HOME','TMPDIR','LANG','XDG_CACHE_HOME','PLAYWRIGHT_BROWSERS_PATH'])
  if(process.env[key])env[key]=process.env[key];

function run(args,compiled=false){
  execFileSync(process.execPath,args,{cwd:root,stdio:'inherit',env:compiled?{...env,YEAR_COMPILED:'1'}:env});
}

console.log('Grade 7 technical rehearsal • local schools only');
run(['node_modules/typescript/bin/tsc','-p','tsconfig.json']);
run(['scripts/build-web-assets.mjs']);
const build=JSON.parse(readFileSync(new URL('../web-build/current.json',import.meta.url))).buildId;
run(['--test','--test-concurrency=1',...nodeFiles]);
run(['--test','--test-concurrency=1',...browserFiles],true);
console.log('Local Grade 7 technical checks passed for build '+build);
const report=present?'phase-5-release-20261214':mastery?'phase-45-review-mastery-20261214':'phase-4-grade-7-20261214';
console.log('The formal pilot remains on hold. See docs/'+report+'.md for coverage and missing evidence.');
