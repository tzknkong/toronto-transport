
export function nearbyBusRows({stop, scheduled, predictions, labels, now, arrive, destination}){
 const groups=new Map();
 function group(route,label,terminal,reported=false){
  // A last reported stop is not a verified terminal and must not merge with a timetable.
  const key=route+'|'+(reported?'reported|':'')+terminal;
  if(!groups.has(key))groups.set(key,{key:stop.key+'|'+key,stop:{...stop,route},label,terminal,reported,operator:route.startsWith('yrt:')?'YRT':stop.agency,timetable:[],live:[]});
  return groups.get(key);
 }
 for(const row of scheduled){
  group(row.route,row.label??labels[row.route]??row.route,row.terminal??'').timetable.push(
    ...row.scheduled.filter(t=>Number.isFinite(t)&&t>=now.minute-.25).map(t=>({t,terminal:row.terminal,schedule:true})));
 }
 for(const row of predictions){
  if(!Number.isFinite(row.at)||row.at*1000<now.ms-15000||row.at*1000>now.ms+7200000)continue;
  const dest=destination(row);
  group(row.route,labels[row.route]??row.route,dest?.name??'',!!dest&&!dest.verified&&!dest.planned).live.push(row);
 }
 const present=new Set([...groups.values()].map(g=>g.stop.route));
  for(const [id,label] of Object.entries(stop.localRouteLabels??{}))if(!present.has('yrt:'+id))group('yrt:'+id,label,'');
  if(![...groups.values()].some(g=>g.operator===stop.agency)){
   const localLabels=new Set(Object.values(stop.localRouteLabels??{}));
   for(const label of stop.labels)if(!localLabels.has(label))group(label,label,'');
  }
 return [...groups.values()].map(g=>{
   const list=arrive(g.live,g.timetable,now.minute,now.ms).map(x=>({
    minutes:Math.max(0,Math.ceil(x.t-now.minute)),live:!x.schedule,
   }));
   return {...g,list};
 }).sort((a,b)=>Number(!a.list.length)-Number(!b.list.length)
  ||(a.list[0]?.minutes??0)-(b.list[0]?.minutes??0)||a.label.localeCompare(b.label,'en',{numeric:true}));
}
