import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile,chmod} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
export const stagingFunctions=Object.keys(JSON.parse(await readFile(path.join(root,'tests/fixtures/staging-services.json'),'utf8')));
// Local, offline resolution only. Keep source declarations and the staging
// gateway's route list independent of the package comparison.
const sdkModules={
  '2.118.0':'@supabase/supabase-js',
  '2.57.4':'supabase-staging-2-57-4',
  '2.95.0':'supabase-staging-2-95-0',
};
export const sdkResolution=Object.freeze({'2':'2.118.0','2.118.0':'2.118.0','2.57.4':'2.57.4','2.95.0':'2.95.0'});

export async function offlineBundles(names,output=null) {
  const lock=JSON.parse(await readFile(path.join(root,'package-lock.json'),'utf8'));
  for(const [version,module] of Object.entries(sdkModules)){
    const dir='node_modules/'+module;
    const installed=JSON.parse(await readFile(path.join(root,dir,'package.json'),'utf8'));
    if(lock.packages[dir]?.version!==version||installed.version!==version)throw Error('review_staging_sdk_pin');
  }
  const records=[];
  const egress=await readFile(path.join(root,'tests/fixtures/staging-egress.js'),'utf8');
  for(const name of names) {
    if(!/^[a-z][a-z0-9-]+$/.test(name))throw Error('invalid_handler_name');
    let sdkVersion;
    const result=await build({absWorkingDir:root,entryPoints:[`supabase/functions/${name}/index.ts`],bundle:true,
      platform:'browser',format:'esm',target:'es2022',write:false,metafile:true,legalComments:'eof',banner:{js:egress},
      plugins:[{name:'reviewed-offline-sdk',setup(plugin){plugin.onResolve({filter:/^npm:/},async args=>{
        const version=/^npm:@supabase\/supabase-js@([0-9.]+)$/.exec(args.path)?.[1];
        if(!Object.hasOwn(sdkResolution,version))throw Error('unreviewed_staging_dependency');
        if(sdkVersion && sdkVersion!==sdkResolution[version])throw Error('multiple_sdk_versions');
        sdkVersion=sdkResolution[version];
        return plugin.resolve(sdkModules[sdkVersion],{resolveDir:root,kind:'import-statement'});
      });}}]});
    if(Object.values(result.metafile.outputs).some(x=>x.imports.length))throw Error('staging_bundle_must_be_offline');
    const bytes=result.outputFiles[0].contents;
    if(!sdkVersion||!Object.keys(result.metafile.inputs).some(file=>file.startsWith('node_modules/'+sdkModules[sdkVersion]+'/')))
      throw Error('missing_sdk_in_bundle: '+name);
    if(output){
      await mkdir(path.join(output,name),{recursive:true});await writeFile(path.join(output,name,'index.ts'),bytes);
      // Containers drop DAC override; only non-secret code is mounted readable.
      await chmod(path.join(output,name),0o755);await chmod(path.join(output,name,'index.ts'),0o644);
    }
    const inputs={};for(const input of Object.keys(result.metafile.inputs).sort())inputs[input]=createHash('sha256').update(await readFile(path.join(root,input))).digest('hex');
    inputs['tests/fixtures/staging-egress.js']=createHash('sha256').update(egress).digest('hex');
    records.push({name,sha256:createHash('sha256').update(bytes).digest('hex'),inputs,sdkVersion});
  }
  return records;
}

export async function buildStagingFunctions(output) {
  await mkdir(output,{recursive:true});await chmod(output,0o755);
  const records=await offlineBundles(stagingFunctions,output);
  await mkdir(path.join(output,'gateway'),{recursive:true});
  await writeFile(path.join(output,'gateway/index.ts'),await readFile(path.join(root,'tests/fixtures/staging-gateway.ts')));
  await chmod(path.join(output,'gateway'),0o755);await chmod(path.join(output,'gateway/index.ts'),0o644);
  await writeFile(path.join(output,'services.json'),await readFile(path.join(root,'tests/fixtures/staging-services.json')));
  await chmod(path.join(output,'services.json'),0o644);
  await writeFile(path.join(output,'source-manifest.json'),JSON.stringify(records,null,2)+'\n');
  return records;
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if(process.argv.length!==3)throw Error('Expected owned temporary output directory');
  await buildStagingFunctions(path.resolve(process.argv[2]));
  console.log(`Built ${stagingFunctions.length} offline local function bundles from unchanged application source.`);
}
