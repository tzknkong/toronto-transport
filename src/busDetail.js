
import {covers,dist,scheduleAt,toronto,terminalName,vivaDepartures} from './router';
import {arrivalBoard} from './arrivalBoard';
import {busFromArrival,busLiveID,busTripFits} from './busRoutes';
import {savedBusKey} from './savedBuses.mjs';

export const rawBusID=id=>String(id??'').replace(/^(?:viva|yrt):/,'');
const keyText=s=>String(s??'').trim().toLowerCase();
export const agencyOf=record=>record.meta[3]==='TTC'?'TTC':'YRT';
export const stopOf=record=>record.stops[record.board];
export const routeStopID=(stop,record)=>busLiveID(stop,agencyOf(record))||rawBusID(stop?.[0]);
export const stopIDOf=record=>busLiveID(stopOf(record),agencyOf(record));
export const stopKeyOf=(stop,record)=>savedBusKey(record.route,record.terminal,routeStopID(stop,record));
const timetableTerminal=focus=>terminalName(focus.stopRows?.at(-1)?.[2]);
export function reboard(record,focus,stop){
 const selectedIndex=focus.stopRows.indexOf(stop);
 const position=selectedIndex>=0?selectedIndex:focus.stopRows.findIndex(s=>routeStopID(s,record)===routeStopID(stop,record));
 if(position<0||position===focus.stopRows.length-1)return null;
 // Preserve the route geometry; changing the boarding stop changes the saved identity, not direction.
 const stops=focus.stopRows.map(s=>[String(s[0]),String(s[1]??''),s[2],s[3],s[4],s[5]??'']);
 const priorExit=routeStopID(record.stops[record.exit],record);
 let exit=stops.findIndex((s,i)=>i>position&&routeStopID(s,record)===priorExit);
 if(exit<0)exit=stops.length-1;
 return {...record,key:savedBusKey(record.route,record.terminal,stops[position][0]),stops,board:position,exit};
}
export function sameDirection(row,record,focus){
 if(rawBusID(record.route)!==row.route||stopIDOf(record)!==row.id)return false;
 if(row.direction!=null&&focus.direction&&String(row.direction)!==String(focus.direction))return false;
 return busTripFits(record,focus,[row.id,...(row.stopIDs??[])]);
}
// Per-stop ETAs are from the next matching vehicle, never a speed or traffic guess.
export function busStopEstimates(record,focus,source,ms){
 const estimates=new Map();
 if(!record||!focus||!source||Math.abs(ms/1000-source.updated)>150)return estimates;
 const row=source.rows.filter(r=>r.at>=ms/1000-15&&r.at<=ms/1000+7200&&sameDirection(r,record,focus))
  .sort((a,b)=>a.at-b.at)[0];
 if(!row||!row.next?.length)return estimates;
 const pos=focus.stopRows.findIndex(s=>routeStopID(s,record)===stopIDOf(record));
 if(pos<0)return estimates;
 const lookup=focus.stopRows.slice(pos+1).map(s=>routeStopID(s,record));
 let cursor=0,last=row.at;
 for(const [id,at] of row.next){
  if(!Number.isFinite(at)||at<last||at>ms/1000+14400)continue;
  const i=lookup.indexOf(id,cursor);if(i<0)continue;
  estimates.set(pos+1+i,at*1000);cursor=i+1;last=at;
 }
 return estimates;
}
function busArrivalRows(record,focus,source,ms,data,horizon=180){
 if(!record||!focus)return [];
 const [date,minute]=toronto(new Date(ms)),st=stopOf(record);
 const end=keyText(timetableTerminal(focus));
 const live=source&&Math.abs(ms/1000-source.updated)<=150?source.rows.filter(r=>r.at>=ms/1000-15&&sameDirection(r,record,focus)):[];
 const idx=st[0].startsWith('ttc-surface:')?(data?.byCode.get(st[1])??[]).find(i=>dist(...st.slice(3,5),...data.stops[i].slice(3,5))<80):data?.byID.get(st[0]);
 const scheduled=agencyOf(record)==='TTC'?(idx==null||!covers(data,date)?[]:scheduleAt(idx,minute,date,record.route,data,3,horizon)):
  (vivaDepartures({key:'viva:'+rawBusID(st[0]),code:st[1],point:st.slice(3,5)},minute,date,true,3,horizon)??[]).filter(r=>rawBusID(r.route)===rawBusID(record.route));
 const exact=scheduled.filter(r=>keyText(r.head)&&keyText(r.head)===keyText(record.terminal));
 const terminalMatches=scheduled.filter(r=>end&&keyText(r.terminal)===end);
 // If this exact branch has no service, don't substitute another branch
 // sharing its terminal. Only use a unique terminal match when the source
 // doesn't publish this headsign, and the record isn't a distinct via branch.
 const fallback=!/\bvia\b/i.test(record.terminal)&&new Set(terminalMatches.map(r=>keyText(r.head))).size===1?terminalMatches:[];
 const times=(exact.length?exact:fallback)
  .flatMap(r=>r.scheduled.filter(t=>t>=minute-.25).map(t=>({t,terminal:record.terminal,schedule:true})));
 return arrivalBoard(live,times,minute,ms);
}
export function busArrivals(record,focus,source,ms,data,horizon=180){
 const [,minute]=toronto(new Date(ms));
 return busArrivalRows(record,focus,source,ms,data,horizon).map(x=>({minutes:Math.max(0,Math.ceil(x.t-minute)),live:!x.schedule}));
}
// Each position has its own next vehicle, independent of the selected stop.
// Use the existing exact-direction filter; downstream predictions can fill gaps,
// but do not project times backwards or invent an arrival from distance.
export function routeStopEstimates(record,focus,source,ms,data){
 const estimates=new Map();
 if(!record||!focus)return estimates;
 const [,minute]=toronto(new Date(ms));
 const update=(i,at,live)=>{
  if(!Number.isFinite(at)||at<ms-15000||at>ms+14400000)return;
  const prev=estimates.get(i),next={at:Math.max(at,ms),live};
  if(!prev||live&&!prev.live||live===prev.live&&next.at<prev.at)estimates.set(i,next);
 };
 const stops=focus.stopRows,ids=stops.map(s=>routeStopID(s,record));
 // Index the fresh feed once instead of rescanning it for every stop.
 const byStop=new Map();
 if(source&&Math.abs(ms/1000-source.updated)<=150){
  for(const row of source.rows){
   if(row.route!==rawBusID(record.route)||row.at<ms/1000-15||row.at>ms/1000+14400)continue;
   const rows=byStop.get(row.id)??[];rows.push(row);byStop.set(row.id,rows);
  }
  for(const rows of byStop.values())rows.sort((a,b)=>a.at-b.at);
 }
 for(let i=0;i<stops.length-1;i++){
  const scoped={...record,stops,board:i,exit:stops.length-1};
  const row=(byStop.get(ids[i])??[]).find(r=>sameDirection(r,scoped,focus));
  if(!row)continue;
  update(i,row.at*1000,true);
  let cursor=i+1,last=row.at;
  for(const [id,at] of row.next??[]){
   if(!Number.isFinite(at)||at<last||at>ms/1000+14400)continue;
   const j=ids.indexOf(id,cursor);if(j<0)continue;
   update(j,at*1000,true);cursor=j+1;last=at;
  }
 }
 // Timetable lookup is necessary only where no fresh live time exists.
 for(let i=0;i<stops.length-1;i++){
  if(estimates.has(i))continue;
  const scoped={...record,stops,board:i,exit:stops.length-1};
  const row=busArrivalRows(scoped,focus,null,ms,data)[0];
  if(row?.schedule)update(i,ms+(row.t-minute)*60000,false);
 }
 return estimates;
}
// Prefer a nearby departure soon, breaking ties at the same stop with the
// sooner bus. If no service is imminent, show the next confirmed departure.
export function chooseDirectoryArrival(candidates,etaFor){
 let chosen=candidates[0],times=[],soon=null;
 for(const c of candidates){
  if(soon&&c.distance>soon.c.distance+50)break;
  const next=etaFor(c,180);
  if(!next.length)continue;
  if(next[0].minutes<=60){
   if(!soon||next[0].minutes<soon.times[0].minutes)soon={c,times:next};
  }else if(!times.length||next[0].minutes<times[0].minutes){chosen=c;times=next}
 }
 if(soon)return {chosen:soon.c,times:soon.times};
 if(!times.length)for(const c of candidates){
  const next=etaFor(c,1440);
  if(next.length&&(!times.length||next[0].minutes<times[0].minutes)){chosen=c;times=next}
 }
 return {chosen,times};
}
// Resolve the same exact boarding stop and direction used by the in-app board.
export function widgetDepartureTimes(record,focus,data,ms){
 if(!record||!focus||!data)return [];
 const [ymd]=toronto(new Date(ms)),st=stopOf(record),end=keyText(timetableTerminal(focus));
 const isTtc=agencyOf(record)==='TTC';
 const i=st[0].startsWith('ttc-surface:')?(data.byCode.get(st[1])??[]).find(n=>dist(...st.slice(3,5),...data.stops[n].slice(3,5))<80):data.byID.get(st[0]);
 if(isTtc&&i==null)return [];
 const seed=Date.UTC(+ymd.slice(0,4),+ymd.slice(4,6)-1,+ymd.slice(6,8),12);
 const min=Math.floor(ms/1000),out=new Set();
 for(let delta=0;delta<3;delta++){
  const probe=seed+delta*86400000,[date,noonMinute]=toronto(new Date(probe));
  if(isTtc&&!covers(data,date))continue;
  const midnight=(probe-noonMinute*60000)/1000;
  // Avoid publishing wall-clock guesses across a daylight-saving transition.
  if(toronto(new Date(midnight*1000))[1]!==0||toronto(new Date((midnight+23*3600)*1000))[1]!==1380)continue;
  const first=Math.max(0,Math.floor((min-midnight)/(180*60))*180);
  for(let start=first;start<1440;start+=180){
   const rows=isTtc?scheduleAt(i,start,date,record.route,data,120):
    (vivaDepartures({key:'viva:'+rawBusID(st[0]),code:st[1],point:st.slice(3,5)},start,date,true,120)??[]).filter(r=>rawBusID(r.route)===rawBusID(record.route));
   const exact=rows.filter(r=>keyText(r.head)===keyText(record.terminal));
   const names=exact.length?exact:rows.filter(r=>end&&keyText(r.terminal)===end);
   for(const row of names)for(const t of row.scheduled){
    const at=midnight+t*60;
    if(t>=0&&t<1440&&at>=min)out.add(at);
   }
  }
 }
 return [...out].sort((a,b)=>a-b).slice(0,650);
}
export function otherBranchArrivals(record,focus,source,ms){
 if(!record||agencyOf(record)!=='YRT'||!source||Math.abs(ms/1000-source.updated)>150)return [];
 const stop=stopIDOf(record),route=rawBusID(record.route),selectedEnd=routeStopID(focus.stopRows.at(-1),record);
 const found=new Map();
 const rows=source.rows.filter(r=>r.route===route&&r.id===stop&&r.at>=ms/1000-15&&r.at<=ms/1000+7200)
  .sort((a,b)=>a.at-b.at);
 for(const row of rows){
  if(sameDirection(row,record,focus))continue;
  if(row.direction!=null&&focus.direction&&String(row.direction)!==String(focus.direction))continue;
  const match=busFromArrival(record.meta[3],route,[stop],row);
  const end=match?.graph.stops.at(-1);
  if(!end||String(match.direction)!==String(focus.direction))continue;
  const terminal=routeStopID(end,record);
  // Only label a different branch when YRT actually reports its terminal stop.
  if(terminal===selectedEnd||found.has(terminal)||row.stopIDs?.at(-1)!==terminal)continue;
  found.set(terminal,{id:terminal,terminal:terminalName(end[2]),minutes:Math.max(0,Math.ceil((row.at-ms/1000)/60))});
  if(found.size===2)break;
 }
 return [...found.values()];
}
function nearLine([lat,lon],line){
 let best=Infinity;
 for(let i=1;i<line.length;i++){
  const [a,b]=line[i-1],[c,d]=line[i];
  const x=(b-lon)*.73,y=a-lat,dx=(d-b)*.73,dy=c-a;
  const den=dx*dx+dy*dy;
  const t=den?Math.max(0,Math.min(1,-(x*dx+y*dy)/den)):0;
  best=Math.min(best,Math.hypot(x+t*dx,y+t*dy)*111000);
 }
 return best<125;
}
export function routeBuses(record,focus,vehicles,predictions,ms){
 if(!vehicles||Math.abs(ms/1000-vehicles.updated)>120)return [];
 const trips=new Set(predictions?.rows.filter(x=>sameDirection(x,record,focus)).map(x=>x.trip)??[]);
 for(const t of vehicles.trips??[]){
  if(t.route===rawBusID(record.route)&&busTripFits(record,focus,t.stops))trips.add(t.id);
 }
 return vehicles.rows.filter(v=>{
  if(Math.abs(ms/1000-v.time)>120)return false;
  const proven=trips.has(v.trip),direction=v.direction!=null&&focus.direction&&String(v.direction)===String(focus.direction);
  return (proven||v.route===rawBusID(record.route)&&direction)&&nearLine(v.point,focus.selected);
 }).slice(0,18);
}

