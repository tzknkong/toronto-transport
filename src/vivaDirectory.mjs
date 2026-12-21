import {strToU8} from "fflate";
export const KEY='toronto-next.viva-stops.v1';
export const MAX_BYTES=128*1024;
const DAY=86400000, MANIFEST_MAX=2048;
export const VIVA_MANIFEST=process.env.EXPO_PUBLIC_VIVA_STOPS_MANIFEST;
const id=/^[A-Za-z0-9_.:-]{1,72}$/;
const revision=/^[a-f0-9]{64}$/;
const day=/^20\d\d-\d\d-\d\d$/;
const sizeOf=s=>strToU8(s).byteLength;
const label=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
export function validDirectory(d){
 if(d?.schema!==1||!revision.test(d.revision)||!day.test(d.sourceDate)||!Array.isArray(d.stops)||d.stops.length<1||d.stops.length>2000)return false;
 const unique=new Set();
 return d.stops.every(s=>{
  if(!Array.isArray(s)||s.length!==6)return false;
  const [key,code,name,lat,lon,routes]=s;
  if(typeof key!=='string'||!key.startsWith('viva:')||!id.test(key)||unique.has(key)||typeof code!=='string'||!id.test(code)||!label(name,120)||
     !Number.isFinite(lat)||lat<43||lat>45||!Number.isFinite(lon)||lon< -81||lon> -78||
     !Array.isArray(routes)||routes.length<1||routes.length>16||!routes.every(r=>label(r,48)))return false;
  unique.add(key);return true;
 });
}
const normalize=s=>s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const stop=([key,code,name,lat,lon,labels],meters)=>({key,code,name,point:[lat,lon],labels,meters,agency:'Viva'});
export function directoryNearby(directory,point,limit,max){
 if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))return [];
 return directory.stops.map(s=>[s,Math.hypot((s[3]-point[0])*111195,(s[4]-point[1])*80600)])
  .filter(([,distance])=>distance<=limit).sort((a,b)=>a[1]-b[1]).slice(0,max).map(([s,d])=>stop(s,d));
}
export function directorySearch(directory,query){
 const q=normalize(query);
 if(q.length<2)return [];
 return directory.stops.filter(s=>/^\d+$/.test(q)?s[1]===q:q.split(' ').every(word=>normalize(s[2]).includes(word)))
  .slice(0,6).map(s=>stop(s,null));
}
function readState(raw){
 if(typeof raw!=='string'||sizeOf(raw)>MAX_BYTES)return {};
 try{
  const s=JSON.parse(raw);
  return {checkedAt:Number.isFinite(s.checkedAt)?s.checkedAt:0, directory:validDirectory(s.directory)?s.directory:null};
 }catch{return {}}
}
async function jsonAt(url,fetcher,limit,signal){
 const r=await fetcher(url.href,{signal,redirect:'error',headers:{Accept:'application/json'},cache:'no-cache'});
 if(!r.ok||r.url&&new URL(r.url).origin!==url.origin)throw Error('Viva stop service unavailable');
 const n=Number(r.headers?.get('content-length'));
 if(n>limit)throw Error('Viva stop download too large');
 const s=await r.text();
 if(sizeOf(s)>limit)throw Error('Viva stop download too large');
 return JSON.parse(s);
}
export function createVivaRefresh({storage,fetcher=fetch,manifest=VIVA_MANIFEST,now=Date.now}){
 let inFlight;
 return function refresh(onDirectory=()=>{}){
  if(inFlight)return inFlight;
  inFlight=(async()=>{
   let state;
   try{state=readState(await storage.getItem(KEY))}catch{state={}}
   onDirectory(state.directory??null);
   if(!manifest)return {status:'disabled'};
   const stamp=now(), elapsed=stamp-(state.checkedAt??0);
   if(elapsed>=0&&elapsed<DAY&&state.checkedAt)return {status:'throttled'};
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
   let result='offline';
   try{
    const index=new URL(manifest);
    if(index.protocol!=='https:'||index.username||index.password||index.search||index.hash)throw Error('HTTPS stop manifest required');
    const m=await jsonAt(index,fetcher,MANIFEST_MAX,controller.signal);
    if(m?.schema!==1||!revision.test(m.revision)||!day.test(m.sourceDate))throw Error('Invalid stop manifest');
    if(state.directory?.revision===m.revision){result='unchanged'}
    else{
     if(state.directory&&m.sourceDate<state.directory.sourceDate)throw Error('Older stop directory');
     const url=new URL('viva-stops.'+m.revision+'.json',index);
     const next=await jsonAt(url,fetcher,MAX_BYTES,controller.signal);
     if(!validDirectory(next)||next.revision!==m.revision||next.sourceDate!==m.sourceDate)throw Error('Invalid stop directory');
     const payload=JSON.stringify({checkedAt:stamp,directory:next});
     if(sizeOf(payload)>MAX_BYTES)throw Error('Stop cache limit');
     await storage.setItem(KEY,payload);
     onDirectory(next);
     return {status:'updated',bytes:sizeOf(payload)};
    }
   }catch{/* keep last known good directory */}
   finally{clearTimeout(timer)}
   try{await storage.setItem(KEY,JSON.stringify({checkedAt:stamp,directory:state.directory??null}))}catch{/* storage unavailable */}
   return {status:result};
  })().finally(()=>{inFlight=undefined});
  return inFlight;
 };
}
