import shapes from './rail-shapes.json';
import {dist,idx,scheduleAt} from './router';
export const railLabels={
 '1':['Yonge–University','#dba70e','#282008'],
 '2':['Bloor–Danforth','#16814d','#fff'],
 '4':['Sheppard','#8750aa','#fff'],
 '5':['Eglinton','#d66a23','#fff'],
 '6':['Finch West','#168e93','#fff'],
};
export function stationTitle(s){
 return s?.[2]?.replace(/\s+-\s+.*$|\s+LRT Platform.*$|\s+(?:East|West|North|South)bound Platform.*$|\s+Station$/gi,'').replace(/ Station$/i,'')??'';
}
export function railLines(data){
 return Object.entries(railLabels).flatMap(([id,[name,color,contrast]])=>{
  const paths=new Map();
  for(const [r,head,path] of data.patterns)if(r===id&&data.routes[r]?.[2]!=='3'){
   const terminal=stationTitle(data.stops[idx(path.at(-1))]);
   if(!terminal)continue;
   const old=paths.get(terminal);
   if(!old||old.length<path.length)paths.set(terminal,path);
  }
  const directions=[...paths].sort((a,b)=>b[1].length-a[1].length).slice(0,2).map(([terminal,path])=>({
   terminal,stops:path.map(x=>data.stops[idx(x)]),indices:path.map(idx),
  }));
  return directions.length&&shapes[id]?[{id,name,color,contrast,directions,shape:shapes[id]}]:[];
 });
}
function closestStation(stops,location,boardOnly=true){
 return stops.reduce((best,s,k)=>{
  if(boardOnly&&k===stops.length-1)return best;
  const meters=dist(location[0],location[1],s[3],s[4]);
  return best&&best.meters<=meters?best:{index:k,meters,stop:s};
 },null);
}
export function railSelection(line,at){
 const all=line.directions.map((dir,d)=>({...closestStation(dir.stops,at),d}));
 const best=all.sort((a,b)=>a.meters-b.meters)[0];
 return best;
}
export function directionsOf(line,trip){
 const ids=trip.stops.map(x=>x.id);
 return line.directions.flatMap((dir,d)=>{
  const order=new Map(dir.stops.map((s,i)=>[s[0],i]));
  const hits=ids.map(s=>order.get(s)).filter(i=>i!==undefined);
  return hits.length&&hits.every((k,j)=>!j||k>=hits[j-1]) ? [{d,hits}] : [];
 }).sort((a,b)=>b.hits.length-a.hits.length);
}
export function tripForDirection(line,trip,d){
 if(trip.route!==line.id)return false;
 const all=directionsOf(line,trip);
 return all[0]?.d===d&&(!all[1]||all[0].hits.length>all[1].hits.length);
}
export function trainArrivals(line,d,k,feed,date,t,now){
 const dir=line.directions[d], st=dir.stops[k]; if(!st||k>=dir.stops.length-1)return [];
 const live=(feed?.trips??[]).flatMap(trip=>{
  if(!tripForDirection(line,trip,d))return [];
  const upcoming=trip.stops.find(o=>o.id===st[0]);
  if(!upcoming||upcoming.at<now-15||upcoming.at>now+7200)return [];
  const byId=new Map(dir.stops.map(s=>[s[0],s]));
  const last=trip.stops.at(-1);
  const atTerminal=last?.id===dir.stops.at(-1)?.[0];
  return [{live:true,t:Math.max(0,Math.ceil((upcoming.at-now)/60)),at:upcoming.at,trip,
   destination:atTerminal?stationTitle(byId.get(last.id)):dir.terminal}];
 }).sort((a,b)=>a.at-b.at);
 const times=scheduleAt(dir.indices[k],t,date,line.id).filter(x=>stationTitle(['','',x.terminal])===dir.terminal).flatMap(x=>x.scheduled);
 const extra=[...new Set(times)].sort((a,b)=>a-b)
  .filter(n=>!live.some(x=>Math.abs(x.at-(now+(n-t)*60))<110)&&(!live.length||n>t+(live.at(-1).at-now)/60))
  .map(n=>({live:false,t:Math.max(0,Math.ceil(n-t)),destination:dir.terminal}));
 return [...live,...extra].slice(0,3);
}
export function trainLocation(dir,trip,now){
 if(!trip)return null;
 const byID=new Map(dir.stops.map(s=>[s[0],s]));
 const sequence=trip.stops.filter(s=>byID.has(s.id));
 const j=sequence.findIndex(s=>s.at>=now);
 if(j<0)return null;
 const next=sequence[j], a=sequence[j-1], span=next.at-(a?.at??0);
 // Only estimate between adjacent timetable locations that actually bracket now.
 const nextStop=byID.get(next.id), prev=byID.get(a?.id);
 const nextIndex=dir.stops.indexOf(nextStop), prevIndex=dir.stops.indexOf(prev);
 if(a&&span>0&&span<=8*60&&now>=a.at&&nextIndex===prevIndex+1){
  return {kind:'estimate',prev,next:nextStop,ratio:(now-a.at)/span};
 }
 return {kind:'next-stop',next:nextStop};
}
export function railPoint(shape,location){
 if(!location)return null;
 const coords=s=>[s[3],s[4]];
 if(!location.prev)return coords(location.next);
 const xy=p=>[p[1]*80600,p[0]*111195];
 const trail=shape.map(xy);
 const lens=[0];
 trail.slice(1).forEach((p,i)=>lens.push(lens[i]+Math.hypot(p[0]-trail[i][0],p[1]-trail[i][1])));
 function closest(s){
  const [x,y]=xy(coords(s));let best=[Infinity,0];
  trail.slice(1).forEach(([bx,by],i)=>{
   const [ax,ay]=trail[i],u=bx-ax,v=by-ay;
   const portion=Math.max(0,Math.min(1,((x-ax)*u+(y-ay)*v)/(u*u+v*v||1)));
   const error=Math.hypot(x-ax-portion*u,y-ay-portion*v);
   if(error<best[0])best=[error,lens[i]+portion*(lens[i+1]-lens[i])];
  });
  return best[1];
 }
 const a=closest(location.prev), b=closest(location.next), m=a+(b-a)*location.ratio;
 const i=Math.max(1,lens.findIndex(n=>n>=m)), f=(m-lens[i-1])/(lens[i]-lens[i-1]||1);
 return shape[i-1].map((v,j)=>v+f*(shape[i][j]-v));
}

