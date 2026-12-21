
const LIMIT=30,MAX_STOPS=250,MAX_BYTES=3_000_000;
const string=v=>typeof v==='string'&&v.length>0&&v.length<=300;
const stop=s=>Array.isArray(s)&&s.length===6&&string(s[0])&&typeof s[1]==='string'&&string(s[2])&&Number.isFinite(s[3])&&Math.abs(s[3])<=90&&Number.isFinite(s[4])&&Math.abs(s[4])<=180&&typeof s[5]==='string';
const valid=r=>r&&string(r.key)&&string(r.route)&&string(r.name)&&string(r.terminal)&&Array.isArray(r.meta)&&r.meta.length===4&&r.meta.every(v=>typeof v==='string'&&v.length<=300)&&Array.isArray(r.stops)&&r.stops.length>=2&&r.stops.length<=MAX_STOPS&&r.stops.every(stop)&&Number.isInteger(r.board)&&r.board>=0&&Number.isInteger(r.exit)&&r.exit>r.board&&r.exit<r.stops.length;
export const savedBusKey=(route,terminal,stop)=>JSON.stringify([route,String(terminal).trim().toLowerCase(),String(stop).replace(/^(?:viva|yrt|ttc-surface):/,'')]);
export function readSavedBuses(text){
 if(typeof text!=='string'||text.length>MAX_BYTES)return [];
 try{
  const parsed=JSON.parse(text);
  return Array.isArray(parsed)?[...new Map(parsed.slice(0,LIMIT).filter(valid).map(r=>{const key=savedBusKey(r.route,r.terminal,r.stops[r.board][0]);return [key,{...r,key}]} )).values()]:[];
 }catch{return []}
}
export function saveBusRecord(graph,leg,name,terminal){
 const meta=graph?.routes[leg?.r];
 if(!meta||!['0','3'].includes(String(meta[2])))return null;
 const path=leg.full??leg.via;
 if(!Array.isArray(path)||path.length>MAX_STOPS)return null;
 const board=path.indexOf(leg.board.i),exit=path.indexOf(leg.arr,board+1);
 const stops=path.map(i=>{const s=graph.stops[i];return s?[String(s[0]),String(s[1]??''),s[2],s[3],s[4],s[5]??'']:null});
 // The same boarding stop and direction are one favorite, regardless of trip time or where the rider gets off.
 const key=savedBusKey(leg.r,terminal,stops[board]?.[0]);
 const result={key,route:leg.r,name,terminal,meta:[String(meta[0]),String(meta[1]),String(meta[2]),meta[3]??'TTC'],stops,board,exit};
 return valid(result)?result:null;
}
export function changeSavedBuses(list,record,remove){
 const kept=list.filter(r=>r.key!==record.key);
 if(remove)return kept;
 return valid(record)&&kept.length<LIMIT?[record,...kept]:null;
}
export function savedBusMap(record,layers,color){
 if(!valid(record))return null;
 const full=record.stops.map((_,i)=>i);
 const map=layers({stops:record.stops,routes:{[record.route]:record.meta}},{r:record.route,h:record.terminal,full,via:full.slice(record.board,record.exit+1),board:{i:record.board},arr:record.exit});
 return map?{...map,key:record.key,color:color(record.meta)}:null;
}

