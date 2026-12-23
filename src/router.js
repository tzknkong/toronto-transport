import {gunzipSync,strFromU8} from 'fflate';
import schedule from './schedule.json';
import regionalSchedule from './regional-schedule.json';
const b64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function decode64(s){
 const out=new Uint8Array((s.length*3>>2)-(s.endsWith('==')?2:s.endsWith('=')?1:0));
 const lut=new Uint8Array(128);for(let i=0;i<b64.length;i++)lut[b64.charCodeAt(i)]=i;
 for(let i=0,o=0;i<s.length;i+=4){const n=(lut[s.charCodeAt(i)]<<18)|(lut[s.charCodeAt(i+1)]<<12)|(lut[s.charCodeAt(i+2)]<<6)|lut[s.charCodeAt(i+3)];out[o++]=n>>16;out[o++]=n>>8;out[o++]=n}
 return out;
}
let datasets,data,rtCodes,regional,plannerMemo;
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function toronto(d){const p=Object.fromEntries(fmt.formatToParts(d).map(x=>[x.type,x.value]));return [p.year+p.month+p.day,+p.hour*60+ +p.minute+ +p.second/60]}
const shift=(d,n)=>{const t=new Date(Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6,8)+n));return t.toISOString().slice(0,10).replaceAll('-','')};
function inService(cal,d){if(!cal)return false;const [a,b,days,exc]=cal;if(d in exc)return exc[d];const dow=(new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+'T12:00:00Z').getUTCDay()+6)%7;return d>=a&&d<=b&&days[dow]==='1'}
function covers(feed,d){return Object.values(feed.cal).some(s=>s[0]<=d&&d<=s[1]||s[3][d]===true)}
const clock=t=>String(Math.floor((((Math.round(t)%1440)+1440)%1440)/60)).padStart(2,'0')+':'+String(((Math.round(t)%60)+60)%60).padStart(2,'0');
const liveClock=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const dist=(a,b,c,d)=>Math.hypot((a-c)*111195,(b-d)*80600);
const stationName=n=>(n.match(/^(.+? Station)\b/i)?.[1]||n).toLowerCase();
const norm=n=>n.toLowerCase().normalize('NFKC').replace(/&/g,' ').replace(/[–—-]/g,' ').replace(/[’']/g,'').replace(/\s+/g,' ').trim();
const idx=n=>n%16384, flags=n=>Math.floor(n/16384);
const areas={finch:[43.7809,-79.4150,'Finch Station'],union:[43.6453,-79.3806,'Union Station'],yonge:[43.6707,-79.3863,'Yonge–Bloor']};
function decodeOffsets(blob,wide) {
 const buf=decode64(blob);
 if(!wide)return buf;
 const result=new Uint16Array(buf.length/2);
 for(let i=0;i<result.length;i++)result[i]=buf[i*2]+256*buf[i*2+1];
 return result;
}
function setup(f,alreadyDecoded=false){
 f.byStop=f.stops.map(()=>[]);
 f.byID=new Map(f.stops.map((s,i)=>[s[0],i]));
 f.byCode=new Map();f.stations=new Map();f.tiles=new Map();
 f.patterns.forEach((p,i)=>{p[2].forEach((n,j)=>f.byStop[idx(n)].push([i,j]));if(!alreadyDecoded)p[3].forEach(v=>v[0]=decodeOffsets(v[0],f.wide))});
 f.stops.forEach((s,i)=>{
  if(s[1]){const x=f.byCode.get(s[1])||[];x.push(i);f.byCode.set(s[1],x)}
  if(!f.byStop[i].length)return;
  const k=stationName(s[2]);if(k.endsWith(' station')){const x=f.stations.get(k)||[];x.push(i);f.stations.set(k,x)}
  const t=Math.floor(s[3]*300)+','+Math.floor(s[4]*250);const x=f.tiles.get(t)||[];x.push(i);f.tiles.set(t,x);
 });
}
function neighbors(s,limit,feed=data){
 const out=[];const a=Math.floor(s[3]*300),b=Math.floor(s[4]*250),dx=Math.ceil(limit/370),dy=Math.ceil(limit/322);
 for(let i=a-dx;i<=a+dx;i++)for(let j=b-dy;j<=b+dy;j++)for(const k of feed.tiles.get(i+','+j)||[]){
  const t=feed.stops[k],d=dist(s[3],s[4],t[3],t[4]);if(d<=limit)out.push([k,d]);
 }return out
}
function grouped(i,feed=data){const s=feed.stops[i];if(!s)return [];const k=stationName(s[2]);return (feed.stations.get(k)||[i]).filter(j=>dist(s[3],s[4],feed.stops[j][3],feed.stops[j][4])<370)}
function getData(date){
 // Pick the current feed first; never show the future feed as current timetable.
 return datasets.find(d=>!d.surface&&covers(d,date))||datasets.find(d=>covers(d,date))||datasets.find(d=>!d.surface)
}
function derived(date,feed=data){let r=[];for(const n of [-1,0,1]){const d=shift(date,n);if(covers(feed,d))r.push([d,n*1440])}return r}
function lower(a,x){let l=0,h=a.length;while(l<h){const m=(l+h)>>1;if(a[m]<x)l=m+1;else h=m}return l}
function scheduleAt(i,now,date,filterRoute='',feed=data,limit=3,horizon=180){
 const g=new Map(), days=derived(date,feed);
 for(const [pi,k] of feed.byStop[i]){
  const [route,head,stops,vs]=feed.patterns[pi];
  if(k===stops.length-1 || (flags(stops[k])&1) || (filterRoute&&route!==filterRoute))continue;
  const terminal=terminalName(feed.stops[idx(stops.at(-1))]?.[2]);
  let key=route+'|'+head+'|'+terminal,row=g.get(key)||{route,head,terminal,scheduled:[]};g.set(key,row);
  for(const [o,service] of vs)for(const [s,starts] of service)for(const [d,adjust] of days){
   if(!inService(feed.cal[s],d))continue;
   const off=o[2*k+1]+adjust,at=lower(starts,now-off-.45);
   for(let j=at;j<Math.min(at+limit,starts.length);j++)if(starts[j]+off<=now+horizon)row.scheduled.push(starts[j]+off)
  }
 }
 for(const row of g.values())row.scheduled=[...new Set(row.scheduled)].sort((a,b)=>a-b).slice(0,limit);
 return [...g.values()]
}
// Later departures must belong to the same stop, direction and exact route pattern.
function laterBoardings(leg,date,feed){
 const days=derived(date,feed),out=[];
 for(const [pi,k] of feed.byStop[leg.board.i]||[]){
  const [r,h,path,variants,source]=feed.patterns[pi];
  if(r!==leg.r||h!==leg.h||k!==leg.board.k||Boolean(leg.live)!==(source==='yrt-live')||
    k>=path.length-1||(flags(path[k])&1)||path.length!==leg.full.length||
    !path.every((n,j)=>idx(n)===leg.full[j]))continue;
  for(const [offsets,services] of variants)for(const [service,starts] of services)for(const [day,adjust] of days){
   if(!inService(feed.cal[service],day))continue;
   const offset=offsets[2*k+1]+adjust;
   for(let j=lower(starts,leg.dep+0.99-offset),n=0;j<starts.length&&n<3;j++,n++){
    const at=starts[j]+offset;if(at>leg.dep+60)break;out.push(at);
   }
  }
 }
 const distinct=[];
 for(const dep of out.sort((a,b)=>a-b)){
  if(distinct.length===2)break;
  if(dep-(distinct.at(-1)??leg.dep)>=0.99)distinct.push(dep);
 }
 return distinct;
}
function routesAt(i){return [...new Set(data.byStop[i].map(([p])=>data.patterns[p][0]))].sort((a,b)=>+a-+b)}
function routeLabel(r){return data.routes[r]?.[0]||r}
function liveIDs(st){
 if(data.surface)return [st[0]];
 return (rtCodes.get(st[1])||[]).filter(s=>dist(s[3],s[4],st[3],st[4])<95).map(s=>s[0])
}
function regionalPacks(){
 if(!regional){
  regional=regionalSchedule?JSON.parse(strFromU8(gunzipSync(decode64(regionalSchedule)))):[];
  for(const pack of regional)setup(pack);
 }
 return regional;
}
function vivaStop(pack,i,meters){
 const s=pack.stops[i],routes=[...new Set(pack.byStop[i].map(([p])=>pack.patterns[p][0]))];
 return {key:s[0],code:s[1]||s[0].slice(5),name:s[2],point:s.slice(3,5),meters,agency:'Viva',
  labels:routes.map(r=>pack.routes[r][0]),i};
}
function vivaStops(point,limit=1100,max=10){
 if(!point||point.length!==2||!point.every(Number.isFinite))return [];
 const pack=regionalPacks().find(p=>p.agency==='Viva');
 if(!pack)return [];
 return neighbors(['','','',...point],limit,pack).sort((a,b)=>a[1]-b[1]).slice(0,max).map(([i,meters])=>vivaStop(pack,i,meters));
}
const nearbyRadius=1500;
function nearbySurface(point,feed,getViva=vivaStops){
 if(!feed||!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))return [];
 const ttc=neighbors(['','','',...point],nearbyRadius,feed).flatMap(([i,meters])=>{
  const st=feed.stops[i];
  const routes=[...new Set(feed.byStop[i].flatMap(([p,j])=>{
   const [route,,path]=feed.patterns[p];
   const type=String(feed.routes[route]?.[2]);
   return (type==='3'||type==='0'&&route!=='5'&&route!=='6')&&j<path.length-1&&!(flags(path[j])&1)?[route]:[];
  }))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
  return routes.length?[{key:'ttc:'+st[0],agency:'TTC',name:st[2],code:st[1]||st[0],meters,i,routes,
   labels:routes.map(r=>feed.routes[r]?.[0]||r)}]:[];
 });
 return [...ttc,...getViva(point,nearbyRadius,Infinity)].sort((a,b)=>a.meters-b.meters||a.key.localeCompare(b.key));
}
function searchViva(name){
 const q=norm(name),pack=regionalPacks().find(p=>p.agency==='Viva');
 if(q.length<2||!pack)return [];
 return pack.stops.flatMap((s,i)=>{
  const match=/^\d+$/.test(q)?(s[1]||s[0].slice(5))===q:q.split(' ').every(w=>norm(s[2]).includes(w));
  return match?[vivaStop(pack,i,null)]:[];
 }).slice(0,6);
}
function vivaDepartures(stop,now,date,includeEmpty=false,limit=3,horizon=180){
 const pack=regionalPacks().find(p=>p.agency==='Viva');
 const covered=pack&&covers(pack,date);
 if(!pack||(!includeEmpty&&!covered))return null;
 const i=pack.byID.get(stop.key);
 if(i===undefined||!stop.point||dist(...stop.point,...pack.stops[i].slice(3,5))>40)return null;
 return scheduleAt(i,now,date,'',pack,limit,horizon).filter(r=>includeEmpty||r.scheduled.length).map(r=>({...r,label:pack.routes[r.route][0],scheduled:covered?r.scheduled:[]}))
  .sort((a,b)=>a.scheduled[0]-b.scheduled[0]);
}
function vivaLiveStop(stop){
 const pack=regionalPacks().find(p=>p.agency==='Viva');
 const i=pack?.byID.get(stop.key);
 if(i===undefined||!stop.point||dist(...stop.point,...pack.stops[i].slice(3,5))>40)return null;
 return {id:pack.stops[i][0].slice(5), labels:Object.fromEntries(pack.byStop[i].flatMap(([p,k])=>{
   const [r,,path]=pack.patterns[p];
   return k<path.length-1&&!(flags(path[k])&1)?[[r.slice(5),pack.routes[r][0]]]:[];
 }))};
}
function vivaLiveTerminal(row){
 const pack=regionalPacks().find(p=>p.agency==='Viva');
 const first=pack?.byID.get('viva:'+row.id), last=pack?.byID.get('viva:'+row.terminalID);
 if(first===undefined||last===undefined)return null;
 const later=row.stopIDs??[];
 const verified=later.length>0&&pack.byStop[first].some(([pi,k])=>{
   const [r,,path]=pack.patterns[pi];
   if(r!=='viva:'+row.route||idx(path.at(-1))!==last||k>=path.length-1)return false;
   let cursor=k+1;
   for(const id of later){
    const n=pack.byID.get('viva:'+id);
    while(cursor<path.length&&idx(path[cursor])!==n)cursor++;
    if(cursor===path.length)return false;
    cursor++;
   }
   return true;
 });
 return {name:terminalName(pack.stops[last][2]),verified};
}
function getPlannerData(date){
 if(plannerMemo?.date===date)return plannerMemo.feed;
 const base=getData(date),regional=regionalPacks();
 const extra=regional.filter(pack=>covers(pack,date));
 const avail={TTC:covers(base,date),Viva:extra.some(p=>p.agency==='Viva'),'GO Bus':extra.some(p=>p.agency==='GO Bus')};
 const merged={stops:[...base.stops], routes:{...base.routes}, patterns:avail.TTC?[...base.patterns]:[],cal:avail.TTC?{...base.cal}:{},avail};
 for(const pack of extra){
  const start=merged.stops.length;
  if(start+pack.stops.length>=16384)throw Error('Too many stops in the planner network');
  merged.stops.push(...pack.stops);
  Object.assign(merged.routes,pack.routes);
  Object.assign(merged.cal,pack.cal);
  for(const [r,h,path,v] of pack.patterns)merged.patterns.push([r,h,path.map(n=>n+start),v]);
 }
 setup(merged,true);
 plannerMemo={date,feed:merged};
 return merged;
}
function searchStops(q,planner,filterRoute='',feed=data){
 const v=norm(q);if(!v)return [];
 let rows=[];const isnum=/^\d+[a-z]?$/.test(v);
 if(isnum&&!planner){for(const [r,x] of Object.entries(feed.routes))if(norm(x[0])===v)rows.push({route:r,name:x[0]+' '+x[1]})}
 const words=v.split(' ').filter(w=>!['at','and','near'].includes(w));
 if(!words.length)return [];
 const seen=new Set();
 for(let i=0;i<feed.stops.length;i++){
  if(!feed.byStop[i].length)continue;
  let s=feed.stops[i],n=norm(s[2]),group=stationName(s[2]),key=planner&&group.endsWith(' station')?(s[5]||'TTC')+'|'+group:i;
  if((isnum?(s[1]===v||s[0]===v):words.every(w=>n.includes(w)))&&(!seen.has(key)||isnum)){
   seen.add(key);rows.push({i,agency:planner?(s[5]||'TTC'):null,name:typeof key==='string'?(s[2].match(/^(.+? Station)\b/i)?.[1]||s[2]):s[2],score:n===v?0:n.startsWith(v)?1:2});
  }
 }
 return rows.sort((a,b)=>(a.score??-1)-(b.score??-1)||a.name.length-b.name.length).slice(0,12)
}
const EMPTY_POINT={name:'',i:null};
function accessStops(point,feed=data){
 if(Number.isInteger(point))return feed.byStop[point]?.length?grouped(point,feed).map(i=>[i,0]):[];
 if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))return [];
 const [lat,lon]=point;
 return neighbors(['','','',lat,lon],650,feed).sort((a,b)=>a[1]-b[1]).slice(0,24)
   .map(([i,m])=>[i,Math.ceil(m/60)]);
}
function plan(origin,dest,now,date,feed=data,includeDirect=false){
 if(!covers(feed,date))return [];
 const days=derived(date,feed);
 if(!days.length)return [];
 const starts=accessStops(origin,feed), ends=accessStops(dest,feed), goal=new Map(ends), options=[];
 if(!starts.length||!ends.length)return [];
 // Nearby street stops can be a better endpoint than a platform inside a station.
 // Count the final walk instead of inventing more rides back to the station.
 if(Number.isInteger(dest))for(const [i] of ends)for(const [j,m] of neighbors(feed.stops[i],180,feed)){
  const walk=Math.ceil(m/60)+1;
  if(walk<(goal.get(j)??Infinity))goal.set(j,walk);
 }
 const duration=feed.avail?.['GO Bus']?240:180, N=feed.stops.length;
 let prior=new Array(N);
 const access=new Map(starts),direct=new Map();
 // A named stop has the same walkable options as a pin at that stop.
 if(Number.isInteger(origin)){
  for(const [j,walk] of accessStops(feed.stops[origin].slice(3,5),feed)){
   if(walk<(access.get(j)??Infinity))access.set(j,walk);
  }
 }
 for(const [i,walk] of access)prior[i]={t:now+walk,link:null,walk};
 const serviceMap={};
 for(const [s,cal] of Object.entries(feed.cal))serviceMap[s]=days.filter(([d])=>inService(cal,d)).map(([,a])=>a);
 const nn=new Map();
 for(let rides=1;rides<=3;rides++){
  const result=new Array(N);
  for(const [r,h,path,vars,source] of feed.patterns){
   if(!path.some(n=>prior[idx(n)]&&!(flags(n)&1)))continue;
   for(const [off,sv] of vars){
    let depart=Infinity, board, arrivePrior;
    // A timing variant has identical offsets across its departures, so the
    // earliest boarded instance dominates later instances of that variant.
    for(let k=0;k<path.length;k++){
     const n=path[k], i=idx(n), mask=flags(n), at=depart+off[2*k];
     if(board!==undefined&&!(mask&2)&&at<=now+duration){
      const bestHere=at<(result[i]?.t??Infinity);
      const walk=goal.get(i),total=at+(walk??Infinity);
      const directBetter=includeDirect&&rides===1&&total<=now+duration&&total<(direct.get(r)?.t??Infinity);
      if(bestHere||directBetter){
       const resultHere={t:at,firstWalk:arrivePrior.firstWalk??arrivePrior.walk??0,link:{r,h,board,arr:i,path,end:k,dep:depart+off[2*board.k+1],at,prev:arrivePrior.link,live:source==='yrt-live'}};
       if(bestHere)result[i]=resultHere;
       if(directBetter)direct.set(r,{...resultHere,t:total,walk});
      }
     }
     if(!prior[i]||(mask&1)||k===path.length-1)continue;
     for(const [s,times] of sv)for(const offset of serviceMap[s]||[]){
      const j=lower(times,prior[i].t-off[2*k+1]-offset);
      const t=times[j]+offset;
      if(t<depart&&t+off[2*k+1]<=now+duration){depart=t;board={i,k};arrivePrior=prior[i]}
     }
    }
   }
  }
  let best;
  for(const [i,walk] of goal)if(result[i]&&result[i].t+walk<=now+duration&&(!best||result[i].t+walk<best.t))best={...result[i],walk,t:result[i].t+walk};
  if(best)options.push(itinerary(best,rides,now));
  if(rides===3)break;
  prior=new Array(N);
  for(let i=0;i<N;i++)if(result[i]){
   const p=result[i];if(p.t+2>now+duration)continue;
   if(!nn.has(i))nn.set(i,neighbors(feed.stops[i],250,feed));
   for(const [j,d] of nn.get(i)){
    const t=p.t+2+Math.ceil(d/65);if(t<(prior[j]?.t??Infinity))prior[j]={t,link:p.link,firstWalk:p.firstWalk}
   }
  }
 }
 const useful=options.filter(x=>!options.some(y=>y.rides<x.rides&&y.t<=x.t));
 if(!includeDirect)return useful;
 const seen=new Set(useful.filter(x=>x.rides===1).map(x=>x.legs[0].r));
 return [...useful,...[...direct.entries()].filter(([r])=>!seen.has(r)).map(([,entry])=>itinerary(entry,1,now))]
  .sort((a,b)=>a.t-b.t||a.rides-b.rides).slice(0,12);
}
function itinerary(best,rides,now){
 const legs=[];for(let leg=best.link;leg;leg=leg.prev){
  const {path,end,prev,...segment}=leg;
  legs.unshift({...segment,via:path.slice(leg.board.k,end+1).map(idx),full:path.map(idx)});
 }
 return {t:best.t,walk:best.walk,firstWalk:best.firstWalk,legs,rides,now};
}

