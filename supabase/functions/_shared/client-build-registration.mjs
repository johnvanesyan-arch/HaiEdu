import {diagnosticCapability} from './client-failure-summary.mjs';
export const BUILD_REGISTRATION_SCOPE='bf22-browser-build';
const headers={'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'};
const reject=status=>new Response(JSON.stringify({error:'registration_unavailable'}),{status,headers});
// Exactly one 64-character build number. Nothing else can be chosen or returned.
async function readBuild(request){
  const length=Number(request.headers.get('content-length'));
  if(length>256)return null;
  const reader=request.body?.getReader();if(!reader)return null;
  const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>256)return null;chunks.push(value);}}
  finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
  const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}
  try{
    const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    return value&&Object.keys(value).join(',')==='buildId'&&typeof value.buildId==='string'&&/^[a-f0-9]{64}$/.test(value.buildId)?value.buildId:null;
  }catch{return null;}
}
export function createBuildRegistrationHandler({mode=()=> 'off',secret=()=>'',register,now=Date.now}={}){
  let running=false,last=-Infinity;
  return async request=>{
    if(request.method!=='POST'||new URL(request.url).search)return reject(405);
    if(mode()!=='observe')return reject(503);
    if(!await diagnosticCapability(request,secret()))return reject(401);
    if(running||now()-last<5000)return reject(429);
    running=true;last=now();
    try{
      const build=await readBuild(request);
      if(!build)return reject(400);
      const outcome=await register(build);
      if(outcome==='limited')return reject(429);
      if(outcome!=='registered')return reject(503);
      return new Response(JSON.stringify({scope:BUILD_REGISTRATION_SCOPE,registered:true}),{status:200,headers});
    }catch{return reject(503);}finally{running=false;}
  };
}
