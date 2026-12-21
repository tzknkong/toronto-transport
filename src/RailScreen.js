import React,{useEffect,useMemo,useState} from 'react';
import {AppState,Image,Keyboard,Pressable,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import * as Location from 'expo-location';
import {railFeed} from './feeds';
import GoogleTrainMap,{googleTrainMapEnabled} from './GoogleTrainMap';
import {areas,nearbyRadius,nearbySurface,toronto} from './router';
import NearbyBusBoard from './NearbyBusBoard';
import CompactArrivalRow from './CompactArrivalRow';
import TripMap from './TripMap';
import MapArrivalSheet from './MapArrivalSheet';
import {railLines,railPoint,railSelection,stationTitle,trainArrivals,trainLocation} from './rail';
import {findRail,railIndex,railDisplayStation} from './railSearch';


const ink='#102844', muted='#435a72', border='#d6e3f0', white='#fff';
const boardTime=a=>a?(a.t?a.t+' min':'Due'):'—';
const distanceLabel=m=>m>=1000?(m/1000).toFixed(1)+' km':Math.round(m)+' m';
function RouteNo({line}) {
 return <Text accessibilityLabel={'Line '+line.id} style={[S.no,{backgroundColor:line.color,color:line.contrast}]}>{line.id}</Text>;
}
function Times({list}){
 return <View style={S.times}>{[0,1,2].map((k)=>{
  const a=list[k];return <Text key={k} accessibilityLabel={a?boardTime(a)+(a.live?', TTC prediction':', scheduled'):'No arrival time'} style={[S.time,k===0&&S.first]}>{boardTime(a)}</Text>;
 })}</View>;
}
function Buttons({values,chosen,onPick}){
 return <View style={S.segment}>{values.map(([id,label])=>
  <Pressable accessibilityRole="tab" accessibilityState={{selected:chosen===id}} key={id} onPress={()=>onPick(id)} style={[S.segmentChoice,chosen===id&&S.chosen]}>
    <Text style={[S.segmentText,chosen===id&&S.chosenText]}>{label}</Text>
  </Pressable>)}</View>;
}
export default function RailScreen({data,onSurface,onScrollTop,getViva,nearbyMode,onModeChange,coords,onLocation,onStop,renderBusSave,renderSurfaceDirectory,registerRefresh,selected=null,select=()=>{}}){
 const {height:screenH}=useWindowDimensions();
 const mapHeight=Math.min(290,Math.max(178,Math.round(screenH*.32)));
 const lines=useMemo(()=>railLines(data),[data]);
 const stationIndex=useMemo(()=>railIndex(lines),[lines]);
 const [query,setQuery]=useState('');
 const matches=useMemo(()=>findRail(stationIndex,query),[stationIndex,query]);
 const searching=!!query.trim();
 const mode=nearbyMode?'near':'all';
 const [mapFailed,setMapFailed]=useState(false);
 const canUseGoogle=googleTrainMapEnabled();
 const googleMap=canUseGoogle&&!mapFailed;
 const [gps,setGps]=useState(''),[feed,setFeed]=useState(null),[stamp,setStamp]=useState(Date.now()),[feedState,setFeedState]=useState('loading');
 useEffect(()=>{
  let alive=true,job;
  const tick=(force=false)=>{
   if(AppState.currentState==='background'||AppState.currentState==='inactive')return;
   if(job)return job;
   setStamp(Date.now());
   job=railFeed(force).then(x=>{if(alive){setStamp(Date.now());setFeed(x);setFeedState('ok')}})
    .catch(()=>{if(alive){setFeedState('unavailable')}}).finally(()=>{job=null});
   return job;
  };
  tick();const a=setInterval(tick,25000),b=setInterval(()=>setStamp(Date.now()),12000);
  const remove=registerRefresh?.(tick);
  const sub=AppState.addEventListener('change',s=>{if(s==='active')tick()});
  return ()=>{alive=false;clearInterval(a);clearInterval(b);sub.remove();remove?.()};
 },[registerRefresh]);
 const dateAndTime=toronto(new Date(stamp)),now=stamp/1000,fresh=feed&&Math.abs(feed.updated-now)<=180?feed:null;
 const at=mode==='near'?coords:areas.finch;
 const valid=coords?.length===2&&coords.every(Number.isFinite);
 const stops=useMemo(()=>nearbyMode&&valid?nearbySurface(coords,data,getViva):[],[nearbyMode,valid,coords,data,getViva]);
 async function locate(){
  setGps('Locating…');
  try{
   const permit=await Location.requestForegroundPermissionsAsync();
   if(!permit.granted)throw Error();
   const recent=await Location.getLastKnownPositionAsync({maxAge:120000,requiredAccuracy:120}).catch(()=>null);
   const p=recent??await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced});
   const point=[p.coords.latitude,p.coords.longitude];
   if(!point.every(Number.isFinite))throw Error();
   onLocation(point);setGps('');
  }catch{setGps('Location unavailable.')}
 }
 function change(m){
  Keyboard.dismiss();setQuery('');select(null);onModeChange(m==='near');
  if(m==='near'&&!valid&&gps!=='Locating…')locate();
 }
 function open(s){
  Keyboard.dismiss();select(s);setMapFailed(false);
  onScrollTop?.();
 }
 const openMatch=result=>{
  if(!result)return;
  const {line}=result;
  if(!result.choices){const v=railSelection(line,at??areas.finch);open({id:line.id,d:v.d,index:v.index});return}
  const ranked=result.choices.map(s=>({s,eta:trainArrivals(line,s.d,s.index,fresh,...dateAndTime,now)[0]?.t??Infinity}));
  ranked.sort((a,b)=>a.eta-b.eta||a.s.d-b.s.d);
  open(ranked[0].s);
 };
 const viewed=selected&&lines.find(x=>x.id===selected.id);
 if(viewed){
  const dir=viewed.directions[selected.d], st=dir.stops[selected.index];
  const terminal=selected.index===dir.stops.length-1;
  const arrivals=terminal?[]:trainArrivals(viewed,selected.d,selected.index,fresh,...dateAndTime,now);
  const upcoming=arrivals.find(x=>x.live);
  const marker=trainLocation(dir,upcoming?.trip,now);
  const move=k=>{
   if(k<0||k>=dir.stops.length||k===selected.index)return;
   select({...selected,index:k});
  };
  return <View style={S.screen}>
   <View style={S.detailHead}>
    <Pressable accessibilityRole="button" accessibilityLabel="Back to trains" onPress={()=>open(null)} style={S.backTarget}>
     <Text style={S.arrow}>{'\u2039'}</Text>
    </Pressable>
    <RouteNo line={viewed}/>
    <Text accessibilityRole="header" style={S.detailName} numberOfLines={1}>{viewed.name}</Text>
    {mapFailed&&<Pressable accessibilityRole="button" accessibilityLabel="Retry map"
     style={S.mapSwitch} onPress={()=>setMapFailed(false)}><Text style={S.back}>Retry map</Text></Pressable>}
   </View>
   <Buttons values={viewed.directions.map((d,i)=>[i,d.terminal])} chosen={selected.d} onPick={d=>{
    const to=viewed.directions[d], exact=to.stops.findIndex((x,j)=>j<to.stops.length-1&&stationTitle(x)===stationTitle(st));
    const index=exact>=0?exact:railSelection({...viewed,directions:[to]},[st[3],st[4]]).index;
    select({id:viewed.id,d,index});
   }}/>
   {googleMap?<GoogleTrainMap key={viewed.id} line={viewed} dir={dir} index={selected.index} marker={marker} onPick={move}
    height={mapHeight} onUnavailable={()=>setMapFailed(true)}/>:
    <TripMap height={mapHeight} focus={{key:'rail:'+viewed.id,selected:viewed.shape,other:[],color:viewed.color,stopRows:dir.stops,selectedStop:st,
     onPickStop:s=>move(dir.stops.indexOf(s)),vehicles:marker?[{id:'train',point:railPoint(viewed.shape,marker),kind:'train'}].filter(x=>x.point):[]}}/>}
   <View style={S.mapKey}>
    {marker&&<View style={S.mapKeyItem}>
     <Image source={require('./map-icons/train-estimate.png')} style={S.trainSymbol} accessible={false}/>
     <Text style={S.mapKeyText}>{marker.kind==='estimate'?'Train estimate':'Next reported stop'}</Text>
    </View>}
    <View style={S.mapKeyItem}>
     <View style={[S.mapKeySymbol,S.selectedSymbol]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"/>
     <Text style={S.mapKeyText}>Selected station</Text>
    </View>
    <View style={S.mapKeyItem}>
     <View style={S.mapKeySymbol} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"/>
     <Text style={S.mapKeyText}>Tap a station</Text>
    </View>
   </View>
   <MapArrivalSheet summary={<View style={S.detailRow}>
    <View style={S.left}>
     <View style={S.stationControl}>
      <Pressable accessibilityRole="button" accessibilityLabel="Previous boarding station" disabled={selected.index===0} onPress={()=>move(selected.index-1)} style={S.step}><Text style={S.arrow}>{'\u2039'}</Text></Pressable>
      <Text style={S.selectedStation} numberOfLines={2} accessibilityLiveRegion="polite">{railDisplayStation(st,viewed.id)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Next boarding station" disabled={terminal} onPress={()=>move(selected.index+1)} style={S.step}><Text style={S.arrow}>{'\u203a'}</Text></Pressable>
     </View>
     <Text style={S.note} numberOfLines={1}>{arrivals.some(a=>a.live)?arrivals.some(a=>!a.live)?'Live + scheduled':'TTC predictions':arrivals.length?'Scheduled':terminal?'Last stop':feedState==='loading'?'Checking times':'No upcoming times'}</Text>
     {marker&&<Text style={S.source} numberOfLines={1}>{marker.kind==='estimate'?'Train estimated near ':'Train next reported at '}{stationTitle(marker.next)}</Text>}
    </View>
    <Times list={arrivals}/>
   </View>}/>
  </View>;
 }
 const rows=at?lines.map(line=>{
  const nearest=railSelection(line,at),named=stationTitle(nearest.stop);
  const candidates=line.directions.flatMap((dir,d)=>{
   const index=dir.stops.findIndex((s,k)=>k<dir.stops.length-1&&stationTitle(s)===named);
   return index<0?[]:[{d,index,stop:dir.stops[index], list:trainArrivals(line,d,index,fresh,...dateAndTime,now)}];
  });
  const best=candidates.sort((a,b)=>(a.list[0]?.t??Infinity)-(b.list[0]?.t??Infinity))[0]??{...nearest,list:trainArrivals(line,nearest.d,nearest.index,fresh,...dateAndTime,now)};
  return {line,nearest,...best};
 }).filter(x=>mode==='all'||x.nearest.meters<=nearbyRadius):[];
 if(mode==='near')rows.sort((a,b)=>a.nearest.meters-b.nearest.meters);
 return <View style={S.screen}>
  <View style={S.actions}>
   <View style={S.fill}><Buttons values={ [['all','All trains'],['near','Nearby']] } chosen={mode} onPick={change}/></View>
   {onSurface&&<Pressable accessibilityRole="button" accessibilityLabel="Bus & streetcar" style={S.mapSwitch} onPress={onSurface}><Text style={S.back}>Bus &amp; streetcar</Text></Pressable>}
  </View>
  <View style={S.searchRow}>
   <TextInput accessibilityLabel="Search trains" placeholder={renderSurfaceDirectory?"Search train, bus or stop":"Search station or line"} placeholderTextColor="#536c83"
    onChangeText={setQuery} value={query} maxLength={70} autoCorrect={false} returnKeyType="search"
    onSubmitEditing={()=>{if(matches.length===1)openMatch(matches[0])}} style={S.searchInput}/>
   {searching&&<Pressable accessibilityRole="button" accessibilityLabel="Clear train search" onPress={()=>setQuery('')} style={S.clear}>
    <Text style={S.back}>Clear</Text></Pressable>}
  </View>
  {searching?<View style={S.results} accessibilityLiveRegion="polite">
   {!matches.length&&!renderSurfaceDirectory&&<Text style={S.note}>No matching station or line.</Text>}
   {matches.map(result=><Pressable accessibilityRole="button" accessibilityLabel={'Open '+result.name+' on Line '+result.line.id}
    key={result.key} onPress={()=>openMatch(result)} style={({pressed})=>[S.row,pressed&&S.pressed]}>
    <RouteNo line={result.line}/><View style={S.left}><Text style={S.route}>{result.name}</Text>
    {result.choices&&<Text style={S.note}>{result.line.name}</Text>}</View>
   </Pressable>)}
  </View>:<>
  {mode==='near'&&(!valid||!!gps)&&<Pressable accessibilityRole="button" accessibilityLabel="My location" onPress={locate}
   disabled={gps.startsWith('Locating')} style={S.local}><Text style={S.back}>{gps||'Use my location'}</Text></Pressable>}
  {mode==='near'&&valid&&!rows.length&&<Text style={S.note}>No train stations within 1.5 km.</Text>}
  {rows.map(({line,list,d,index,stop,nearest})=><CompactArrivalRow key={line.id} route={line.id} name={line.name}
   destination={'To '+line.directions[d].terminal} stop={railDisplayStation(stop,line.id)+(mode==='near'?' · '+distanceLabel(nearest.meters):'')}
   times={list.map(a=>({minutes:a.t,live:a.live}))} color={line.color} contrast={line.contrast}
   accessibilityLabel={'View Line '+line.id+' route map'} onPress={()=>open({id:line.id,d,index})}/>)}
  {mode==='near'&&valid&&<NearbyBusBoard key={coords.join(',')} data={data} stops={stops} registerRefresh={registerRefresh} onStop={stop=>onStop(stop,coords)} renderSave={renderBusSave}/>}
  </>}
  {mode==='all'&&renderSurfaceDirectory?.(query,matches.length>0)}
 </View>;
}
const S=StyleSheet.create({
 mapKey:{flexDirection:'row',flexWrap:'wrap',gap:9,rowGap:4,paddingHorizontal:3,paddingVertical:3},
 mapKeyItem:{flexDirection:'row',alignItems:'center',gap:4},mapKeyText:{fontSize:11,color:ink,fontWeight:'650'},
 mapKeySymbol:{width:11,height:11,borderRadius:6,backgroundColor:white,borderColor:'#703994',borderWidth:2},
 selectedSymbol:{backgroundColor:'#703994'},trainSymbol:{width:17,height:17,resizeMode:'contain'},
 searchRow:{flexDirection:'row',paddingHorizontal:10,alignItems:'center',backgroundColor:'#fff',borderWidth:1,borderColor:border,borderRadius:12},
 searchInput:{minHeight:46,flex:1,color:ink,fontSize:15},clear:{minHeight:44,minWidth:50,justifyContent:'center',alignItems:'center'},results:{gap:3},
 screen:{gap:5},mapSwitch:{minHeight:44,justifyContent:'center',paddingHorizontal:7},fill:{flex:1,minWidth:0},
 backTarget:{width:44,minHeight:44,alignItems:'center',justifyContent:'center'},arrow:{fontSize:25,color:'#1754ad',fontWeight:'800'},
 local:{minHeight:44,alignSelf:'flex-start',paddingHorizontal:8,justifyContent:'center'},
 segment:{flexDirection:'row',backgroundColor:'#e4eefb',borderRadius:12,padding:4,gap:3},segmentChoice:{flex:1,minHeight:38,alignItems:'center',justifyContent:'center',borderRadius:9,paddingHorizontal:3},chosen:{backgroundColor:'#174e9e'},segmentText:{fontSize:14,fontWeight:'750',textAlign:'center',color:ink},chosenText:{color:white},
 actions:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},back:{color:'#1754ad',fontWeight:'800',fontSize:14,paddingVertical:3},row:{borderBottomWidth:1,borderColor:border,paddingVertical:5,paddingHorizontal:2,flexDirection:'row',gap:8,alignItems:'center'},pressed:{opacity:.62},
 left:{minWidth:0,flex:1,gap:1},titleRow:{flexDirection:'row',alignItems:'center',gap:8},no:{fontSize:17,lineHeight:26,fontWeight:'900',minWidth:27,paddingHorizontal:4,borderRadius:7,textAlign:'center',overflow:'hidden'},
 route:{color:ink,fontSize:15,fontWeight:'800'},destination:{color:ink,fontSize:14,fontWeight:'750'},station:{color:muted,fontSize:14,fontWeight:'650'},note:{color:muted,fontSize:13},source:{color:muted,fontSize:11},
 times:{minWidth:75,alignItems:'flex-end',gap:1,justifyContent:'center'},time:{fontSize:15,fontWeight:'650',color:muted,fontVariant:['tabular-nums']},first:{fontSize:20,fontWeight:'900',color:ink},
 mapControls:{position:'absolute',right:9,bottom:9,borderRadius:10,backgroundColor:white,borderWidth:1,borderColor:border,overflow:'hidden'},zoomButton:{width:43,height:42,alignItems:'center',justifyContent:'center',borderBottomWidth:StyleSheet.hairlineWidth,borderColor:border},zoomDisabled:{opacity:.4},zoomText:{fontSize:22,fontWeight:'800',color:ink},
 detailHead:{flexDirection:'row',alignItems:'center',gap:4},detailName:{color:ink,fontSize:17,fontWeight:'900',flex:1,minWidth:0},map:{overflow:'hidden',backgroundColor:'#edf4fc',borderColor:border,borderWidth:1,borderRadius:14},detailRow:{flexDirection:'row',alignItems:'center',gap:8,minHeight:87},stationControl:{flexDirection:'row',alignItems:'center',gap:2},selectedStation:{flex:1,fontSize:16,fontWeight:'800',color:ink},step:{width:44,minHeight:44,alignItems:'center',justifyContent:'center'}
});

