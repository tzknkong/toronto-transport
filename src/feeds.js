import {strFromU8} from 'fflate';
function pb(a){
 let i=0;const f={};
 function vi(){let r=0,m=1;for(let n=0;n<10&&i<a.length;n++){let b=a[i++];r+=(b&127)*m;if(b<128)return r;m*=128}throw Error('Invalid varint')}
 while(a&&i<a.length){let k=vi(), w=k%8, x;
 if(w===0)x=vi();else if(w===2){const n=vi();if(n>a.length-i)throw Error('Invalid length');x=a.subarray(i,i+n);i+=n}
 else if(w===5||w===1){let n=w===5?4:8;if(n>a.length-i)throw Error('Invalid word'); x=a.subarray(i,i+n);i+=n}else throw Error('Invalid wire type');
 (f[k>>3]??=[]).push(x);
 }return f
}
const field=(p,k)=>p[k]?.[0], sub=(p,k)=>pb(field(p,k)),str=(p,k)=>field(p,k)?strFromU8(field(p,k)):'';
const feed=(raw)=>{const p=pb(new Uint8Array(raw));return {time:field(sub(p,1),3),entities:p[2]??[]}};
function vehicles(raw,now){
 const p=feed(raw), results=new Map();
 if(!p.time||Math.abs(now-p.time)>180)return results;
 for(const e of p.entities){const v=sub(pb(e),4), d=sub(v,1), id=str(d,1), veh=str(sub(v,8),1);let t=field(v,5), occ=field(v,9);
 if(t&&now-t<=180&&Number.isInteger(occ)){if(id)results.set(id,occ);if(veh)results.set('@'+veh,occ)}}
 return results
}
function arrivals(raw,occ,ids,now,allDirections=false) {
 const p=feed(raw);if(!p.time||Math.abs(now-p.time)>180)throw Error('Stale upstream');
 const board=[];
 for(const e of p.entities){
 const u=sub(pb(e),3),d=sub(u,1),trip=str(d,1),route=str(d,5),vehicle=str(sub(u,3),1),vehicleLabel=str(sub(u,3),2);
 if(!trip||!route||[3,7].includes(field(d,4)))continue;
 const seq=[];
 for(const z of u[2]??[]){const x=pb(z),rel=field(x,5),a=field(sub(x,2),2),b=field(sub(x,3),2),s=str(x,4);if(s&&rel!==1&&rel!==2)seq.push([s,a||b,b||a])}
 for(let i=0;i<seq.length;i++){
 const [id,at,depart]=seq[i];
 if(!ids.has(id)||!depart||depart<now-15||depart>now+7200||i===seq.length-1)continue;
 const remaining=seq.slice(i+1);
 board.push({id,trip,route,at:depart,relationship:field(d,4)??0,direction:field(d,6),vehicleLabel,terminalID:remaining.at(-1)?.[0],stopIDs:remaining.map(([s])=>s),occ:occ.get(trip)??occ.get('@'+vehicle)??null,next:remaining.filter(([,a])=>a).map(([s,a])=>[s,a])});
 }}
 board.sort((a,b)=>a.at-b.at);
 if(allDirections)return {updated:p.time,rows:board};
 const counts={};return {updated:p.time, rows:board.filter(r=>{const key=r.route+':'+r.id;return (counts[key]=(counts[key]||0)+1)<=3}).slice(0,180)};
}
let memo={};
function upstream(k,url,life,mode,force=false){
 const cached=memo[k], age=Date.now()-(cached?.started??0);
 if(cached&&(cached.pending||age<(force?1000:life)))return cached.promise;
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),9000);const target=globalThis.location?.hostname==="127.0.0.1"?"/qa-feed/"+k:url;const p=fetch(target,{signal: controller.signal,headers:{accept:mode==='json'?'application/json':'application/octet-stream'}}).then(r=>{if(!r.ok)throw Error('Feed '+r.status);return mode==='json'?r.json():r.arrayBuffer()}).catch(e=>{if(memo[k]?.promise===p)delete memo[k];throw e}).finally(()=>{clearTimeout(timer);if(memo[k]?.promise===p)memo[k].pending=false});
 memo[k]={started:Date.now(),promise:p,pending:true};return p;
}
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',weekday:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function activeRoads(source,now){
 const parts=Object.fromEntries(fmt.formatToParts(now).map(x=>[x.type,x.value]));
 const weekday=parts.weekday, hhmm=parts.hour+':'+parts.minute;
 return (source.Closure??[]).filter(x=>{
  if(+x.expired||!(+x.startTime<=now&&now<=+x.endTime)||!['Low','Medium','High','Major','Moderate','Severe'].includes(x.currImpact)||!Number.isFinite(+x.latitude)||!Number.isFinite(+x.longitude))return false;
  const s=x['schedule'+weekday]||x.scheduleEveryday;
  return !s||! /\d\d:\d\d/.test(s)||s.split(/[;,]/).some(b=>{let [a,z]=b.match(/\d\d:\d\d/g)||[];return !a||!z||(a<=z?a<=hhmm&&hhmm<=z:hhmm>=a||hhmm<=z)});
 }).map(x=>[+x.latitude,+x.longitude,x.road,x.name,x.currImpact]);
}

