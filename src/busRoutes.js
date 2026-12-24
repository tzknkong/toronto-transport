
import {gunzipSync,strFromU8} from 'fflate';
import packed from './bus-route-catalogue.json';
import {decode64,setup} from './router';
let cached;
function catalogue(){
 if(!cached){
  const [ttc,yrt,routes,stops,ttcRoutes={},ttcStops=[],surface={},surfaceRoutes={},surfaceStops=[]]=JSON.parse(strFromU8(gunzipSync(decode64(packed))));
  const byCode=new Map();
  for(const s of surfaceStops)if(s[1]){if(!byCode.has(s[1]))byCode.set(s[1],[]);byCode.get(s[1]).push(s)}
  cached={ttc,yrt,routes,ttcRoutes,surface,surfaceRoutes,surfaceStops:new Map(surfaceStops.map(s=>[s[0],s])),byCode,stops:new Map(stops.map(s=>[s[0],s])),ttcStops:new Map(ttcStops.map(s=>[s[0],s]))};
 }
 return cached;
}
// The regional timetable is Viva-only. Reuse our existing YRT route
// catalogue for local-bus discovery without downloading another stop pack.
let localYrtStops;
function yrtLocalStops(){
 if(localYrtStops)return localYrtStops;
 const c=catalogue(), boardable=new Map();
 for(const [route,paths] of Object.entries(c.yrt)){
  const meta=c.routes[route];
  if(!meta||String(meta[2])!=='3'||/^VIVA\b/i.test(meta[1]))continue;
  for(const path of paths)for(const id of path[2].slice(0,-1)){
   const routes=boardable.get(id)??{};
   routes[route]=String(meta[0]);boardable.set(id,routes);
  }
 }
 localYrtStops=new Map();
 for(const [id,routeLabels] of boardable){
  const item=c.stops.get(id);if(!item)continue;
  const [,code,name,lat,lon]=item;
  localYrtStops.set('viva:'+id,{key:'viva:'+id,code:code||id,name,point:[lat/1e5,lon/1e5],
   agency:'Viva',labels:Object.values(routeLabels),localRouteLabels:routeLabels});
 }
 return localYrtStops;
}
export function nearbyYrtStops(point,limit,max,scheduledStops){
 if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))return [];
 const rows=new Map(scheduledStops.map(s=>[s.key,s]));
 for(const stop of yrtLocalStops().values()){
  const meters=Math.hypot((stop.point[0]-point[0])*111195,(stop.point[1]-point[1])*80600);
  if(meters>limit)continue;
  const current=rows.get(stop.key);
  if(!current)rows.set(stop.key,{...stop,meters});
  else if(Math.hypot((current.point[0]-stop.point[0])*111195,(current.point[1]-stop.point[1])*80600)<=40)
   rows.set(stop.key,{...current,localRouteLabels:stop.localRouteLabels});
 }
 return [...rows.values()].sort((a,b)=>a.meters-b.meters||a.key.localeCompare(b.key)).slice(0,max);
}
export function yrtStopRef(stop){
 const known=yrtLocalStops().get(stop.key);
 if(!known||!stop.point||!stop.localRouteLabels||
  Math.hypot((known.point[0]-stop.point[0])*111195,(known.point[1]-stop.point[1])*80600)>40)return null;
 return {id:raw(known.key),labels:known.localRouteLabels};
}
export function ordered(known,wanted){
 if(wanted.length<2)return false;
 let n=0;
 for(const id of known){if(id===wanted[n])n++;if(n===wanted.length)return true}
 return false;
}
const raw=id=>String(id??'').replace(/^(?:yrt|viva|ttc-surface):/,'');
const family=r=>/^(?:viva|yrt):/.test(r)?'yrt':'ttc';
function matchedShape(shapes,ids){
 if(ids.length<2)return null;
 const first=ids[0],last=ids.at(-1);
 const eligible=shapes.filter(s=>ordered(s[2],ids));
 return eligible.sort((a,b)=>
   Number(b[2][0]===first&&b[2].at(-1)===last)-Number(a[2][0]===first&&a[2].at(-1)===last)
   ||a[2].length-b[2].length)[0]??null;
}
function unpack(points){
 const out=[];for(let i=0;i+1<points.length;i+=2)out.push([points[i]/1e5,points[i+1]/1e5]);return out;
}
export function clipRideShape(shape,stops){
 if(shape.length<2||stops.length<2)return stops;
 const sq=(a,b)=>((a[0]-b[0])*111000)**2+((a[1]-b[1])*81000)**2;
 const hits=[];
 for(const point of stops){
  const start=hits.at(-1)?.i??0;
  let best=null;
  for(let i=start;i<shape.length-1;i++){
   const a=shape[i],b=shape[i+1],dy=b[0]-a[0],dx=b[1]-a[1],ny=dy*111000,nx=dx*81000;
   const lo=i===start?(hits.at(-1)?.t??0):0,u=ny*ny+nx*nx;
   const t=u?Math.min(1,Math.max(lo,((point[0]-a[0])*111000*ny+(point[1]-a[1])*81000*nx)/u)):lo;
   const p=[a[0]+t*dy,a[1]+t*dx],e=sq(point,p);
   if(!best||e<best.e)best={i,t,p,e};
  }
  if(!best||best.e>110**2)return stops;
  hits.push(best);
 }
 const a=hits[0],b=hits.at(-1);
 const path=[stops[0],a.p,...shape.slice(a.i+1,b.i+1),b.p,stops.at(-1)];
 const length=points=>points.slice(1).reduce((sum,p,i)=>sum+Math.sqrt(sq(p,points[i])),0);
 return length(path)>1.65*length(stops)+300?stops:path;
}
function alternate(shapes,active){
 const out=[];
 for(const s of shapes){
  if(s===active||s[3]===active?.[3]||out.some(a=>a[0]===s[0]&&a[2].at(-1)===s[2].at(-1)))continue;
  out.push(s);if(out.length===3)break;
 }
 return out;
}
// The City publishes separate schedule and BusTime ID namespaces. Translate only
// through the shared public stop code and a close coordinate; never compare bare IDs.
export function busLiveID(stop,agency){
 if(agency!=='TTC')return raw(stop?.[0]);
 if(!stop)return '';
 const c=catalogue();
 if(stop[0].startsWith('ttc-surface:'))return raw(stop[0]);
 const [lat,lon]=stop.slice(3,5).map(x=>x*1e5);
 let best=null,dist=70;
 for(const s of c.byCode.get(stop[1])??[]){
  const d=Math.hypot(lat-s[3],.73*(lon-s[4]));if(d<dist){dist=d;best=s[0]}
 }
 return best??'';
}
export function busRouteLayers(graph,leg){
 const full=(leg.full??leg.via??[]).map(i=>graph.stops[i]).filter(Boolean);
 if(full.length<2)return null;
 const c=catalogue(),isTtc=family(leg.r)==='ttc',ra=raw(leg.r),subset=(leg.via??[]).map(i=>graph.stops[i]).filter(Boolean);
 const mapped=rows=>rows.map(s=>busLiveID(s,isTtc?'TTC':'YRT'));
 const exact=rows=>rows.map(s=>raw(s[0]));
 let shapes=isTtc?c.surface[ra]??[]:c.yrt[ra]??[],isSurface=isTtc;
 let ids=mapped(full);
 let picked=matchedShape(shapes,ids)??matchedShape(shapes,mapped(subset));
 if(isTtc&&!picked){isSurface=false;shapes=c.ttc[ra]??[];ids=exact(full);picked=matchedShape(shapes,ids)??matchedShape(shapes,exact(subset))}
 const approximate=!picked||!ordered(picked[2],ids);
 const selected=picked?unpack(picked[3]):full.map(s=>s.slice(3,5));
 const via=subset.map(s=>s.slice(3,5));
 const ridden=picked&&via.length>1?clipRideShape(selected,via):via;
 const other=alternate(shapes,picked).map(s=>unpack(s[3]));
 const source=isTtc?(isSurface?c.surfaceStops:c.ttcStops):c.stops;
 const stopRows=picked?.[2].map(id=>{
  const s=source.get(id);return s?[isTtc?(isSurface?'ttc-surface:'+id:id):'yrt:'+id,s[1],s[2],s[3]/1e5,s[4]/1e5,isTtc?'TTC':'YRT']:null;
 }).filter(Boolean)??full;
 return {selected,ridden,other,approximate,stopRows,direction:picked?.[0],board:graph.stops[leg.board.i]?.slice(3,5),exit:graph.stops[leg.arr]?.slice(3,5),
  boardName:graph.stops[leg.board.i]?.[2],exitName:graph.stops[leg.arr]?.[2],terminal:picked?.[1]||leg.h||full.at(-1)?.[2]};
}
export function withLiveYrt(base,snapshot,day,minute,stampMs){
 if(!snapshot||Math.abs(snapshot.updated-stampMs/1000)>120||!snapshot.trips?.length)return base;
 const cat=catalogue(),stops=[...base.stops],routes={...base.routes},patterns=[...base.patterns],byKey=new Map(base.byID);
 const liveService='live-yrt:'+day, cal={...base.cal,[liveService]:[day,day,'0000000',{[day]:true}]};
 const normalized=ms=>minute+(ms*1000-stampMs)/60000;
 let count=0;const seen=new Set();
 for(const trip of snapshot.trips){
  const meta=cat.routes[trip.r],shapes=cat.yrt[trip.r],points=trip.updates;
  if(!meta||!shapes||!Array.isArray(points)||points.length<2||seen.has(trip.id))continue;
  const selected=matchedShape(shapes,points.map(p=>p[0]));
  if(!selected||points.some(p=>!cat.stops.has(p[0])))continue;
  if(points.some((p,k)=>!Number.isFinite(p[1])||!Number.isFinite(p[2])||p[2]<p[1]||k&&p[1]<points[k-1][2]))continue;
  const baseTime=normalized(points[0][1]);
  if(baseTime<minute-2||normalized(points.at(-1)[1])>minute+181)continue;
  const viva=/^VIVA\b/i.test(meta[1]);
  const route=(viva?'viva:':'yrt:')+trip.r;
  const need=new Set(points.map(p=>p[0]).filter(id=>!byKey.has('viva:'+id)&&!byKey.has('yrt:'+id)));
  if(stops.length+need.size>=16384)break;
  const path=points.map(([id])=>{
   const key=byKey.has('viva:'+id)?'viva:'+id:byKey.has('yrt:'+id)?'yrt:'+id:(viva?'viva:':'yrt:')+id;
   if(!byKey.has(key)){
    const [,code,name,lat,lon]=cat.stops.get(id);
    byKey.set(key,stops.length);stops.push([key,code,name,lat/1e5,lon/1e5,viva?'Viva':'YRT']);
   }
   return byKey.get(key);
  });
  routes[route]??=[meta[0],meta[1],meta[2],viva?'Viva':'YRT'];
  const times=points.flatMap(p=>[normalized(p[1])-baseTime,normalized(p[2])-baseTime]);
  patterns.push([route,selected[1]||meta[1],path,[[times,[[liveService,[baseTime]]]]],'yrt-live']);
  seen.add(trip.id);count++;
 }
 if(!count)return base;
 const graph={stops,routes,patterns,cal,avail:base.avail,hasLiveYrt:true};
 setup(graph,true);
 return graph;
}
export function journeyKey(trip){
 return trip.legs.map(l=>[l.r,l.board.i,l.arr,Math.round(l.dep)].join(':')).join('/');
}

