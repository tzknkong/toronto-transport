// When the feed gives fewer than three live trips, append later timetable
// entries only. Keep a buffer to avoid repeating the same imminent trip.
export function arrivalBoard(predictions, timetable, localMinute, nowMs){
 const key=(x)=>x.trip+'|'+x.at;
 const live=[...new Map(predictions.map(x=>[key(x),x])).values()]
  .sort((a,b)=>a.at-b.at)
  .slice(0,3)
  .map(x=>({...x,t:localMinute+(x.at*1000-nowMs)/60000}));
 const schedule=[...new Map(timetable.map(x=>[x.t+'|'+x.terminal,x])).values()].sort((a,b)=>a.t-b.t);
 if(!live.length)return schedule.slice(0,3);
 const after=live.at(-1).t+6;
 return [...live,...schedule.filter(x=>x.t>after)].slice(0,3);
}
