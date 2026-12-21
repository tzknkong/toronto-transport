
import React,{useEffect,useMemo,useState} from 'react';
import {AppState,Linking,Pressable,StyleSheet,Text,View} from 'react-native';
import {covers,liveIDs,liveTerminal,scheduleAt,toronto,vivaDepartures,vivaLiveStop,vivaLiveTerminal} from './router';
import {nearbyTtcBoard,nearbyVivaBoard} from './feeds';
import {arrivalBoard} from './arrivalBoard';
import {nearbyBusRows} from './nearbyBusRows.mjs';
import CompactArrivalRow from './CompactArrivalRow';
const GO='https://www.gotransit.com/en/see-schedules';
const YRT='https://www.yrt.ca/schedules-routes-and-services/plan-your-trip/';
const PAGE=8;
const dist=m=>m>=1000?(m/1000).toFixed(1)+' km':Math.round(m)+' m';
const launch=url=>Linking.openURL(url).catch(()=>{});
export default function NearbyBusBoard({data,stops,onStop,onRoute,renderSave,registerRefresh,single=false}){
 const [page,setPage]=useState(0),[result,setResult]=useState(null),[stamp,setStamp]=useState(Date.now);
 const ttcIDs=useMemo(()=>new Map(stops.filter(s=>s.agency==='TTC').map(s=>[s.key,liveIDs(data.stops[s.i])])),[data,stops]);
 const vivaStops=useMemo(()=>new Map(stops.filter(s=>s.agency==='Viva').map(s=>[s.key,vivaLiveStop(s)])),[stops]);
 // Fetch public feeds by agency; GPS and chosen stop IDs are never sent to them.
 const ids=useMemo(()=>({
  ttc:[...new Set([...ttcIDs.values()].slice(0,48).flat())],
  viva:[...new Set([...vivaStops.values()].slice(0,48).flatMap(s=>s?[s.id]:[]))],
 }),[ttcIDs,vivaStops]);
 useEffect(()=>{
  let active=true;
  const jobs={};
  function tick(force=false){
   if(AppState.currentState==='background'||AppState.currentState==='inactive')return;
   setStamp(Date.now());
   for(const [agency,load] of [['ttc',nearbyTtcBoard],['viva',nearbyVivaBoard]]){
    if(!ids[agency].length||jobs[agency])continue;
    jobs[agency]=load(ids[agency],force).catch(()=>null).then(response=>{if(active){
     setStamp(Date.now());
     setResult(prev=>({...prev,[agency]:{response,ids}}));
    }}).finally(()=>{delete jobs[agency]});
   }
   return Promise.allSettled(Object.values(jobs));
  }
  tick();const fetchTimer=setInterval(tick,30000),clockTimer=setInterval(()=>{
   if(AppState.currentState!=='background'&&AppState.currentState!=='inactive')setStamp(Date.now());
  },12000);
  const sub=AppState.addEventListener('change',s=>{if(s==='active')tick()});
  const remove=registerRefresh?.(tick);
  return ()=>{active=false;clearInterval(fetchTimer);clearInterval(clockTimer);sub.remove();remove?.()};
 },[ids,registerRefresh]);
 useEffect(()=>setPage(0),[stops]);
 const [day,minute]=toronto(new Date(stamp));
 const byId=useMemo(()=>{
  const all={};
  for(const agency of ['ttc','viva']){
   const m=all[agency]=new Map(),entry=result?.[agency],x=entry?.ids===ids?entry.response:null;
   if(!x||Math.abs(stamp/1000-x.updated)>180)continue;
   for(const row of x.rows){const list=m.get(row.id)??[];list.push(row);m.set(row.id,list)}
  }
  return all;
 },[result,ids,stamp]);
 const rows=useMemo(()=>{
  const all=[],seen=new Set(),ttcCovered=covers(data,day);
  // Only build enough rows for the requested page plus one lookahead.
  for(const stop of stops){
   const ttc=stop.agency==='TTC';
   const scheduled=ttc?scheduleAt(stop.i,minute,day,'',data).filter(x=>stop.routes.includes(x.route))
       .map(x=>ttcCovered?x:{...x,scheduled:[]}):vivaDepartures(stop,minute,day,true)??[];
   const v=vivaStops.get(stop.key);
   const labels=ttc?Object.fromEntries(stop.routes.map(r=>[r,data.routes[r]?.[0]??r])):{};
   const predictions=ttc?(ttcIDs.get(stop.key)??[]).flatMap(id=>byId.ttc.get(id)??[]):
    (byId.viva.get(v?.id)??[]).filter(r=>Object.hasOwn(v?.labels??{},r.route))
     .map(r=>({...r,route:'viva:'+r.route,rawRoute:r.route}));
   if(v)for(const [r,label] of Object.entries(v.labels))labels['viva:'+r]=label;
   const destination=ttc?liveTerminal:r=>vivaLiveTerminal({...r,route:r.rawRoute});
   for(const row of nearbyBusRows({stop,scheduled,predictions,labels,now:{minute,ms:stamp},arrive:arrivalBoard,destination})){
    if(seen.has(row.key))continue;seen.add(row.key);all.push(row);
   }
   if(all.length>(page+1)*PAGE)break;
  }
  return all;
 },[data,stops,page,minute,day,stamp,ttcIDs,vivaStops,byId]);
 const shownPage=Math.min(page,Math.max(0,Math.ceil(rows.length/PAGE)-1));
 return <View style={S.board}>
  {!single&&<Text style={S.heading} accessibilityRole="header">Nearby buses &amp; streetcars</Text>}
  {!rows.length&&<Text style={S.note}>{single?"No departures available.":"No TTC or Viva bus stops within 1.5 km."}</Text>}
  {rows.slice(shownPage*PAGE,(shownPage+1)*PAGE).map(row=>{
   const {stop,label,terminal,list,reported}=row;
   const route=label.replace(/^Viva\s+/i,'').replace(/^./,c=>c.toUpperCase());
   const open=onStop?()=>onStop(stop):onRoute&&stop.agency==='Viva'&&(row.live.length||!!terminal)?()=>onRoute(row):null;
   return <CompactArrivalRow key={row.key} route={route} name={stop.agency==='TTC'?'TTC':'Viva'} color={stop.agency==='Viva'?'#205482':'#194c37'}
    destination={terminal?(reported?'Last reported: ':'To ')+terminal:''} stop={stop.name+(stop.code?' · #'+stop.code:'')+(!single&&Number.isFinite(stop.meters)?' · '+dist(stop.meters):'')}
    times={list} tag={list.length===0?'No times':undefined} accessibilityLabel={'Open '+stop.agency+' '+route+' at '+stop.name}
    onPress={open} actions={renderSave?.(row)}/>;
  })}
  {(shownPage>0||rows.length>(shownPage+1)*PAGE)&&<View style={S.pager}>
   <Pressable accessibilityRole="button" accessibilityLabel="Previous nearby routes page" disabled={shownPage===0} onPress={()=>setPage(shownPage-1)}><Text style={S.link}>Previous</Text></Pressable>
   <Text style={S.note}>Page {shownPage+1}</Text>
   <Pressable accessibilityRole="button" accessibilityLabel="Next nearby routes page" disabled={rows.length<=(shownPage+1)*PAGE} onPress={()=>setPage(shownPage+1)}><Text style={S.link}>Next</Text></Pressable>
  </View>}
  {stops.some(s=>s.agency==='Viva')&&<Text accessibilityRole="link" style={S.link} onPress={()=>launch(YRT)}>Check Viva times on YRT</Text>}
  {!single&&<Text accessibilityRole="link" style={S.link} onPress={()=>launch(GO)}>GO Bus schedules ↗</Text>}
 </View>;
}
const S=StyleSheet.create({
 board:{gap:5,marginTop:5},heading:{color:'#102844',fontWeight:'800',fontSize:16},
 pager:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:4},
 note:{fontSize:12,color:'#435a72'},link:{color:'#1754ad',fontWeight:'800',fontSize:14,paddingVertical:11},
});
