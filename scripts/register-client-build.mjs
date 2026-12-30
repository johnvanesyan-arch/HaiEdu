// Registers the page build committed on main, so its error reports are accepted.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {eligibleEvent} from './observe-production.mjs';
import {buildRegistration} from './client-failure-build-registration.mjs';
const endpoint='https://xzyjvwiiibuarpotppid.supabase.co/functions/v1/register-client-failure-build';
export function registrationEnabled(environment,event){
 if(!eligibleEvent(environment,event)||environment.BF22_CLIENT_FAILURE_ALERTS!=='true')return false;
 return environment.GITHUB_EVENT_NAME!=='workflow_dispatch'||event.inputs?.mode==='notify';
}
export async function registerBuild(manifest,key,{fetchImpl=fetch}={}){
 if(!/^[a-f0-9]{64}$/.test(key??''))throw Error('build_registration_configuration');
 buildRegistration(manifest); // Refuses anything but a complete committed build manifest.
 const response=await fetchImpl(endpoint,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify({buildId:manifest.buildId})});
 await response.body?.cancel();
 if(response.status!==200)throw Error('build_registration_status_'+response.status);
 return manifest.buildId;
}
// Fixed words and a status number only: this log is public.
export function registrationFailure(error){
 if(error?.name==='TimeoutError')return 'timeout';
 const status=/^build_registration_status_([1-5][0-9]{2})$/.exec(error?.message??'')?.[1];
 return status?'status_'+status:'unavailable';
}
export async function main(environment=process.env){
 const event=JSON.parse(await readFile(environment.GITHUB_EVENT_PATH,'utf8'));
 if(!registrationEnabled(environment,event))throw Error('build_registration_disabled');
 const manifest=JSON.parse(await readFile(new URL('../web-build/current.json',import.meta.url),'utf8'));
 console.log('BF22_BUILD_REGISTERED '+await registerBuild(manifest,environment.BF22_CLIENT_FAILURE_SUMMARY_KEY));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{await main();}catch(error){console.error('BF22_BUILD_REGISTRATION_ERROR '+registrationFailure(error));process.exitCode=1;}
}
