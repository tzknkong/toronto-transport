const names={NB:'Northbound',SB:'Southbound',EB:'Eastbound',WB:'Westbound'};
const cardinal={north:'NB',south:'SB',east:'EB',west:'WB'};
const prefix=/^(North|South|East|West)(?:bound)?\s*[-:]\s*/i;
const suffix=/\s*(?:[-–—]\s*|\()(NB|SB|EB|WB)\)?\s*$/i;

export function savedBusLabel(terminal){
 const head=String(terminal??'').trim();
 const match=head.match(prefix),end=head.match(suffix);
 const announced=match?cardinal[match[1].toLowerCase()]:null;
 const busCode=end?.[1].toUpperCase()??null;
 // Direction IDs are not compass directions. Only show what the agency labels.
 const direction=announced&&busCode&&announced!==busCode?null:announced??busCode;
 const clean=head.replace(prefix,'').replace(suffix,'').split(/\s+towards?\s+/i).at(-1);
 const [destination,via]=clean.split(/\s+via\s+/i,2);
 return {direction,directionName:names[direction]??'',destination:destination.trim()||'Destination unavailable',via:(via??'').trim()};
}

export function savedBusLabels(records){
 const groups=new Map(),labels=records.map(record=>{
  const label=savedBusLabel(record.terminal);
  const key=JSON.stringify([record.route,record.stops[record.board][0],label.destination.toLowerCase(),label.direction]);
  groups.set(key,(groups.get(key)??0)+1);
  return {key,label};
 });
 return labels.map(({key,label})=>({...label,showVia:groups.get(key)>1&&!!label.via}));
}