const base='https://bustime.ttc.ca/gtfsrt/';
const yrtRaw=force=>upstream('yrt-tr','https://rtu.york.ca/gtfsrealtime/TripUpdates',25000,undefined,force);
export async function yrtTripFeed(force=false){
 const f=feed(await yrtRaw(force)),now=Date.now()/1000;
 if(!f.time||Math.abs(now-f.time)>120)throw Error('Stale YRT predictions');
 const trips=[];
 for(const item of f.entities){
  const u=sub(pb(item),3),d=sub(u,1),r=str(d,5),id=str(d,1);
  if(!r||!id||[3,7].includes(field(d,4)))continue;
  const updates=[];
  for(const b of u[2]??[]){
   const s=pb(b),rel=field(s,5),key=str(s,4),at=field(sub(s,2),2),dep=field(sub(s,3),2);
   if(!key||[1,2].includes(rel)||!Number.isSafeInteger(at??dep)||Math.max(at||0,dep||0)<now-60||Math.max(at||0,dep||0)>now+10800)continue;
   updates.push([key,at||dep,dep||at]);
  }
  if(updates.length>=2&&updates.every((v,i)=>v[1]<=v[2]&&(!i||v[1]>=updates[i-1][2])))trips.push({r,id,updates});
 }
 return {updated:f.time,trips};
}
export async function nearbyVivaBoard(ids,force=false){
 const raw=await yrtRaw(force);
 return arrivals(raw,new Map(),new Set(ids),Math.floor(Date.now()/1000));
}
export async function nearbyTtcBoard(ids,force=false){
 const raw=await upstream('tr',base+'trips',22000,undefined,force);
 return arrivals(raw,new Map(),new Set(ids),Math.floor(Date.now()/1000));
}
export async function stopBoard(ids,force=false){
 const [b,v]=await Promise.all([upstream('tr',base+'trips',22000,undefined,force),upstream('ve',base+'vehicles',22000,undefined,force).catch(()=>null)]);
 const now=Math.floor(Date.now()/1000);
 return arrivals(b,v?vehicles(v,now):new Map(),new Set(ids),now);
}
export async function roadBoard(force=false){
 const src=await upstream('road','https://secure.toronto.ca/opendata/cart/road_restrictions/v3?format=json',120000,'json',force);
 return activeRoads(src,Date.now())
}
export {feed,arrivals,vehicles,activeRoads};

export function parseRail(raw,now){
 const p=feed(raw);
 if(!p.time||Math.abs(now-p.time)>180)throw Error('Stale train updates');
 const trips=[];
 for(const e of p.entities){
  const u=sub(pb(e),3),d=sub(u,1),id=str(d,1),route=str(d,5);
  if(!id||!['1','2','4','5','6'].includes(route)||[3,7].includes(field(d,4)))continue;
  const stops=(u[2]??[]).map(pb).flatMap(s=>{
   const id=str(s,4),at=field(sub(s,3),2)??field(sub(s,2),2);
   return id&&at&&![1,2].includes(field(s,5))?[{id,at,sequence:field(s,1)??0}]:[];
  }).sort((a,b)=>a.sequence-b.sequence);
  if(stops.length)trips.push({id,route,stops});
 }
 return {trips,updated:p.time};
}
export async function railFeed(force=false){
 const raw=await upstream('rail','https://gtfsrt.ttc.ca/trips/subway?format=binary',18000,undefined,force);
 return parseRail(raw,Math.floor(Date.now()/1000));
}

export function parseBusPositions(raw,now){
 const p=feed(raw);
 if(!p.time||Math.abs(now-p.time)>120)throw Error('Stale vehicle feed');
 const out=[];
 for(const entity of p.entities){
  const v=sub(pb(entity),4),trip=sub(v,1),point=sub(v,2),time=field(v,5),id=str(sub(v,8),1),r=str(trip,5),t=str(trip,1);
  if(!id||(!r&&!t)||!time||Math.abs(now-time)>120)continue;
  const float=n=>{const b=field(point,n);return b?.length===4?new DataView(b.buffer,b.byteOffset,4).getFloat32(0,true):NaN};
  const lat=float(1),lon=float(2);
  if(lat<43.45||lat>44.5||lon< -80||lon> -78.75||!Number.isFinite(lat)||!Number.isFinite(lon))continue;
  out.push({id,trip:t,route:r,direction:field(trip,6),point:[lat,lon],time});
 }
 return {updated:p.time,rows:out};
}
export async function busStopPredictions(agency,ids,force=false){
 const raw=agency==='TTC'?await upstream('tr',base+'trips',22000,undefined,force):await yrtRaw(force);
 return arrivals(raw,new Map(),new Set(ids),Math.floor(Date.now()/1000),true);
}
export async function busPositions(agency,force=false){
 const [raw,trips]=await Promise.all([agency==='TTC'?upstream('ve',base+'vehicles',22000,undefined,force):
  upstream('yrt-ve','https://rtu.york.ca/gtfsrealtime/VehiclePositions',25000,undefined,force),
  (agency==='TTC'?upstream('tr',base+'trips',22000,undefined,force):yrtRaw(force)).catch(()=>null)]);
 const now=Math.floor(Date.now()/1000),positions=parseBusPositions(raw,now),found=[];
 const updates=trips?feed(trips):null;
 if(updates?.time&&Math.abs(now-updates.time)<=150){
  const visible=new Set(positions.rows.map(v=>v.trip));
  for(const item of updates.entities){
   const u=sub(pb(item),3),d=sub(u,1),id=str(d,1),route=str(d,5);
   if(!route||!visible.has(id)||[3,7].includes(field(d,4)))continue;
   const stops=(u[2]??[]).map(pb).filter(s=>field(s,5)!==1).map(s=>str(s,4)).filter(Boolean);
   if(stops.length>1)found.push({id,route,stops});
  }
 }
 return {...positions,trips:found};
}

