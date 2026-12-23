
import React,{memo,useCallback,useMemo,useRef,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import TripMap from './TripMap';
import MapArrivalSheet from './MapArrivalSheet';
import FavoriteStar from './FavoriteStar';
import GoogleBusMap,{googleBusMapEnabled} from './GoogleBusMap';
import {agencyOf,busArrivals,routeStopEstimates,otherBranchArrivals,reboard,routeBuses,routeStopID,stopKeyOf,stopOf} from './busDetail';
import {useBusBoards} from './useBusBoards';

export function ArrivalTimes({times,pending=false,compact=false,scheduleHint=false,empty='No arrivals available'}){
 return <View style={S.times} accessibilityLiveRegion="polite">
  {times.length?times.map((a,i)=><Text key={i} style={i?S.later:S.first} accessibilityLabel={(a.minutes?a.minutes+' minutes':'Due')+', '+(a.live?'live':'scheduled')}>{a.minutes?a.minutes+' min':'Due'} {(!compact||scheduleHint&&!a.live)&&<Text style={S.note}>{a.live?'Live':'Sched.'}</Text>}</Text>):
   <Text style={S.note}>{pending?'Checking arrivals...':empty}</Text>}
 </View>;
}
const PAGE=24;
const etaClock=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',hour:'numeric',minute:'2-digit'});
const StopRow=memo(function StopRow({stop,picked,color,onPick,first,last,eta,accessibilityLabel}){
 const select=useCallback(()=>onPick(stop),[onPick,stop]);
 return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{selected:picked}}
  onPress={select} style={[S.stop,picked&&S.active]}>
  <View style={S.track} pointerEvents="none">
   {!first&&<View style={[S.trackTop,{backgroundColor:color}]}/>}
   {!last&&<View style={[S.trackBottom,{backgroundColor:color}]}/>}
   <View style={[S.trackDot,{borderColor:color,backgroundColor:picked?color:'#fff'}]}/>
  </View>
  <View style={S.stopText}><Text style={S.name} numberOfLines={2}>{stop[2]}</Text>
   {stop[1]&&<Text style={S.note}>{'#'+stop[1]}{picked?' · Selected':''}</Text>}
  </View>
  {eta&&<Text style={S.eta} accessibilityLabel={'Estimated '+eta}>{eta}</Text>}
 </Pressable>;
});
export default function BusPage({record,focus,height=300,data,savedBuses,onSave,registerRefresh,onPick}){
 const [listOpen,setListOpen]=useState(false),[visible,setVisible]=useState(PAGE),[picked,setPicked]=useState(null),[mapFailed,setMapFailed]=useState(false);
 const board=focus.stopRows.find(x=>routeStopID(x,record)===routeStopID(stopOf(record),record))??stopOf(record);
 const selected=picked??board, canGoogle=googleBusMapEnabled();
 const active=useMemo(()=>reboard(record,focus,selected)??(selected===board&&selected!==focus.stopRows.at(-1)?record:null),[record,focus,selected,board]);
 // These IDs only filter the public feed on-device. One board covers the route,
 // so selecting another stop does not restart the feed or redraw the map.
 const targets=useMemo(()=>[record,...focus.stopRows.map((_,board)=>({meta:record.meta,stops:focus.stopRows,board}))],[record,focus.stopRows]);
 const result=useBusBoards(targets,registerRefresh,true), row=result[agencyOf(record)];
 const times=busArrivals(active,focus,row?.board,result.ms,data);
 const otherBranches=useMemo(()=>times.length?[]:otherBranchArrivals(active,focus,row?.board,result.ms),[times.length,active,focus,row?.board,result.ms]);
 const estimates=useMemo(()=>routeStopEstimates(record,focus,row?.board,result.ms,data),[record,focus,row?.board,result.ms,data]);
 const etaAt=i=>{const e=estimates.get(i);return e?etaClock.format(e.at)+(e.live?'':' S'):'—'};
 const position=focus.stopRows.indexOf(selected);
 const start=listOpen?0:Math.max(0,position-1);
 const end=listOpen?Math.max(visible,position+2):Math.min(focus.stopRows.length,Math.max(3,position+3));
 const buses=routeBuses(active??record,focus,row?.positions,row?.board,result.ms);
 const saved=active&&savedBuses?.some(r=>stopKeyOf(stopOf(r),r)===stopKeyOf(stopOf(active),active));
 const last=focus.stopRows.at(-1);
 const [saving,setSaving]=useState(false);
 const save=async()=>{if(!active||saving)return;setSaving(true);try{await onSave(active,saved)}finally{setSaving(false)}};
 const action=useRef(onPick);action.current=onPick;
 const choose=useCallback(s=>setPicked(s),[]);
 const [listCamera,setListCamera]=useState(null);
 const chooseFromList=useCallback(s=>{choose(s);setListCamera({point:s.slice(3,5)});action.current?.()},[choose]);
 const more=useCallback(()=>setVisible(v=>Math.max(v,position+2)+PAGE),[position]);
 const focused={...focus,selectedStop:selected,onPickStop:choose,vehicles:buses,listCamera};
 const badge=row?.positions&&Math.abs(result.ms/1000-row.positions.updated)<=120;
 return <View style={S.page}>
  <View style={S.line}>
   {buses.length>0&&<Image source={require('./map-icons/bus.png')} style={S.vehicleKey} accessible={false}/>}
   <Text style={[S.note,{flex:1}]}>{buses.length?buses.length+(buses.length===1?' live vehicle':' live vehicles'):badge?'No live buses reported':'Bus location unavailable'}</Text>
  </View>
  {mapFailed&&<View style={S.line}>
   <Text style={[S.note,{flex:1}]}>Google Maps did not load.</Text>
   <Pressable accessibilityRole="button" style={S.action} onPress={()=>setMapFailed(false)}><Text style={S.button}>Retry map</Text></Pressable>
  </View>}
  {canGoogle&&!mapFailed?<GoogleBusMap focus={focused} height={height} onUnavailable={()=>setMapFailed(true)}/>:
   <TripMap height={height} focus={focused}/>}
  <MapArrivalSheet label="route stop list" expanded={listOpen} onChange={setListOpen}
   summary={<View style={S.highlight}>
    <View style={S.line}><View style={S.stopText}>
     <Text style={S.note}>{selected===last?'Last stop':selected[1]?'Stop #'+selected[1]:'Selected stop'}</Text>
     <Text style={S.stopTitle} accessibilityRole="header" numberOfLines={2}>{selected[2]}</Text>
     {!!times.length&&<Text style={S.note}>{times.every(a=>a.live)?'Live':times.some(a=>a.live)?'Live + scheduled':'Scheduled'}</Text>}
    </View>
    {active?<ArrivalTimes times={times} pending={!row} compact empty={otherBranches.length?'No times for this branch':undefined}/>:<Text style={S.note}>End of route</Text>}
    {active&&<FavoriteStar accessibilityLabel={saved?'Remove saved bus at this stop':'Save bus at this stop'}
     saved={saved} disabled={!savedBuses} busy={saving} onPress={save}/>}
    </View>

    {otherBranches.length>0&&<View style={S.branchBox} accessibilityLiveRegion="polite">
     <Text style={S.note}>Other destinations at this stop</Text>
     {otherBranches.map(x=><View style={S.line} key={x.id}>
      <Text style={[S.name,S.stopText]}>To {x.terminal}</Text>
      <Text style={S.later}>{x.minutes?x.minutes+' min':'Due'} <Text style={S.note}>Live</Text></Text>
     </View>)}
    </View>}
    {!listOpen&&<View style={S.preview}>
     <Text style={[S.note,{textAlign:'right'}]}>Next bus ETA · S = scheduled</Text>
     {focus.stopRows.slice(start,end).map((s,j)=><StopRow key={s[0]+':'+(start+j)} stop={s} accessibilityLabel={'Select stop '+s[2]} picked={s===selected} color={focus.color}
      first={j===0} last={start+j===end-1} eta={etaAt(start+j)} onPick={chooseFromList}/>)}
     <Pressable accessibilityRole="button" style={S.action} onPress={()=>setListOpen(true)}><Text style={S.button}>All stops</Text></Pressable>
    </View>}
   </View>} >
  <View style={S.line}><Text style={[S.stopTitle,S.stopText]} accessibilityRole="header">Route stops</Text>
   <Text style={S.note}>Next bus ETA · S = scheduled</Text>
  </View>
  {listOpen&&focus.stopRows.slice(start,end).map((s,j)=><StopRow key={s[0]+':'+(start+j)} stop={s} accessibilityLabel={'Select stop '+s[2]} picked={s===selected} color={focus.color}
   first={j===0} last={start+j===end-1} eta={etaAt(start+j)} onPick={chooseFromList}/>)}
  {listOpen&&end<focus.stopRows.length&&<Pressable accessibilityRole="button" style={S.action} onPress={more}>
   <Text style={S.button}>Show more stops ({focus.stopRows.length-end})</Text>
  </Pressable>}
  </MapArrivalSheet>
 </View>;
}
const S=StyleSheet.create({
 branchBox:{gap:4,padding:8,backgroundColor:'#edf5ff',borderRadius:8},page:{gap:8},line:{flexDirection:'row',alignItems:'center',gap:10},highlight:{gap:9},
 vehicleKey:{width:17,height:17,resizeMode:'contain'},note:{color:'#435a72',fontSize:12,fontWeight:'500'},action:{paddingVertical:8,paddingHorizontal:12,minHeight:42,borderRadius:9,justifyContent:'center',backgroundColor:'#e5f0ff'},
 button:{color:'#174e9e',fontWeight:'800'},stopTitle:{fontWeight:'800',fontSize:17,color:'#102844'},
 preview:{borderTopWidth:StyleSheet.hairlineWidth,borderColor:'#d6e3f0',paddingTop:6},
 stop:{minHeight:51,paddingRight:6,flexDirection:'row',alignItems:'center',gap:9,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:'#dce7f4'},
 track:{position:'relative',width:16,alignSelf:'stretch',alignItems:'center',justifyContent:'center'},
 trackTop:{position:'absolute',top:0,bottom:'50%',width:2,opacity:.55},
 trackBottom:{position:'absolute',top:'50%',bottom:0,width:2,opacity:.55},
 trackDot:{width:10,height:10,borderRadius:5,borderWidth:2},
 stopText:{flex:1,minWidth:0,paddingVertical:3},active:{backgroundColor:'#e9f2ff'},name:{color:'#102844',fontWeight:'650',fontSize:14},
 eta:{color:'#225a8b',fontWeight:'800',fontVariant:['tabular-nums'],fontSize:13,textAlign:'right',minWidth:57},
 times:{alignItems:'flex-end',gap:1},first:{fontSize:23,color:'#174e9e',fontWeight:'850',fontVariant:['tabular-nums']},
 later:{fontSize:15,color:'#294d78',fontWeight:'750',fontVariant:['tabular-nums']},
});
