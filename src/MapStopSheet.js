
import React,{useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import MapArrivalSheet from './MapArrivalSheet';
import FavoriteStar from './FavoriteStar';
import {ArrivalTimes} from './BusPage';
import {useBusBoards} from './useBusBoards';
import {busFromArrival} from './busRoutes';
import {saveBusRecord} from './savedBuses.mjs';
import {stopOf,stopKeyOf} from './busDetail';
import {covers,dist,scheduleAt,toronto,vivaDepartures} from './router';
export function mapStopRows(stop,state,ms,data){
 if(!stop)return [];
 const agency=stop.agency==='TTC'?'TTC':'YRT', id=stop.id;
 const groups=new Map();
 const group=(route,to,match)=>{const k=route+'|'+to;if(!groups.has(k))groups.set(k,{k,route,to,match,live:[],scheduled:[]});const g=groups.get(k);if(!g.match&&match)g.match=match;return g};
 if(state?.board&&Math.abs(ms/1000-state.board.updated)<=150){
  for(const p of state.board.rows){
   if(p.id!==id||p.at<ms/1000-15)continue;
   const m=busFromArrival(agency==='TTC'?'TTC':stop.agency,p.route,[id],p);
   // No asserted destination for ambiguous live trips.
   const to=m?.terminal??'', g=group(p.route,to,m);
   if(!g.live.some(x=>x.trip===p.trip))g.live.push(p);
  }
 }
 const [day,minute]=toronto(new Date(ms));
 const i=(data?.byCode.get(stop.code)??[]).find(i=>dist(...stop.point,...data.stops[i].slice(3,5))<60);
 const schedule=agency==='TTC'?(i==null||!covers(data,day)?[]:scheduleAt(i,minute,day,'',data)):vivaDepartures({...stop,key:'viva:'+id},minute,day)??[];
 for(const p of schedule){
  const route=p.route.replace(/^viva:/,'');
  const m=busFromArrival(agency==='TTC'?'TTC':stop.agency,route,[id],null,p.terminal);
  const g=group(route,m?.terminal||p.terminal,m);
  g.scheduled.push(...p.scheduled.filter(t=>t>=minute-.25));
 }
 return [...groups.values()].map(g=>{
  const raw=g.live.sort((a,b)=>a.at-b.at).slice(0,3),last=raw.at(-1)?.at,after=last?minute+(last-ms/1000)/60+6:minute-.25;
  const times=[...raw.map(x=>({minutes:Math.max(0,Math.ceil((x.at-ms/1000)/60)),live:true})),
   ...[...new Set(g.scheduled)].sort((a,b)=>a-b).filter(t=>t>after).map(t=>({minutes:Math.max(0,Math.ceil(t-minute)),live:false}))].slice(0,3);
  return {...g,times};
 }).filter(g=>g.times.length).sort((a,b)=>a.times[0].minutes-b.times[0].minutes);
}
export default function MapStopSheet({stop,data,onClose,onUse,onRoute,registerRefresh,savedBuses,onSave,saveError}){
 const [saving,setSaving]=useState(null);
 const target=useMemo(()=>({meta:[null,null,null,stop.agency],stops:[[stop.key,stop.code,stop.name,...stop.point,stop.agency]],board:0}),[stop]);
 const result=useBusBoards([target],registerRefresh);
 const state=result[stop.agency==='TTC'?'TTC':'YRT'];
 const rows=mapStopRows(stop,state,result.ms,data);
 const render=g=>{
  const m=g.match, r=m&&saveBusRecord(m.graph,m.leg,m.name,m.terminal);
  const saved=r&&savedBuses?.some(x=>stopKeyOf(stopOf(x),x)===stopKeyOf(stopOf(r),r));
  return <View key={g.k} style={S.departure}>
   <Pressable accessibilityRole={m?'button':undefined} disabled={!m} onPress={()=>onRoute(m)}
    style={[S.line,{flex:1}]}><View style={{flex:1}}><Text style={S.name}>{m?.name??stop.agency+' '+g.route}</Text>{!!g.to&&<Text style={S.sub}>To {g.to}</Text>}</View>
    <ArrivalTimes times={g.times}/>
   </Pressable>
   {r&&onSave&&<FavoriteStar accessibilityLabel={(saved?'Remove saved ':'Save ')+r.name+' to '+r.terminal+' at '+stop.name}
    saved={saved} busy={saving===g.k} disabled={!savedBuses||saving!=null}
    onPress={async()=>{setSaving(g.k);try{await onSave(r,saved)}finally{setSaving(null)}}}/>}
  </View>;
 };
 return <MapArrivalSheet label="all stop departures" summary={<View style={S.box}>
  <View style={S.line}><View style={{flex:1}}><Text style={S.name} accessibilityRole="header">{stop.name}</Text><Text style={S.sub}>{stop.agency} {stop.code?'| Stop #'+stop.code:''}</Text></View>
   <Pressable accessibilityRole="button" accessibilityLabel="Close map stop" style={S.btn} onPress={onClose}><Text style={S.name}>Close</Text></Pressable>
  </View>
  {rows[0]?render(rows[0]):<ArrivalTimes times={[]} pending={!state}/>}
  {!!saveError&&<Text style={S.sub} accessibilityLiveRegion="polite">{saveError}</Text>}
 </View>}>
  {rows.slice(1,15).map(render)}
  {onUse&&<View style={S.line}>{['from','to'].map(side=><Pressable key={side} accessibilityRole="button" style={S.btn} onPress={()=>onUse(side,stop)}><Text style={S.name}>{side==='from'?'Start here':'Set destination'}</Text></Pressable>)}</View>}
 </MapArrivalSheet>;
}
const S=StyleSheet.create({
 box:{gap:6},departure:{flexDirection:'row',alignItems:'center',gap:8},line:{flexDirection:'row',alignItems:'center',gap:8,minHeight:36},name:{fontSize:15,fontWeight:'800',color:'#102844'},
 sub:{fontSize:12,color:'#435a72'},btn:{minHeight:40,padding:8,justifyContent:'center',borderRadius:8,backgroundColor:'#ecf4ff'},
});