let cachedDirectory;
const dirText=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function busDirectory(){
 if(cachedDirectory)return cachedDirectory;
 const c=catalogue(),results=[];
 const add=(agency,table,shapes)=>{for(const [id,meta] of Object.entries(table)){
  if(!['0','3'].includes(String(meta[2]))||!shapes[id]?.some(p=>p[2].length>1))continue;
  const operator=agency==='TTC'?'TTC':/^VIVA\b/i.test(meta[1])?'Viva':'YRT';
  const route=operator==='Viva'?String(meta[0]).replace(/^./,c=>c.toUpperCase()):String(meta[0]);
  const type=String(meta[2])==='0'?'Streetcar':'Bus';
  results.push({id,route,type,agency:operator,name:meta[1]||route,key:operator+':'+id});
 }};
 const ttcShapes={...c.ttc,...c.surface};
 add('TTC',{...c.ttcRoutes,...c.surfaceRoutes},ttcShapes);
 add('YRT',c.routes,c.yrt);
 return cachedDirectory=results.sort((a,b)=>Number(a.agency!=='TTC')-Number(b.agency!=='TTC')||
  a.route.localeCompare(b.route,'en',{numeric:true}));
}
export function filterBusDirectory(rows,query){
 const text=dirText(query),terms=text.split(' ').filter(Boolean);
 if(!terms.length)return rows;
 const code=t=>t.replace(/^0+(?=\d)/,'');
 const number=/^\d+[a-z]*$/;
 const codes=terms.filter(t=>number.test(t)).map(code);
 return rows.map(r=>{
  const route=code(dirText(r.route));
  const value=dirText([r.route,r.name,r.type,r.agency].join(' ')),words=value.split(' ');
  const hit=terms.every(t=>number.test(t)?route.startsWith(code(t))||words.some(w=>w.startsWith(t)):value.includes(t));
  return hit?{r,exact:codes.includes(route)}:null;
 }).filter(Boolean).sort((a,b)=>Number(b.exact)-Number(a.exact)).map(x=>x.r);
}
export function busDirectoryDirections(item){
 return busFromArrival(item.agency,item.id,[],null,null,'directory');
}
// The All routes board uses only the published departure terminal of each branch.
// GPS is intentionally irrelevant here; Nearby has its own stop discovery.
export function directoryTerminalCandidates(item){
 return busDirectoryDirections(item).map(m=>({...m,distance:0}));
}
export function busFromArrival(agency,route,ids,prediction,terminal,options=false){
 const c=catalogue(),isTtc=agency==='TTC',routeID=raw(route);
 const key=isTtc?routeID:(agency==='Viva'?'viva:':'yrt:')+routeID;
 const directory=options==='directory',surface=isTtc&&!!c.surface[routeID]?.length;
 const shapes=(isTtc?(surface?c.surface:directory?c.ttc:c.surface):c.yrt)[routeID]??[];
 const meta=(isTtc?(surface?c.surfaceRoutes:directory?c.ttcRoutes:c.surfaceRoutes):c.routes)[routeID];
 const source=isTtc?(surface?c.surfaceStops:c.ttcStops):c.stops;
 if(!meta)return options?[]:null;
 const at=ids.map(raw);
 const clean=s=>String(s??'').trim().toLowerCase();
 const scored=[];
 for(const p of shapes){
  const i=directory?(p[2].length>=2?0:-1):p[2].findIndex((id,j)=>at.includes(id)&&j<p[2].length-1);
  if(i<0)continue;
  const end=source.get(p[2].at(-1))?.[2];
  if(options){scored.push([p,i,0]);continue}
  if(prediction){
   if(prediction.direction!=null&&String(prediction.direction)!==p[0])continue;
   const path=[prediction.id,...(prediction.stopIDs??[])].map(raw);
   if(path.length<2||!ordered(p[2],path))continue;
   scored.push([p,i,p[2].at(-1)===path.at(-1)?2:1]);
  }else if(terminal){
   if(![end,p[1],end?.split(/ at Bus Bay/i)[0]].some(name=>clean(name)===clean(terminal)))continue;
   scored.push([p,i,2]);
  }else scored.push([p,i,0]);
 }
 scored.sort((a,b)=>b[2]-a[2]||b[0][2].length-a[0][2].length);
 if(!scored.length)return options?[]:null;
 if(!options&&scored.some(x=>x[2]===scored[0][2]&&(x[0][0]!==scored[0][0][0]||x[0][2].at(-1)!==scored[0][0][2].at(-1))))return null;
 function make([p,board]){
 const stops=p[2].map(id=>{const s=source.get(id);return s?[isTtc?(surface?'ttc-surface:'+id:id):'yrt:'+id,s[1],s[2],s[3]/1e5,s[4]/1e5,agency]:null});
 if(stops.some(s=>!s))return null;
 const full=stops.map((_,i)=>i);
 const suffix=agency==='Viva'?meta[0].replace(/^./,x=>x.toUpperCase()):meta[0];
 return {graph:{stops,routes:{[key]:[...meta,agency]}},leg:{r:key,h:p[1],full,via:full.slice(board),board:{i:board},arr:full.at(-1)},
  name:agency+' '+suffix,terminal:p[1]||stops.at(-1)[2],direction:p[0]};
 }
 if(!options)return make(scored[0]);
 const seen=new Set();return scored.filter(([p])=>{const k=p[0]+'|'+p[2].at(-1);if(seen.has(k))return false;seen.add(k);return true}).slice(0,12).map(make).filter(Boolean);
}


