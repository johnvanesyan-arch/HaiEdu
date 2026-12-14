// Local institutional registry adapter. Inject the existing authenticated
// national command handler for a synthetic master. No file or network access.
import {createHash} from 'node:crypto';

const version='haiedu-school-regions-v1';
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail=code=>{throw new Error(code)};
const exact=(value,keys)=>value!==null&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype&&
  Reflect.ownKeys(value).length===keys.length&&keys.every(key=>{
    const field=Object.getOwnPropertyDescriptor(value,key);
    return field?.enumerable&&Object.hasOwn(field,'value');
  });

// Copy only exact JSON data before the first await. Neither order nor
// progress changes the reviewed target. No caller-chosen receipt IDs.
function readManifest(manifest){
  if(!exact(manifest,['version','links'])||manifest.version!==version)fail('invalid_manifest');
  const {links}=manifest;
  if(!Array.isArray(links)||links.length<1||links.length>50||
    Reflect.ownKeys(links).length!==links.length+1)fail('invalid_manifest');
  const targets=new Map();
  for(let i=0;i<links.length;i++){
    const row=Object.getOwnPropertyDescriptor(links,i)?.value;
    if(!exact(row,['schoolId','regionId'])||!uuid(row.schoolId)||!uuid(row.regionId))fail('invalid_link');
    if(targets.has(row.schoolId))fail('duplicate_school');
    targets.set(row.schoolId,row.regionId);
  }
  return targets;
}

function requestId(fingerprint,schoolId){
  // UUIDv8 with 122 bits from this reviewed mapping. A retry after an
  // interrupted response has the same identity as the original request.
  const hex=hash([version,'linkSchool',fingerprint,schoolId]);
  const variant=(8+(parseInt(hex[16],16)&3)).toString(16);
  return [hex.slice(0,8),hex.slice(8,12),'8'+hex.slice(13,16),
    variant+hex.slice(17,20),hex.slice(20,32)].join('-');
}

async function invoke(call,command){
  try{return await call(command)}
  catch{fail('directory_interrupted')}
}

export async function previewDirectoryImport(call,manifest){
  const targets=readManifest(manifest);
  const directory=await invoke(call,{op:'directory'});
  if(directory?.scope!=='master')fail('master_required');
  if(!Array.isArray(directory.regions)||directory.regions.length>100)fail('invalid_directory');
  const regions=new Map();
  for(const r of directory.regions){
    if(!uuid(r?.id)||typeof r.name!=='string'||!r.name.trim()||regions.has(r.id))fail('invalid_directory');
    regions.set(r.id,r.name);
  }
  for(const regionId of targets.values())if(!regions.has(regionId))fail('unknown_region');

  // The master directory pages unmapped schools first. Complete every
  // lookup before linking, since a link changes this pagination order.
  const seen=new Set();
  const links=[];
  for(let offset=0;links.length<targets.size;offset+=25){
    if(offset>=1000)fail('directory_page_limit');
    const page=await invoke(call,{op:'schools',regionId:null,offset});
    if(!Array.isArray(page?.schools)||typeof page.hasMore!=='boolean'||page.schools.length>25||
      (page.hasMore&&page.schools.length!==25))fail('invalid_directory');
    for(const s of page.schools){
      if(!uuid(s?.id)||typeof s.name!=='string'||!s.name.trim()||seen.has(s.id)||
        (s.regionId!==null&&!regions.has(s.regionId)))fail('invalid_directory');
      seen.add(s.id);
      const regionId=targets.get(s.id);
      if(!regionId)continue;
      if(s.regionId!==null&&s.regionId!==regionId)fail('school_already_assigned');
      links.push({schoolId:s.id,school:s.name,regionId,region:regions.get(regionId),linked:s.regionId!==null});
    }
    if(!page.hasMore)break;
  }
  if(links.length!==targets.size)fail('unknown_school');
  links.sort((a,b)=>a.schoolId<b.schoolId?-1:1);
  const fingerprint=hash([version,links.map(s=>[s.schoolId,s.school,s.regionId,s.region])]);
  return {fingerprint,links,remaining:links.filter(s=>!s.linked).length};
}

export async function confirmDirectoryImport(call,manifest,approval){
  if(!exact(approval,['confirm','fingerprint'])||approval.confirm!=='linkSchools'||
    typeof approval.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(approval.fingerprint))
    fail('confirmation_required');
  const expected=approval.fingerprint;
  const {fingerprint,links,remaining}=await previewDirectoryImport(call,manifest);
  if(fingerprint!==expected)fail('preview_changed');
  // One immutable school link per transaction. Stop at the first uncertain
  // receipt. A repeat rechecks the directory, including already linked rows.
  let linked=0;
  for(const {schoolId,regionId} of links.filter(s=>!s.linked).slice(0,10)){
    const result=await invoke(call,{op:'linkSchool',schoolId,regionId,requestId:requestId(fingerprint,schoolId)});
    if(result?.schoolId!==schoolId||result.regionId!==regionId)fail('directory_interrupted');
    linked++;
  }
  return {fingerprint,total:links.length,linked,remaining:remaining-linked,complete:remaining===linked};
}
