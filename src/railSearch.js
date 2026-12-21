
import {stationTitle} from './rail';
export const railTerm=v=>String(v??'').replace(/\u0152/g,'OE').replace(/\u0153/g,'oe').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 .replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
export function railDisplayStation(stop,lineId){
 const name=stationTitle(stop);
 return (String(lineId)==='1'&&name==='Bloor')||(String(lineId)==='2'&&name==='Yonge')?'Bloor-Yonge':name;
}
export function railIndex(lines){
 return lines.map(line=>{
  const stations=new Map();
  line.directions.forEach((direction,d)=>direction.stops.forEach((s,index)=>{
   if(index===direction.stops.length-1)return;
   const name=railDisplayStation(s,line.id),value=railTerm(name);
   if(!value)return;
   if(!stations.has(value))stations.set(value,{name,value,choices:[]});
   stations.get(value).choices.push({id:line.id,d,index});
  }));
  return {line,title:railTerm(line.name),stations:[...stations.values()]};
 });
}
function score(query,name){
 if(name===query)return 0;
 if(name.startsWith(query))return 1;
 const tokens=query.split(' '),words=name.split(' ');
 return tokens.every(q=>words.some(w=>w.startsWith(q)))?2:name.includes(query)?3:Infinity;
}
export function findRail(index,raw,limit=12){
 const q=railTerm(raw).replace(/\b(?:station|subway|ttc)\b/g,' ').replace(/\s+/g,' ').trim();
 if(!q)return [];
 const ids=q.match(/^(?:line ?)?(\d+)$/);
 if(ids)return index.filter(row=>row.line.id===ids[1]).slice(0,limit).map(({line})=>({line,choices:null,name:line.name,key:'line:'+line.id}));
 const result=[];
 for(const row of index){
  const title=score(q,row.title);
  if(Number.isFinite(title)&&q.length>=2)result.push({line:row.line,choices:null,name:row.line.name,key:'line:'+row.line.id,score:title+1});
  for(const st of row.stations){
   const rank=score(q,st.value);
   if(Number.isFinite(rank))result.push({line:row.line,name:st.name,key:row.line.id+':'+st.value,choices:st.choices,score:rank});
  }
 }
 return result.sort((a,b)=>a.score-b.score||a.name.localeCompare(b.name)||Number(a.line.id)-Number(b.line.id)).slice(0,limit);
}