export function widgetPatterns(record){
 if(family(record.route)!=='ttc')return [];
 const shapes=catalogue().surface[raw(record.route)]??[];
 return shapes.length>60?[]:shapes.map(s=>({direction:String(s[0]),stops:s[2].map(String)}));
}
export function busTripFits(record,focus,sequence){
 const ids=sequence.filter(Boolean);
 if(ids.length<2||!focus.stopRows?.length)return false;
 const isTtc=family(record.route)==='ttc',c=catalogue();
 const expected=focus.stopRows.map(s=>busLiveID(s,isTtc?'TTC':'YRT'));
 if(!ordered(expected,ids))return false;
 const end=expected.at(-1);
 if(end&&ids.at(-1)===end)return true;
 // BusTime may omit the destination from an update. Use a partial path only if
 // every compatible published branch has this direction and this destination.
 if(!isTtc||!end||focus.direction==null)return false;
 const relevant=(c.surface[raw(record.route)]??[]).filter(s=>ordered(s[2],ids));
 const ended=relevant.filter(s=>s[2].at(-1)===ids.at(-1));
 const plausible=ended.length?ended:relevant;
 return plausible.length>0&&plausible.every(s=>s[0]===focus.direction&&s[2].at(-1)===end);
}


let mapIndex;
export function mapBusStops(point,radius=1400,limit=100){
 if(!point?.every(Number.isFinite))return [];
 if(!mapIndex){
  mapIndex=new Map();
  const c=catalogue(),vivaIDs=new Set();
  for(const [r,v] of Object.entries(c.routes))if(/^VIVA\b/i.test(v[1]))for(const shape of c.yrt[r]??[])for(const id of shape[2])vivaIDs.add(id);
  for(const [agency,source] of [['TTC',c.surfaceStops],['YRT',c.stops]])for(const s of source.values()){
   const [id,code,name,lat,lng]=s,a=lat/1e5,b=lng/1e5,key=(agency==='TTC'?'ttc-surface:':'yrt:')+id;
   const tile=Math.floor(a*100)+'/'+Math.floor(b*100);
   const rows=mapIndex.get(tile)??[];rows.push({key,id,code,name,point:[a,b],agency:agency==='YRT'&&vivaIDs.has(id)?'Viva':agency});mapIndex.set(tile,rows);
  }
 }
 const [a,b]=point,r=Math.max(100,Math.min(radius,4500)),rows=[];
 for(let i=Math.floor((a-r/111000)*100);i<=Math.floor((a+r/111000)*100);i++)
  for(let j=Math.floor((b-r/80000)*100);j<=Math.floor((b+r/80000)*100);j++)
   for(const s of mapIndex.get(i+'/'+j)??[]){
    const meters=Math.hypot((s.point[0]-a)*111000,(s.point[1]-b)*80000);if(meters<=r)rows.push({...s,meters});
   }
 return rows.sort((x,y)=>x.meters-y.meters).slice(0,limit);
}

