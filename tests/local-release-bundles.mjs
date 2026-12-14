// Each call creates fresh esbuild graphs in memory. No new route is enabled.
import assert from 'node:assert/strict';
import {offlineBundles,stagingFunctions} from '../scripts/build-staging-functions.mjs';
import {inventory,verify} from '../scripts/check-local-release.mjs';

verify();
const {sdk}=inventory();
const entries=Object.entries(sdk.handlersBySourceVersion).flatMap(([version,names])=>
  names.map(name=>[name,version])).sort(([a],[b])=>a<b?-1:a>b?1:0);
const routes=entries.map(([name])=>name);
assert.equal(routes.length,new Set(routes).size);
const first=await offlineBundles(routes);
const second=await offlineBundles(routes);
assert.deepEqual(first.map(row=>row.name),routes);
assert.deepEqual(first,second);
console.log('handler,source_sdk,offline_sdk,staged,bundle_sha256');
for(const [i,{name,sha256,sdkVersion}] of first.entries()){
  const declared=entries[i][1];
  assert.equal(sdkVersion,sdk.stagingResolution[declared],name);
  assert.match(sha256,/^[0-9a-f]{64}$/);
  console.log([name,declared,sdkVersion,stagingFunctions.includes(name),sha256].join(','));
}