function useDate(date){
 if(!datasets){
  datasets=JSON.parse(strFromU8(gunzipSync(decode64(schedule))));
  for(const d of datasets)setup(d);
  rtCodes=new Map();
  for(const st of datasets[0].stops)if(st[1]){const a=rtCodes.get(st[1])||[];a.push(st);rtCodes.set(st[1],a)}
 }
 data=getData(date);
 return data;
}
function terminalName(name){
 if(!name)return '';
 const namedStation=name.match(/([^–—]+? Station)(?: at Bus Bay.*| - (?:Subway|Streetcar) Platform.*)$/i)?.[1];
 return (namedStation||name).trim();
}
function liveTerminal(row){
 const f=datasets?.find(x=>x.surface);
 const start=f?.byID.get(row.id);
 if(!f||start===undefined||!row.terminalID)return null;
 const end=f.byID.get(row.terminalID);
 if(end===undefined)return null;
 const name=terminalName(f.stops[end][2]);
 const later=(row.stopIDs??row.next.map(([id])=>id)).map(id=>f.byID.get(id));
 const terminals=new Map();
 const matchedPaths=f.byStop[start].filter(([j,k])=>{
  const [route,,path]=f.patterns[j];
  if(route!==row.route||k>=path.length-1)return false;
  let index=k+1;
  for(const target of later){
   if(target===undefined)return false;
   for(;index<path.length&&idx(path[index])!==target;index++);
   if(index>=path.length)return false;
   index++;
  }
  terminals.set(idx(path.at(-1)),terminalName(f.stops[idx(path.at(-1))]?.[2]));
  return true;
 });
 if(matchedPaths.length&&terminals.has(end))return {name,verified:true};
 // Real-time predictions often end before the terminal. If every matching
 // route pattern agrees, distinguish the scheduled terminal from a live one.
 const uniqueNames=[...new Set([...terminals.values()].filter(Boolean))];
 if(later.length>=2&&(row.relationship??0)===0&&uniqueNames.length===1)return {name:uniqueNames[0],verified:false,planned:true};
 return {name,verified:false};
}
const surfaceStop=id=>{const f=datasets?.find(x=>x.surface);return f?.stops[f.byID.get(id)]};
export {setup,useDate,surfaceStop,liveTerminal,terminalName,getPlannerData,neighbors,toronto,covers,clock,liveClock,dist,areas,searchStops,routesAt,routeLabel,liveIDs,plan,accessStops,EMPTY_POINT,scheduleAt,grouped,idx,flags,laterBoardings,vivaStops,searchViva,vivaDepartures,vivaLiveStop,vivaLiveTerminal,nearbyRadius,nearbySurface};
