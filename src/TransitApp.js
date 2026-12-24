import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,AppState,BackHandler,NativeModules,Keyboard,Linking,Platform,Pressable,RefreshControl,ScrollView,StatusBar,StyleSheet,Switch,Text,TextInput,useWindowDimensions,View} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import {accessStops,EMPTY_POINT,areas,clock,covers,dist,flags,getPlannerData,grouped,idx,laterBoardings,liveClock,liveIDs,liveTerminal,neighbors,plan,routeLabel,scheduleAt,searchStops,surfaceStop,toronto,useDate,vivaStops,searchViva} from './router';
import {roadBoard,stopBoard,yrtTripFeed} from './feeds';
import RailScreen from './RailScreen';
import NearbyBusBoard from './NearbyBusBoard';
import TripMap,{routeColor} from './TripMap';
import TripSheetHandle from './TripSheetHandle';
import BusPage,{ArrivalTimes} from './BusPage';
import GoogleBusMap,{googleBusMapEnabled} from './GoogleBusMap';
import MapStopSheet from './MapStopSheet';
import FavoriteStar from './FavoriteStar';
import DirectionChoice from './DirectionChoice';
import CompactArrivalRow from './CompactArrivalRow';
import {agencyOf,busArrivals,chooseDirectoryArrival,widgetDepartureTimes,rawBusID,routeStopID,stopIDOf,stopKeyOf,stopOf} from './busDetail';
import {useBusBoards} from './useBusBoards';
import {startFeedCycle} from './feedCycle.mjs';
import {busDirectory,busDirectoryDirections,directoryTerminalCandidates,widgetPatterns,filterBusDirectory,nearbyYrtStops,busFromArrival,busRouteLayers,journeyKey,mapBusStops,withLiveYrt} from './busRoutes';
import {readSavedBuses,saveBusRecord,savedBusMap,changeSavedBuses} from './savedBuses.mjs';
import StartupScreen from './StartupScreen';
import {savedBusLabels} from './savedBusLabel.mjs';
import SponsorBanner,{useSponsorPlacement} from './SponsorBanner';
import {addressMatches} from './streetMap';
import {arrivalBoard} from './arrivalBoard';
import {backAction} from './backNavigation.mjs';
import {createVivaRefresh,directoryNearby,directorySearch} from './vivaDirectory.mjs';
import {cancelReminder,enableGeo,expireReminder,setReminder} from './reminders';
const savedDestination=text=>{
 const dest=String(text??'').trim().split(/\s+towards?\s+/i).at(-1);
 return dest.replace(/^(?:North|South|East|West)\s*-\s*/i,'').replace(/\s+-\s+(?:NB|SB|EB|WB)\b/i,'')
  .replace(/\s+Collegiate Institute\b/i,'').replace(/\s+Platform\s+\d+\b/i,'');
};
const savedStop=text=>String(text??'').replace(/\s+(?:North|South|East|West) Side\s*$/i,'').replace(/\s+at\s+/i,' / ');
const legColors=['#195bc1','#9e3c17','#6550aa'];
const ink='#102844',sky='#a9d5ff',border='#d6e3f0',muted='#435a72',paper='#f1f6fc',white='#fff';
const colors={low:['#def3df','#175b32','Low impact'],medium:['#fff0bd','#684700','Medium impact'],high:['#ffe2df','#84251f','High impact']};
const tabs=[['near','◎','Arrivals'],['plan','↔','Plan'],['saved','☆','Saved'],['roads','≋','Roads']];
const PREFIX='ttc.fav.v1';
const ARRIVALS_PAGE_SIZE=6;
const BUS_PREFIX='toronto-next.saved-buses.v1';
const refreshViva=createVivaRefresh({storage:AsyncStorage});
const timestamp=()=>toronto(new Date());
const vicinity=(a,d=1100)=>neighbors(['','','',a[0],a[1]],d).sort((x,y)=>x[1]-y[1]);
function B({label,onPress,solid=false,selected=false,a11y,style,disabled=false}){
 return <Pressable accessibilityRole="button" accessibilityLabel={a11y??label} accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[S.btn,(solid||selected)&&S.btnOn,pressed&&S.pressed,disabled&&{opacity:.55},style]}><Text style={[S.btnText,(solid||selected)&&{color:white}]}>{label}</Text></Pressable>
}
function Card({children,style}){return <View style={[S.card,style]}>{children}</View>}
function Caption({children}){return <Text style={S.cap}>{children}</Text>}
function Sub({children}){return <Text style={S.sub}>{children}</Text>}
function H({children}){return <Text accessibilityRole="header" style={S.h}>{children}</Text>}
function Pill({children}){return <Text style={S.pill}>{children}</Text>}
function Field({value,onChangeText,placeholder,label,hideLabel=false,onFocus,onSubmitEditing,returnKeyType,style}){
 return <>{!hideLabel&&<Text style={S.label}>{label}</Text>}<TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} onFocus={onFocus} onSubmitEditing={onSubmitEditing} returnKeyType={returnKeyType} maxLength={120} autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing" placeholder={placeholder} placeholderTextColor="#526982" style={[S.input,style]}/></>
}
function Options({rows,onPick,compact=false}){
 return <View style={S.options}>{rows.length?rows.map((r,i)=><Pressable key={(r.route??r.i)+':'+i} accessibilityRole="button" style={[S.option,compact&&S.mapOption]} onPress={()=>onPick(r)}><Text style={S.strong}>{r.name}</Text>{r.route?<Sub>Route · Jump to its nearest stop</Sub>:r.agency&&<Sub>{r.agency}{r.estimate?' · Approx. pin':''}</Sub>}</Pressable>):<Sub>No matches. Try the street name and number, or a stop.</Sub>}</View>
}
function SurfaceDirectoryRows({rows,data,registerRefresh,openRoute}){
 const key=rows.map(r=>r.key).join('|');
 // Only query the visible page and reuse the existing agency feed.
 const boards=useMemo(()=>rows.map(item=>{
  const candidates=directoryTerminalCandidates(item).map(match=>{
   const record=saveBusRecord(match.graph,match.leg,match.name,match.terminal);
   if(!record)return null;
   const focus=savedBusMap(record,busRouteLayers,routeColor);
   return focus?{record,focus,distance:match.distance}:null;
  }).filter(Boolean);
  return {item,candidates};
 }),[key]);
 const records=useMemo(()=>boards.flatMap(x=>x.candidates.map(c=>c.record)),[boards]);
 const result=useBusBoards(records,registerRefresh);
 const indexed=useMemo(()=>{
  const out=new Map();
  for(const agency of ['TTC','YRT']){
   const board=result[agency]?.board;if(!board)continue;
   for(const row of board.rows){
    const k=agency+'|'+row.route+'|'+row.id,entry=out.get(k)??{updated:board.updated,rows:[]};
    entry.rows.push(row);out.set(k,entry);
   }
  }
  return out;
 },[result.TTC?.board,result.YRT?.board]);
 return <>
  <Sub>Departures from route terminals</Sub>
  {boards.map(({item,candidates})=>{
   const etaFor=(c,horizon)=>busArrivals(c.record,c.focus,indexed.get(agencyOf(c.record)+'|'+rawBusID(c.record.route)+'|'+stopIDOf(c.record)),result.ms,data,horizon);
   let {chosen,times}=chooseDirectoryArrival(candidates,etaFor);
   const record=chosen?.record;
   const [,minute]=toronto(new Date(result.ms));
   times=times.map(t=>t.minutes>180?{...t,label:(minute+t.minutes>=1440?'Tomorrow ':'')+clock(minute+t.minutes)}:t);
   const tag=times.length?(times.every(t=>t.live)?'Live':times.some(t=>t.live)?'Live + sched.':'Scheduled'):'No ETA';
   return <CompactArrivalRow key={item.key} route={item.route} name={item.name}
    destination={record?'To '+savedDestination(record.terminal):undefined}
    stop={record?'From '+savedStop(stopOf(record)[2]):item.agency+' '+item.type.toLowerCase()}
    times={times} tag={tag} color={item.agency==='TTC'?'#194c37':'#205482'}
    accessibilityLabel={'Open '+item.agency+' '+item.route+' route'} onPress={()=>openRoute(item)}/>;
  })}
 </>;
}
// Keep transient drag state local: the trip results, arrivals and search state
// must not re-render on every pointer movement.
function PlanMapResize({large,small,expanded,onChange,blocked,renderMap}){
 const [drag,setDrag]=useState(null);
 const base=expanded&&!blocked?small:large;
 const height=blocked?base:Math.min(large,Math.max(small,base+(drag??0)));
 return <>
  {renderMap(height)}
  {!blocked&&<TripSheetHandle expanded={expanded} onChange={onChange} onDrag={setDrag}/>}
 </>;
}
function Main(){
 const [date,setDate]=useState(()=>timestamp()[0]),[data,setData]=useState(null),[loadError,setLoadError]=useState(false),[loadAttempt,setLoadAttempt]=useState(0);
 const [tab,setTab]=useState('near'),[arrivalMode,setArrivalMode]=useState('rail'),[anchor,setAnchor]=useState(areas.finch),[i,setI]=useState(null),[route,setRoute]=useState(''),[q,setQ]=useState(''),[searching,setSearching]=useState(false);
 const [now,setNow]=useState(0),[surfaceBoard,setSurfaceBoard]=useState(null),[refresh,setRefresh]=useState(0);
 const [favorites,setFavorites]=useState({}),[from,setFrom]=useState({name:'',i:null}),[to,setTo]=useState({name:'',i:null}),[fast,setFast]=useState(true),[plans,setPlans]=useState([]),[planStatus,setPlanStatus]=useState(''),[showPick,setShowPick]=useState(null);
 const [roads,setRoads]=useState([]),[roadState,setRoadState]=useState('');
 const [alarm,setAlarm]=useState(null),[alarmStatus,setAlarmStatus]=useState(''),[alarmBusy,setAlarmBusy]=useState(false),[ride,setRide]=useState(null);
 const [busPageIndex,setBusPageIndex]=useState(0),[directoryPage,setDirectoryPage]=useState(0);
 const [savedBuses,setSavedBuses]=useState(null),[openedBus,setOpenedBus]=useState(null),[saveError,setSaveError]=useState('');
 const [arrivalBus,setArrivalBus]=useState(null),[busChoices,setBusChoices]=useState([]),[mapStop,setMapStop]=useState(null),[mapRoute,setMapRoute]=useState(null),[planMapFailed,setPlanMapFailed]=useState(false),[showMapStops,setShowMapStops]=useState(false);
 const busWrites=useRef(Promise.resolve()),committedBuses=useRef(null);
 const planner=useMemo(()=>tab==='plan'&&data?getPlannerData(date):null,[tab,data,date]);
 const scroll=useRef(null),savedLoad=useRef(false),planGeneration=useRef(0);
 const [planLocating,setPlanLocating]=useState(false),gpsGeneration=useRef(0);
 const [nearbyMode,setNearbyMode]=useState(false),[nearbyPoint,setNearbyPoint]=useState(null),[selectedRail,setSelectedRail]=useState(null),[surfaceFromNearby,setSurfaceFromNearby]=useState(false);
 const tabHistory=useRef([]),stopHistory=useRef([]),nearbyFromStop=useRef(null),surfaceTab=useRef(null);
 const [pulling,setPulling]=useState(false);
 const refreshers=useRef(new Set()),pullBusy=useRef(false);
 const registerRefresh=useRef(fn=>{refreshers.current.add(fn);return ()=>refreshers.current.delete(fn)}).current;
 async function pullToRefresh(){
  if(pullBusy.current)return;
  pullBusy.current=true;setPulling(true);
  try{
   await Promise.allSettled([...refreshers.current].map(fn=>Promise.resolve().then(()=>fn(true))));
  }finally{pullBusy.current=false;setPulling(false)}
 }
 const [devicePoint,setDevicePoint]=useState(null),[routeChoice,setRouteChoice]=useState(null),[details,setDetails]=useState(false);
 const [vivaDirectory,setVivaDirectory]=useState(null);
 const [tripGraph,setTripGraph]=useState(null),[focusedLeg,setFocusedLeg]=useState(null),[sheetExpanded,setSheetExpanded]=useState(false);
 const getViva=useMemo(()=>(point,limit=1100,max=10)=>nearbyYrtStops(point,limit,max,
  vivaDirectory?directoryNearby(vivaDirectory,point,limit,max):vivaStops(point,limit,max)),[vivaDirectory]);
 const [vivaArrival,setVivaArrival]=useState(null),[vivaPin,setVivaPin]=useState(null);
 const singleViva=useMemo(()=>{const stop=tab==='plan'?vivaPin:vivaArrival;return stop?[stop]:[]},[tab,vivaPin,vivaArrival]);
 const {height:screenH}=useWindowDimensions();
 const currentTo=useRef(to);currentTo.current=to;

 useEffect(()=>{
  const t=setTimeout(()=>{try{
   const f=useDate(date);const nearby=vicinity(anchor);setData(f);setLoadError(false);setI(nearby[0]?.[0]??null);planGeneration.current++;gpsGeneration.current++;setPlanLocating(false);setFrom(EMPTY_POINT);setTo(EMPTY_POINT);setShowPick(null);setPlanStatus('');setPlans([]);setTripGraph(null);setFocusedLeg(null);
  }catch(e){console.warn(e);setLoadError(true)}},30);return()=>clearTimeout(t)
 },[date,loadAttempt]);
 useEffect(()=>{
  let flag=true;
  AsyncStorage.getItem(PREFIX).then(s=>{if(flag&&s)setFavorites(JSON.parse(s));}).catch(()=>{}).finally(()=>{savedLoad.current=true});
  AsyncStorage.getItem(BUS_PREFIX).then(value=>{if(flag){committedBuses.current=readSavedBuses(value);setSavedBuses(committedBuses.current)}}).catch(()=>{if(flag)setSaveError('Saved buses unavailable. Reopen the app to try again.')});
  function foreground(){setDate(timestamp()[0]);setRefresh(n=>n+1);expireReminder().then(r=>{if(flag)setAlarm(r)}).catch(()=>{})}
  const checkStops=()=>refreshViva(next=>{if(flag)setVivaDirectory(next)}).catch(()=>{});
  foreground();checkStops();const s=AppState.addEventListener('change',next=>{if(next==='active'){foreground();checkStops()}});
  const timer=setInterval(()=>{if(AppState.currentState==='active')foreground()},45000);
  return()=>{flag=false;clearInterval(timer);s.remove()}
 },[]);
 useEffect(()=>{if(savedLoad.current)AsyncStorage.setItem(PREFIX,JSON.stringify(favorites)).catch(()=>{})},[favorites]);
 const surfaceKey=tab==='near'&&arrivalMode==='surface'&&!vivaArrival&&data?.stops[i]?
  JSON.stringify([data.stops[i][0],route]):null;
 const currentBoard=surfaceKey&&surfaceBoard?.key===surfaceKey?surfaceBoard:null;
 const live=currentBoard?.rows??[],sched=currentBoard?.schedule??[];
 const liveState=surfaceKey&&surfaceBoard?.key===surfaceKey?surfaceBoard.status:'';
 useEffect(()=>{
  if(!surfaceKey)return;
  const ids=liveIDs(data.stops[i]);
  const save=(rows,status)=>setSurfaceBoard(prev=>({...prev,key:surfaceKey,rows,status}));
  return startFeedCycle({app:AppState,register:registerRefresh,
   onStart:()=>{
    const [day,t]=timestamp();setNow(t);
    setSurfaceBoard(prev=>({key:surfaceKey,schedule:scheduleAt(i,t,day,route),rows:prev?.key===surfaceKey?prev.rows:[],status:ids.length?'pending':'none'}));
   },
   load:force=>ids.length?stopBoard(ids,force):null,
   commit:value=>save(value?.rows??[],ids.length?'ok':'none'),onError:()=>save([],'error')
  });
 },[data,i,route,refresh,surfaceKey,registerRefresh]);
 useEffect(()=>{
  if(tab!=='roads')return;
  setRoads([]);
  return startFeedCycle({app:AppState,register:registerRefresh,load:roadBoard,onStart:()=>setRoadState('pending'),
   commit:rows=>{setRoads(rows.map(x=>[dist(anchor[0],anchor[1],x[0],x[1]),x]).filter(([d])=>d<=2500).sort((a,b)=>a[0]-b[0]).slice(0,18));setRoadState('ok')},
   onError:()=>setRoadState('error')
  });
 },[tab,anchor,registerRefresh]);
  const toTop=()=>scroll.current?.scrollTo({y:0,animated:false});
 function changeBus(record,remove=false){
  if(!committedBuses.current||!record)return Promise.resolve(false);
  const d=stopKeyOf(stopOf(record),record);
  busWrites.current=busWrites.current.then(async()=>{
   const list=committedBuses.current;
   const current=list.find(x=>stopKeyOf(stopOf(x),x)===d);
   if(!remove&&current)return true;
   const next=changeSavedBuses(list,current??record,remove);
   if(!next){setSaveError(list.length>=30?'Remove a saved bus before adding another.':'This route and stop could not be saved.');return false}
   await AsyncStorage.setItem(BUS_PREFIX,JSON.stringify(next));committedBuses.current=next;setSavedBuses(next);setSaveError('');
   if(remove)setOpenedBus(open=>open?.key===(current??record).key?null:open);
   return true;
  }).catch(()=>{setSaveError('Could not save changes. Try again.');return false});
  return busWrites.current;
 }
 const go=next=>{if(next===tab)return;if(showPick==='map-to')setShowPick(null);setOpenedBus(null);setArrivalBus(null);setBusChoices([]);tabHistory.current.push(tab);if(tabHistory.current.length>16)tabHistory.current.shift();setTab(next);setRide(null);toTop()};
 const resetSurface=()=>{setArrivalMode('rail');setVivaArrival(null);setRide(null);setSearching(false);setQ('');setRoute('');setSurfaceFromNearby(false);toTop()};
 const snapshotStop=()=>({anchor,i,route,q:searching?'':q,vivaArrival,surfaceFromNearby,nearbyMode});
 const rememberStop=()=>{stopHistory.current.push(snapshotStop());if(stopHistory.current.length>16)stopHistory.current.shift()};
 function restoreStop(p){
  setArrivalMode('surface');setAnchor(p.anchor);setI(p.i);setRoute(p.route);
  setQ(p.q);setVivaArrival(p.vivaArrival);setSurfaceFromNearby(p.surfaceFromNearby);setNearbyMode(p.nearbyMode);
  setRide(null);setSearching(false);toTop();
 }
 function leaveSurface(){
  stopHistory.current=[];const origin=surfaceTab.current;surfaceTab.current=null;resetSurface();
  if(origin){if(tabHistory.current.at(-1)===origin)tabHistory.current.pop();setTab(origin)}
 }
 function goHome(){
  Keyboard.dismiss();setDirectoryPage(0);tabHistory.current=[];stopHistory.current=[];nearbyFromStop.current=null;surfaceTab.current=null;
  setOpenedBus(null);setArrivalBus(null);setBusChoices([]);setMapStop(null);setMapRoute(null);resetSurface();setTab('near');setNearbyMode(false);setSelectedRail(null);setShowPick(null);setVivaPin(null);setDetails(false);setFocusedLeg(null);setSheetExpanded(false);
 }
 const pageBack=backAction({tab,arrivalMode,ride,searching,vivaArrival,surfaceFromNearby,showPick,vivaPin,details,focusedLeg,selectedRail,nearbyMode,openedBus,arrivalBus,busChoices,mapStop,mapRoute,
  hasTabHistory:tabHistory.current.length>0,hasStopHistory:stopHistory.current.length>0,
  nearbyFromStop:nearbyFromStop.current,surfaceTab:surfaceTab.current});
 const back=useRef(()=>false);
 back.current=()=>{
  switch(pageBack){
   case 'picker': Keyboard.dismiss();setShowPick(null);break;
   case 'pin': setVivaPin(null);break;
   case 'mapRoute': setMapRoute(null);toTop();break;
   case 'mapStop': setMapStop(null);break;
   case 'arrivalBus': setArrivalBus(null);setBusChoices([]);toTop();break;
   case 'savedBus': setOpenedBus(null);toTop();break;
   case 'routeMap': setFocusedLeg(null);break;
   case 'steps': setDetails(false);break;
   case 'tab':{
    let target;while(tabHistory.current.length&&(!target||target===tab))target=tabHistory.current.pop();
    setTab(!target||target===tab?'near':target);toTop();break;
   }
   case 'ride': setRide(null);break;
   case 'search': Keyboard.dismiss();setSearching(false);break;
   case 'viva': setVivaArrival(null);setQ('');break;
   case 'previousStop': restoreStop(stopHistory.current.pop());break;
   case 'surfaceTab':
   case 'surface': leaveSurface();break;
   case 'line': setSelectedRail(null);toTop();break;
   case 'nearbyToStop':{const p=nearbyFromStop.current;nearbyFromStop.current=null;stopHistory.current=p.history;surfaceTab.current=p.surfaceTab;restoreStop(p);break}
   case 'nearby': setNearbyMode(false);toTop();break;
   default: return false;
  }
  return true;
 };
 useEffect(()=>{if(Platform.OS!=='android'||!BackHandler?.addEventListener)return;
  const sub=BackHandler.addEventListener('hardwareBackPress',()=>{back.current();return true});
  return ()=>sub.remove();
 },[]);
 function select(n,r='',record=true,nextAnchor=anchor){
  if(tab!=='near'){surfaceTab.current=tab;stopHistory.current=[]}
  else if(record&&arrivalMode==='surface'&&(vivaArrival||n!==i||r!==route||nextAnchor!==anchor))rememberStop();

  setArrivalMode('surface'); setVivaArrival(null); setI(n);setRoute(r);setRide(null);setSearching(false);
  if(tab!=='near')go('near');
 }
 function openNearbyStop(stop,point){
  stopHistory.current=[];surfaceTab.current=null;setAnchor([...point,'My location']);setSurfaceFromNearby(true);
  if(stop.agency==='Viva'){
   setI(null);setRoute('');setRide(null);setSearching(false);setQ('');
   setArrivalMode('surface');setVivaArrival(stop);
  }else{setQ('');select(stop.i,stop.route??'',false)}
  scroll.current?.scrollTo({y:0,animated:false});
 }
 function pickViva(stop){
  if(vivaArrival?.key!==stop.key)rememberStop();
  setVivaArrival(stop);setSearching(false);setQ(stop.name);toTop()
 }
 const keyOf=(st,r)=>(st[1]||st[2])+'|'+r;
 function toggle(st,r=''){
  const k=keyOf(st,r);
  setFavorites(prev=>{const next={...prev};if(next[k])delete next[k];else next[k]={stop:st,route:r};return next})
 }
 function matched(st){
  const matches=(data.byCode.get(st[1])||[]).filter(n=>dist(st[3],st[4],data.stops[n][3],data.stops[n][4])<100);
  if(matches.length)return matches[0];
  return data.stops.findIndex(x=>x[2]===st[2]&&dist(st[3],st[4],x[3],x[4])<100)
 }
 function pick(row){
  setQ(row.name);
  if(!row.route)return select(row.i);
  let best=null;
  for(const p of data.patterns)if(p[0]===row.route)for(let j=0;j<p[2].length-1;j++){
   const n=p[2][j];if(flags(n)&1)continue;const st=data.stops[idx(n)],d=dist(anchor[0],anchor[1],st[3],st[4]);if(!best||d<best[1])best=[idx(n),d];
  }
  if(best)select(best[0],row.route)
 }
 function resetPlan(){
  planGeneration.current++;setPlans([]);setPlanStatus('');setRouteChoice(null);setTripGraph(null);setFocusedLeg(null);setDetails(false);setVivaPin(null);
 }
 function editPoint(side,name){
  if(side==='from'){gpsGeneration.current++;setPlanLocating(false)}
  resetPlan();(side==='from'?setFrom:setTo)({name,i:null});setShowPick(side)
 }
 function pickPoint(side,row){
  if(side==='from'){gpsGeneration.current++;setPlanLocating(false)}
  resetPlan();(side==='from'?setFrom:setTo)(row);setShowPick(null);Keyboard.dismiss();
  const a=side==='from'?row:from,b=side==='to'?row:to;
  if((a.point||a.i!==null)&&(b.point||b.i!==null))planNow(a,b);
 }
 function swapPoints(){
  gpsGeneration.current++;setPlanLocating(false);resetPlan();
  setFrom(to);setTo(from);setShowPick(null);Keyboard.dismiss();
  if((to.point||to.i!==null)&&(from.point||from.i!==null))planNow(to,from);
 }
 async function usePlanLocation(){
  resetPlan();setShowPick(null);Keyboard.dismiss();const token=++gpsGeneration.current;
  setPlanLocating(true);
  try{
   if(!(await Location.requestForegroundPermissionsAsync()).granted)throw Error('Location is off. Search by stop instead.');
   const {coords:p}=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});
   if(token===gpsGeneration.current){
    const point=[p.latitude,p.longitude],row={name:'Your location',i:null,point,gps:true};
    setDevicePoint(point);setFrom(row);setVivaPin(null);
    const nextTo=currentTo.current;
    if(nextTo.point||nextTo.i!==null)planNow(row,nextTo);
   }
  }catch(e){if(token===gpsGeneration.current)setPlanStatus(e.message?.startsWith('Location is off.')?e.message:'Couldn’t get your location. Search by stop instead.')}
  finally{if(token===gpsGeneration.current)setPlanLocating(false)}
 }
 async function planNow(aFrom=from,bTo=to){
  const gen=++planGeneration.current;
  setShowPick(null);setPlans([]);setRouteChoice(null);setTripGraph(null);setFocusedLeg(null);setDetails(false);setVivaPin(null);Keyboard.dismiss();
  if(!planner)return;
  const a=aFrom.point??aFrom.i,b=bTo.point??bTo.i;
  if(a===null||b===null)return setPlanStatus('Choose a start and destination.');
  if((!aFrom.point&&!bTo.point&&grouped(a,planner).includes(b))||(aFrom.point&&bTo.point&&dist(...aFrom.point,...bTo.point)<30))return setPlanStatus('Choose a different destination.');
  setPlanStatus('Finding buses and trains…');toTop();
  const service=await yrtTripFeed().catch(()=>null);
  if(gen!==planGeneration.current)return;
  try{
   const nowMs=Date.now(),[d,t]=toronto(new Date(nowMs));
   if(d!==date)return setPlanStatus('The service date changed. Search again.');
   const graph=withLiveYrt(planner,service,d,t,nowMs);
   if(!covers(graph,d))return setPlanStatus('No current trips to show.');
   if(!accessStops(a,graph).length||!accessStops(b,graph).length)return setPlanStatus('No boardable route found near this start or destination.');
   const x=plan(a,b,t,d,graph,true).map(p=>({...p,date:d,id:journeyKey(p),later:laterBoardings(p.legs[0],d,graph)}));
   setTripGraph(graph);setPlans(x);setPlanStatus(x.length?'':'No upcoming trips found. Try the regional planner below.');
  }catch{setPlanStatus('Couldn’t find trips. Try again.')}
 }
 function submitPlace(side){
  const row=side==='from'?from:to;
  if(row.point||row.i!==null){planNow();return}
  const opts=planOptions(row),exact=exactPlanOption(row,opts);
  if(exact||opts.length===1)pickPoint(side,exact??opts[0]);
  else setShowPick(side);
 }
 function openRegionalMaps(){
  // Never put device GPS coordinates in a third-party link. Maps can request location itself.
  const endpoint=x=>x.gps?'':x.estimate?x.name:x.i!==null&&planner?.stops[x.i]?planner.stops[x.i].slice(3,5).join(','):x.name.trim();
  const params=[['api','1'],['travelmode','transit'],['origin',endpoint(from)],['destination',endpoint(to)]];
  const url='https://www.google.com/maps/dir/?'+params.filter(([,v])=>v).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
  Linking.openURL(url).catch(()=>setPlanStatus('Couldn’t open Google Maps.'));
 }
 async function arm(st,time,source){
  setAlarmBusy(true);setAlarmStatus('');
  try{setAlarm(await setReminder(st,time,source));setRide(null);scroll.current?.scrollTo({y:0,animated:true})}
  catch(e){setAlarmStatus(e.message||'Couldn’t set the reminder.');scroll.current?.scrollTo({y:0,animated:true})}
  finally{setAlarmBusy(false)}
 }
 async function gps(value){
  if(!value||alarmBusy)return;
  setAlarmBusy(true);setAlarmStatus('');
  try{setAlarm(await enableGeo(alarm));}
  catch(e){setAlarmStatus(e.message||'Couldn’t turn on the GPS reminder.')}
  finally{setAlarmBusy(false)}
 }
 async function stopAlarm(){
  setAlarmBusy(true);
  try{await cancelReminder();setAlarm(null);setAlarmStatus('Stop reminder cancelled.');}catch{setAlarmStatus('Couldn’t cancel the reminder. Try again.')}
  finally{setAlarmBusy(false)}
 }
 function byRoute(){
  const buckets=new Map();
  for(const r of sched){
   const b=buckets.get(r.route)||{schedule:[],predictions:[]};
   b.schedule.push(...r.scheduled.map(t=>({t,head:r.head,terminal:r.terminal,schedule:true})));buckets.set(r.route,b)
  }
  for(const r of live)if(!route||route===r.route){
   const b=buckets.get(r.route)||{schedule:[],predictions:[]};
   b.predictions.push(r);buckets.set(r.route,b)
  }
  return [...buckets].map(([r,b])=>{
   const list=arrivalBoard(b.predictions,b.schedule,now,Date.now());
   return [r,list,list.filter(x=>!x.schedule)];
  }).filter(([,x])=>x.length).sort((a,b)=>a[1][0].t-b[1][0].t);
 }
 function busDestination(a){
  const terminal=a.schedule?(a.terminal?{name:a.terminal,verified:true}:null):liveTerminal(a);
  return terminal?(terminal.verified||terminal.planned?'To ':'Last reported: ')+terminal.name:'Destination unavailable';
 }
 function vivaRow(stop,onPress){
  return <Pressable key={stop.key} accessibilityRole="button" accessibilityLabel={'Viva '+stop.name+', stop '+stop.code}
    onPress={onPress} style={[S.option,(vivaArrival?.key===stop.key||vivaPin?.key===stop.key)&&S.activeRow]}>
   <View style={S.line}><Text style={[S.strong,{flex:1}]}>{stop.name}</Text>{Number.isFinite(stop.meters)&&<Sub>{Math.round(stop.meters)} m</Sub>}</View>
   <Sub>{stop.labels.join(' · ')} · #{stop.code}</Sub>
  </Pressable>
 }
 const arrivalRecord=m=>m&&saveBusRecord(m.graph,m.leg,m.name,m.terminal);
 function chooseArrivalBus(match){
  const record=arrivalRecord(match);
  if(record){setArrivalBus(record);setBusChoices([]);toTop()}
 }
 function arrivalMatches(agency,route,ids,row,terminal){
  const match=(row&&busFromArrival(agency,route,ids,row,null))||
   (terminal&&busFromArrival(agency,route,ids,null,terminal));
  return match?[match]:busFromArrival(agency,route,ids,null,null,true);
 }
 function showArrivalChoices(options){
  setBusChoices(options);toTop();
 }
 function openFromArrival(agency,route,ids,row,terminal){
  const options=arrivalMatches(agency,route,ids,row,terminal);
  if(options.length===1)chooseArrivalBus(options[0]);else if(options.length)showArrivalChoices(options);
 }
 function saveArrival(record){
  if(!record)return null;
  const saved=savedBuses?.some(r=>stopKeyOf(stopOf(r),r)===stopKeyOf(stopOf(record),record));
  return <FavoriteStar accessibilityLabel={(saved?'Remove saved ':'Save ')+record.name+' to '+record.terminal+' at '+stopOf(record)[2]}
   saved={saved} disabled={!savedBuses} onPress={()=>changeBus(record,!!saved)}/>;
 }
 function saveAtArrival(options){
  if(options.length===1)return saveArrival(arrivalRecord(options[0]));
  if(options.length>1)return <FavoriteStar accessibilityLabel="Choose a direction to save this bus" onPress={()=>showArrivalChoices(options)}/>;
  return null;
 }
 function matchesNearby(row){
  const {stop,live,reported,terminal}=row;
  const ids=stop.agency==='TTC'?liveIDs(data.stops[stop.i]):[stop.key];
  return arrivalMatches(row.operator??stop.agency,stop.route,ids,live[0],reported?null:terminal);
 }
 function openNearbyRoute(row){
  const options=matchesNearby(row);
  if(options.length===1)chooseArrivalBus(options[0]);else if(options.length)showArrivalChoices(options);
 }
 function renderViva(){return <NearbyBusBoard data={data} stops={singleViva} registerRefresh={registerRefresh}
  onRoute={tab==='near'?openNearbyRoute:undefined} renderSave={tab==='near'?row=>saveAtArrival(matchesNearby(row)):undefined} single/>}

 const st=data&&i!==null?data.stops[i]:null,needsUpdate=data&&!covers(data,date);
 const planMinute=tab==='plan'?timestamp()[1]:null;
 const sorted=plans.filter(x=>x.date===date).sort(fast?(a,b)=>a.t-b.t||a.rides-b.rides:(a,b)=>a.rides-b.rides||a.t-b.t);
 const chosenTrip=sorted.find(x=>x.id===routeChoice)||sorted[0];
 const mapGraph=tripGraph??planner,chosenLeg=focusedLeg==null?null:chosenTrip?.legs[focusedLeg];
 const routeMap=useMemo(()=>{
  if(!chosenLeg||!mapGraph)return null;
  const result=busRouteLayers(mapGraph,chosenLeg);
  return result?{...result,key:chosenTrip.id+'|'+focusedLeg,color:routeColor(mapGraph.routes[chosenLeg.r])}:null
 },[chosenTrip,chosenLeg,focusedLeg,mapGraph]);
 const rideName=l=>{
  const r=mapGraph.routes[l.r],id=r?.[0]??l.r;
  return r?.[3]==='Viva'?'Viva '+id.replace(/^./,ch=>ch.toUpperCase()):[r?.[3]??'TTC',id].join(' ');
 };
 const chosenBus=useMemo(()=>routeMap&&chosenLeg?saveBusRecord(mapGraph,chosenLeg,rideName(chosenLeg),routeMap.terminal):null,[routeMap,chosenLeg,mapGraph]);
 const savedMap=useMemo(()=>openedBus?savedBusMap(openedBus,busRouteLayers,routeColor):null,[openedBus]);
 const arrivalMap=useMemo(()=>arrivalBus?savedBusMap(arrivalBus,busRouteLayers,routeColor):null,[arrivalBus]);
 const pinRoute=useMemo(()=>mapRoute?savedBusMap(mapRoute,busRouteLayers,routeColor):null,[mapRoute]);
 const planPaths=useMemo(()=>{
  if(!chosenTrip)return [];
  const point=i=>mapGraph.stops[i]?.slice(3,5);
  const fromPoint=from.point??(from.i!=null?point(from.i):null);
  const toPoint=to.point??(to.i!=null?point(to.i):null);
  const out=[];
  const link=(a,b)=>{if(a&&b&&dist(...a,...b)>18)out.push({points:[a,b],color:'#596575',walk:true})};
  let prior=fromPoint;
  for(const [j,l] of chosenTrip.legs.entries()){
   const start=point(l.board.i),end=point(l.arr),used=(l.via??[]).map(point).filter(Boolean);
   const route=busRouteLayers(mapGraph,l);
   const points=route?.ridden?.length>1?route.ridden:used.length>1?used:[start,end].filter(Boolean);
   link(prior,start);
   if(points.length>1)out.push({points,color:legColors[j],leg:j});
   prior=end;
  }
  link(prior,toPoint);
  return out;
 },[chosenTrip,mapGraph,from,to]);
 const planKeyStops=useMemo(()=>{
  const stops=new Map();
  for(const leg of chosenTrip?.legs??[]){
   for(const i of [leg.board.i,leg.arr]){
    const s=mapGraph.stops[i];
    if(s)stops.set(s[0],{id:s[0],name:s[2],point:s.slice(3,5)});
   }
  }
  return [...stops.values()];
 },[chosenTrip,mapGraph]);
 const savedLabels=useMemo(()=>savedBusLabels(savedBuses??[]),[savedBuses]);
 const savedFocuses=useMemo(()=>new Map((savedBuses??[]).map(r=>[r.key,savedBusMap(r,busRouteLayers,routeColor)])),[savedBuses]);
 useEffect(()=>{
  if(Platform.OS!=='android'||!savedBuses||!NativeModules.ArrivalWidget)return;
  const sync=()=>{
  const now=Date.now();
  const choices=savedBuses.flatMap(bus=>{
   const focus=savedFocuses.get(bus.key),stop=stopIDOf(bus);
   if(!focus?.stopRows?.length||!stop)return [];
   const stops=focus.stopRows.map(s=>routeStopID(s,bus));
   return [{route:rawBusID(bus.route),agency:agencyOf(bus),stop,name:bus.name,destination:savedDestination(bus.terminal),
    stopName:savedStop(stopOf(bus)[2]),direction:String(focus.direction??''),stops,departures:widgetDepartureTimes(bus,focus,data,now),alternatives:widgetPatterns(bus)}];
  });
  let payload=JSON.stringify(choices);
  if(payload.length>480000)payload=JSON.stringify(choices.map(x=>({...x,alternatives:[]})));
  NativeModules.ArrivalWidget.syncChoices(payload).catch(()=>{});
  };
  sync();
  const sub=AppState.addEventListener('change',state=>{if(state==='active')sync()});
  return ()=>sub.remove();
 },[savedBuses,savedFocuses,data]);
 const savedBoards=useBusBoards(tab==='saved'&&!openedBus?savedBuses??[]:[],registerRefresh);
 const busPage=(record,focus)=><BusPage key={record.key} record={record} focus={focus} savedBuses={savedBuses} onSave={changeBus}
  data={data} registerRefresh={registerRefresh} height={Math.min(305,Math.max(190,screenH*.36))} onPick={()=>scroll.current?.scrollTo({y:0,animated:true})}/>;
 const favoriteTimes=bus=>{
  const row=savedBoards[agencyOf(bus)];
  return <ArrivalTimes times={busArrivals(bus,savedFocuses.get(bus.key),row?.board,savedBoards.ms,data)} pending={!row} compact scheduleHint empty="No times"/>;
 };
 const rideIsBus=l=>['0','3'].includes(String(mapGraph.routes[l.r]?.[2]));
 const openRide=(trip,n)=>{
  setRouteChoice(trip.id);setVivaPin(null);setDetails(false);setFocusedLeg(n);setSheetExpanded(false);toTop();
 };
 function renderSurfaceDirectory(query,hasRailMatches){
  const text=query.trim(),matches=filterBusDirectory(busDirectory(),text),size=10;
  const total=Math.max(1,Math.ceil(matches.length/size));
  const page=text?0:Math.min(directoryPage,total-1);
  const shown=matches.slice(page*size,(page+1)*size);
  const ttc=text?searchStops(text,false).filter(row=>!row.route).slice(0,4):[];
  const viva=text?(vivaDirectory?directorySearch(vivaDirectory,text):searchViva(text)).slice(0,4):[];
  const openRoute=item=>{
   const opts=busDirectoryDirections(item);Keyboard.dismiss();
   if(opts.length===1)chooseArrivalBus(opts[0]);
   else if(opts.length)showArrivalChoices(opts);
  };
  if(!shown.length&&!ttc.length&&!viva.length)return hasRailMatches?null:<Sub>No matching route or stop.</Sub>;
  return <View style={S.directory}>
   {!!shown.length&&<><H>Bus &amp; Streetcar</H>
    <SurfaceDirectoryRows rows={shown} data={data} registerRefresh={registerRefresh} openRoute={openRoute}/>
    {!text&&total>1&&<View style={S.arrivalsPager}>
     <B label="Previous" a11y="Previous route directory page" disabled={page===0} onPress={()=>setDirectoryPage(page-1)}/>
     <Sub>Page {page+1} of {total}</Sub>
     <B label="Next" a11y="Next route directory page" disabled={page+1>=total} onPress={()=>setDirectoryPage(page+1)}/>
    </View>}
    {!!text&&matches.length>size&&<Sub>Type a route number or add more of the name.</Sub>}
   </>}
   {!!(ttc.length||viva.length)&&<><H>Stops</H>
    {!!ttc.length&&<Options compact rows={ttc} onPick={row=>{Keyboard.dismiss();pick(row);toTop()}}/>}
    {viva.map(stop=>vivaRow(stop,()=>{Keyboard.dismiss();setArrivalMode('surface');pickViva(stop)}))}
   </>}
  </View>;
 }
 const selectingDestination=showPick==='map-to';
 const selectMapDestination=(point,name)=>{
  if(!selectingDestination||!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite)||Math.abs(point[0])>90||Math.abs(point[1])>180)return;
  setMapStop(null);setSheetExpanded(false);
  pickPoint('to',{i:null,point,name:typeof name==='string'&&name.trim()?name.trim().slice(0,120):'Map pin'});
 };
 const openMapStop=stop=>{
  if(selectingDestination){selectMapDestination(stop.point,stop.name);return}
  Keyboard.dismiss();setShowPick(null);setVivaPin(null);setMapStop(stop);toTop()
 };
 const openMapRoute=match=>{
  const record=match&&saveBusRecord(match.graph,match.leg,match.name,match.terminal);
  if(record){setMapRoute(record);toTop()}
 };
 const pinUse=(side,stop)=>{setMapStop(null);pickPoint(side,{i:null,point:stop.point,name:stop.name,agency:stop.agency})};
 const planOptions=(point)=>{const near=devicePoint||anchor;return [...addressMatches(point.name,near),...searchStops(point.name,true,'',planner)].slice(0,4)};
 function exactPlanOption(point,options){
  const norm=value=>value.trim().toLowerCase().replace(/\s+/g,' ');
  const matches=options.filter(row=>norm(row.name)===norm(point.name));
  const top=matches[0];
  if(!top)return null;
  return matches.every(row=>row===top||(top.i!==null&&row.i!==null&&top.i===row.i)||
   (top.point&&row.point&&dist(...top.point,...row.point)<25))?top:null;
 }
 useEffect(()=>{
  if(tab!=='plan'||!planner||showPick!=='to'||to.point||to.i!==null||to.name.trim().length<3||(!from.point&&from.i===null))return;
  const generation=planGeneration.current;
  const timer=setTimeout(()=>{
   if(generation!==planGeneration.current)return;
   const exact=exactPlanOption(to,planOptions(to));
   if(exact)pickPoint('to',exact);
  },420);
  return()=>clearTimeout(timer);
 },[tab,planner,from,to,showPick]);
 const labels={saved:'Saved',roads:'Road restrictions'};
 const board=tab==='near'&&arrivalMode==='surface'&&st?byRoute():[];
 const busPageCount=Math.max(1,Math.ceil(board.length/ARRIVALS_PAGE_SIZE));
 const currentBusPage=Math.min(busPageIndex,busPageCount-1);
 const pageRows=board.slice(currentBusPage*ARRIVALS_PAGE_SIZE,(currentBusPage+1)*ARRIVALS_PAGE_SIZE);
 useEffect(()=>setBusPageIndex(0),[i,route,vivaArrival?.key]);
 const alarmLive=Platform.OS!=='web';
 const sponsorEligible=(tab==='near'&&!arrivalBus&&!busChoices.length&&!selectedRail&&!vivaArrival||
  tab==='saved'&&!openedBus||tab==='roads'||tab==='plan'&&!showPick&&!routeMap)&&!mapRoute&&!mapStop;
 const sponsor=useSponsorPlacement(sponsorEligible);
 if(!data)return <StartupScreen failed={loadError} onRetry={()=>{setLoadError(false);setLoadAttempt(n=>n+1)}}/>;
 return <SafeAreaView style={S.safe} edges={['top','bottom','left','right']}>
 <StatusBar barStyle="dark-content" backgroundColor={paper}/>
 <View style={S.bar}>
  {pageBack&&<Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={()=>back.current()} hitSlop={6} style={S.headerBack}><Text style={S.headerArrow}>{String.fromCharCode(8249)}</Text></Pressable>}
  <Pressable accessibilityRole="button" accessibilityLabel="Toronto Transport home" onPress={goHome} style={S.homeLink}>
   <View style={S.logo}><Text style={S.logotype}>T</Text></View><Text style={S.brand} numberOfLines={1}>Toronto Transport</Text>
  </Pressable>
  <Text style={S.badge}>GTA</Text>
 </View>
 {tab==='plan'&&planner&&!routeMap&&!mapRoute&&(()=>{
  const large=Math.max(265,Math.min(510,screenH*.55));
  const small=Math.max(165,Math.min(295,screenH*.32));

  const destinationPoint=to.point??(to.i!=null?planner.stops[to.i]?.slice(3,5):null);
  const onMapPoint=selectingDestination?selectMapDestination:undefined;
  const nearbyPins=showMapStops&&!chosenTrip?mapBusStops:undefined;
  const searchControls=<>    <Card style={S.mapSearch}>
     <View style={S.mapInputRow}>
      <Text style={[S.mapInputIcon,{color:'#1763db'}]} accessibilityElementsHidden>●</Text>
      <Field label="From" hideLabel placeholder="Start or your location" style={S.mapInput} value={from.name} onFocus={()=>{if(from.i===null&&!from.point)setShowPick('from')}} onChangeText={name=>editPoint('from',name)} onSubmitEditing={()=>submitPlace('from')} returnKeyType="search"/>
      <B label={planLocating?'…':'◎'} a11y="Use my location" onPress={usePlanLocation} disabled={planLocating} style={S.mapIcon}/>
     </View>
     <View style={S.mapRule}/>
     <View style={S.mapInputRow}>
      <Text style={[S.mapInputIcon,{color:'#d4382d'}]} accessibilityElementsHidden>◆</Text>
      <Field label="To" hideLabel placeholder="Street address or stop" style={S.mapInput} value={to.name} onFocus={()=>{if(to.i===null&&!to.point)setShowPick('to')}} onChangeText={name=>editPoint('to',name)} onSubmitEditing={()=>submitPlace('to')} returnKeyType="search"/>
      <B label="⇅" a11y="Swap origin and destination" onPress={swapPoints} style={S.mapIcon} disabled={!from.name&&!to.name}/>
     </View>
     {showPick==='from'&&!!from.name.trim()&&<Options compact rows={planOptions(from)} onPick={r=>pickPoint('from',r)}/>}
     {showPick==='to'&&!!to.name.trim()&&<Options compact rows={planOptions(to)} onPick={r=>pickPoint('to',r)}/>}
     <View style={S.mapPickRow}>
      {selectingDestination?<Text accessibilityLiveRegion="polite" style={S.mapPickHint}>Tap a place on the map</Text>:
       !chosenTrip&&<B label={showMapStops?'Hide stops':'Show stops'} a11y={showMapStops?'Hide nearby stops':'Show nearby stops'}
        onPress={()=>{if(showMapStops)setMapStop(null);setShowMapStops(v=>!v)}} style={S.mapPickButton}/>}
      <B label={selectingDestination?'Cancel':'Pick on map'} a11y={selectingDestination?'Cancel picking a destination':'Pick destination on map'}
       onPress={()=>{Keyboard.dismiss();setMapStop(null);setShowPick(selectingDestination?null:'map-to')}}
       style={S.mapPickButton}/>
     </View>
     {(from.estimate||to.estimate)&&<Text style={S.pinNote}>Address pin is approximate</Text>}
    </Card>
   {planMapFailed&&<View style={{alignSelf:'flex-end',marginTop:6}}>
    <B label="Retry map" onPress={()=>setPlanMapFailed(false)}/>
   </View>}</>;
  return <PlanMapResize large={large} small={small} expanded={sheetExpanded} blocked={!!mapStop} onChange={setSheetExpanded} renderMap={h=><View style={S.mapShell}>{googleBusMapEnabled()&&!planMapFailed?
   <GoogleBusMap height={h} center={anchor.slice(0,2)} gps={devicePoint} paths={planPaths} getStops={nearbyPins} tripStops={planKeyStops}
    onStop={openMapStop} onMapPoint={onMapPoint} destinationPoint={destinationPoint} destinationName={to.name} selectedStop={mapStop} onUnavailable={()=>setPlanMapFailed(true)}>{searchControls}</GoogleBusMap>:
   <TripMap height={h} graph={mapGraph} from={from} to={to} trip={chosenTrip} ridePaths={planPaths} gps={devicePoint} locate={usePlanLocation}
    onStop={openMapStop} onMapPoint={onMapPoint} getStops={nearbyPins} showNearbyStops={!!nearbyPins}>{searchControls}</TripMap>}
  </View>}/>;
 })()}
 <ScrollView ref={scroll} style={S.scroll} contentContainerStyle={S.content} keyboardShouldPersistTaps="handled"
  refreshControl={(tab==='near'||tab==='roads'||tab==='saved'||!!routeMap)&&Platform.OS!=='web'&&RefreshControl?<RefreshControl refreshing={pulling} onRefresh={pullToRefresh} tintColor={ink} colors={[ink]}/>:undefined}>
 {tab!=='near'&&tab!=='plan'&&!openedBus&&<Text accessibilityRole="header" style={S.pageTitle}>{labels[tab]}</Text>}
 {alarm&&<Card style={S.alarm}>
  <View style={S.line}><Text style={[S.strong,{flex:1}]}>Stop reminder {alarmLive?'':'· Preview'}</Text><B label="Cancel" a11y="Cancel reminder" disabled={alarmBusy} onPress={stopAlarm}/></View>
  <H>{alarm.stop[2]}</H><Sub>Est. {liveClock.format(new Date(alarm.expected))} · {alarm.source}</Sub>
  {!alarmLive&&<Sub>Preview only. No phone notification.</Sub>}
  <View style={S.line}><Text style={[S.label,{flex:1}]}>GPS {alarm.gps?'on':'· uses more battery'}</Text><Switch value={alarm.gps} disabled={alarm.gps||alarmBusy} onValueChange={gps} accessibilityLabel="Background GPS reminder"/></View>
 </Card>}
 {!!alarmStatus&&<Sub>{alarmStatus}</Sub>}
 {needsUpdate&&<Sub>Schedule expired. Live arrivals only.</Sub>}
 {tab==='near'&&arrivalMode==='rail'&&!arrivalBus&&!busChoices.length&&<RailScreen data={data} getViva={getViva} nearbyMode={nearbyMode} onModeChange={setNearbyMode}
  coords={nearbyPoint} onLocation={setNearbyPoint} registerRefresh={registerRefresh} onStop={openNearbyStop}
  renderBusSave={row=>saveAtArrival(matchesNearby(row))} renderSurfaceDirectory={renderSurfaceDirectory} selected={selectedRail} select={setSelectedRail}
  onScrollTop={()=>scroll.current?.scrollTo({y:0,animated:false})}/>}
 {tab==='near'&&busChoices.length>0&&<Card>
  <H>{busChoices[0].name} {String(busChoices[0].graph.routes[busChoices[0].leg.r]?.[1]||'').replace(/^\d+\s*/,'')}</H>
  <Sub>Choose a direction</Sub>
  {!!saveError&&<Sub>{saveError}</Sub>}
  {busChoices.map(option=><DirectionChoice key={option.direction+'|'+option.terminal+'|'+option.graph.stops[option.leg.arr]?.[0]} option={option}
   onPress={()=>chooseArrivalBus(option)} action={saveArrival(arrivalRecord(option))}/>)}
  <Text style={S.cap}>Route previews · North up</Text>
 </Card>}
 {tab==='near'&&arrivalBus&&arrivalMap&&<Card>
  <View style={S.line}><View style={{flex:1}}><H>{arrivalBus.name}</H><Sub>To {arrivalMap.terminal}</Sub></View>
   <B label="Back" a11y="Back to route list" onPress={()=>{setArrivalBus(null);toTop()}}/></View>
  {!!saveError&&<Sub>{saveError}</Sub>}{busPage(arrivalBus,arrivalMap)}
 </Card>}
 {tab==='near'&&arrivalMode==='surface'&&!arrivalBus&&!busChoices.length&&<>
  {!!saveError&&<Sub>{saveError}</Sub>}
  <View style={S.line}><View style={{flex:1}}>
    <H>{vivaArrival?.name??st?.[2]??'Bus arrivals'}</H>
    <Sub>Stop #{vivaArrival?.code??st?.[1]??'–'}</Sub>
   </View><B label="Back" a11y="Back to all routes" onPress={leaveSurface}/></View>
  {vivaArrival&&<Card><View style={S.line}><View style={{flex:1}}><H>{vivaArrival.name}</H><Sub>{vivaArrival.localRouteLabels?'YRT':'Viva'} | Stop #{vivaArrival.code}</Sub></View>
   <B label="×" a11y="Close Viva stop" onPress={()=>setVivaArrival(null)} style={S.iconBtn}/></View>{renderViva(vivaArrival)}
  </Card>}
  {st&&!vivaArrival&&<>
   {liveState==='pending'&&<Sub>Updating…</Sub>}
   {liveState==='error'&&<Sub>Live feed unavailable.</Sub>}
   {pageRows.map(([r,list,liveTrips])=>{
    const first=list[0],ids=liveIDs(st),prediction=first.schedule?null:first;
    const dest=prediction?liveTerminal(prediction):null;
    const terminal=first.schedule?first.terminal:(dest?.verified||dest?.planned)?dest.name:null;
    const options=arrivalMatches('TTC',r,ids,prediction,terminal);
    const times=list.slice(0,3).map(a=>({minutes:a.schedule?Math.max(0,Math.ceil(a.t-now)):Math.max(0,Math.ceil((a.at*1000-Date.now())/60000)),live:!a.schedule}));
    return <View key={r}>
     <CompactArrivalRow route={routeLabel(r)} name={data.routes[r]?.[1]||'TTC'} destination={busDestination(first)} stop={st[2]} times={times}
      accessibilityLabel={'Open TTC '+routeLabel(r)+' route and stops'} onPress={options.length?()=>openFromArrival('TTC',r,ids,prediction,terminal):undefined}
      actions={saveAtArrival(options)}/>
     {!!liveTrips.length&&<B label={ride?.r===r?'Hide reminders':'Reminders'} a11y={ride?.r===r?'Hide next stops':'Next stops & reminders'}
      style={S.remindersLink} onPress={()=>setRide(ride?.r===r?null:{r,list:liveTrips})}/>}
     {ride?.r===r&&<View style={S.options}>{ride.list.map((x,n)=><View key={x.trip+'_'+n}><Caption>{x.vehicleLabel?'Vehicle #'+x.vehicleLabel:'Departure '+(n+1)} · {liveClock.format(new Date(x.at*1000))}</Caption>
      {x.next.filter(([,at])=>at*1000>Date.now()).map(([stopId,at],j)=>{const stop=surfaceStop(stopId);return stop&&<Pressable key={stopId+'_'+j} accessibilityRole="button" accessibilityLabel={'Set reminder for '+stop[2]} style={S.option} disabled={alarmBusy} onPress={()=>arm(stop,at*1000,'TTC live estimate')}><Text style={S.strong}>{stop[2]}</Text><Sub>{liveClock.format(new Date(at*1000))} · Set reminder</Sub></Pressable>})}
     </View>)}</View>}
    </View>;
   })}
   {busPageCount>1&&<View style={S.arrivalsPager}>
    <B label="Previous" a11y="Previous bus routes page" disabled={currentBusPage===0} onPress={()=>{setBusPageIndex(currentBusPage-1);setRide(null);toTop()}}/>
    <Sub>Page {currentBusPage+1} of {busPageCount}</Sub>
    <B label="Next" a11y="Next bus routes page" disabled={currentBusPage+1>=busPageCount} onPress={()=>{setBusPageIndex(currentBusPage+1);setRide(null);toTop()}}/>
   </View>}
   <View style={S.stopTools}><View style={{flex:1}}>{!board.length&&liveState!=='pending'&&<Sub>No upcoming departures.</Sub>}</View>
    <FavoriteStar accessibilityLabel={favorites[keyOf(st,'')]?'Remove saved stop':'Save stop'} saved={!!favorites[keyOf(st,'')]} onPress={()=>toggle(st)}/>
    <B label="↻" a11y="Refresh arrivals" onPress={pullToRefresh} style={S.iconBtn}/>
   </View>
  </>}

 </>}
 {tab==='plan'&&mapStop&&!mapRoute&&<MapStopSheet key={mapStop.key} stop={mapStop} data={data}
  onClose={()=>setMapStop(null)} onRoute={openMapRoute} onUse={pinUse} registerRefresh={registerRefresh}
  savedBuses={savedBuses} onSave={changeBus} saveError={saveError}/>}
 {tab==='plan'&&mapRoute&&pinRoute&&<Card>
  <View style={S.line}><View style={{flex:1}}><H>{mapRoute.name}</H><Sub>To {pinRoute.terminal}</Sub></View>
   <B label="Map" a11y="Back to map stop" onPress={()=>{setMapRoute(null);toTop()}}/></View>
  {!!saveError&&<Sub>{saveError}</Sub>}{busPage(mapRoute,pinRoute)}
 </Card>}
 {tab==='plan'&&planner&&!mapStop&&!mapRoute&&<>
  {vivaPin&&<Card style={S.tripSheet}>
   <View style={S.line}><View style={{flex:1}}><H>{vivaPin.name}</H><Sub>Viva · Stop #{vivaPin.code}</Sub></View><B label="×" a11y="Close stop" onPress={()=>setVivaPin(null)} style={S.iconBtn}/></View>
   {renderViva(vivaPin)}
   <View style={S.chipRow}>{['from','to'].map(side=><B key={side} label={side==='from'?'Start here':'End here'}
    onPress={()=>pickPoint(side,{i:null,point:vivaPin.point,name:vivaPin.name,agency:'Viva'})}/>)}</View>
  </Card>}
  <Card style={S.tripSheet}>
   {routeMap&&chosenLeg?<><View style={S.line}>
    <View style={{flex:1}}><H>{rideName(chosenLeg)}</H><Sub>To {routeMap.terminal}</Sub></View>
    <B label="Trips" a11y="Back to trip options" onPress={()=>{setFocusedLeg(null);toTop()}}/>
   </View>
   {!!saveError&&<Text accessibilityLiveRegion="polite" style={S.sub}>{saveError}</Text>}
   <Sub>Your ride: {routeMap.boardName} {'\u2192'} {routeMap.exitName}</Sub>
   <Text style={S.cap}>FULL ROUTE MAP</Text>
   {chosenBus?busPage(chosenBus,routeMap):<Sub>Stops unavailable for this route.</Sub>}
   </>:<>
    <View style={S.line}><View style={{flex:1}}><H>Transit options</H></View>
     {!chosenTrip&&!planStatus&&<Sub>{!from.point&&from.i===null?'Choose a starting point.':'Choose a destination.'}</Sub>}
    </View>
    {!!planStatus&&<Text accessibilityLiveRegion="polite" style={S.sub}>{planStatus}</Text>}
    {chosenTrip&&<>
     <View style={S.chipRow}><B label="Fastest" selected={fast} onPress={()=>{setFast(true);setRouteChoice(null)}}/>
      <B label="Fewest transfers" selected={!fast} onPress={()=>{setFast(false);setRouteChoice(null)}}/></View>
     {sorted.map(x=>{
      const first=x.legs[0],wait=first.dep<planMinute?-1:Math.ceil(first.dep-planMinute),kind=first.live?'estimate':'scheduled';
      const later=x.later?.map(dep=>Math.ceil(dep-planMinute)).filter(min=>min>Math.max(0,wait))??[];
      return <View key={x.id} style={[S.tripOption,x===chosenTrip&&S.tripOptionOn]}>
      <Pressable accessibilityRole="button" accessibilityState={{selected:x===chosenTrip}} onPress={()=>{
       setRouteChoice(x.id);setDetails(false);setFocusedLeg(null)
      }} style={S.line}><Text style={S.tripTime}>{Math.ceil(x.t-x.now)} min</Text>
      <View style={{flex:1}}><Text style={S.strong}>{clock(x.legs[0].dep)} – {clock(x.t)}</Text>
       <Sub>{x.legs.some(l=>l.live)?x.legs.every(l=>l.live)?'Live predictions':'Live + scheduled':'Scheduled'}</Sub></View>
      </Pressable>
      <View style={S.chipRow}>{x.legs.map((l,j)=><View key={j} style={S.ridePair}>
       {rideIsBus(l)?<Pressable accessibilityRole="button" accessibilityLabel={'Show full route for '+rideName(l)} onPress={()=>openRide(x,j)} style={[S.rideChip,{backgroundColor:legColors[j],minHeight:44}]}><Text style={S.rideText}>{rideName(l)}</Text></Pressable>:
        <Text style={[S.pill,{backgroundColor:legColors[j]}]}>{rideName(l)}</Text>}
       {j<x.legs.length-1&&<Text style={S.rideArrowText} accessibilityLabel="Transfer">{'\u203a'}</Text>}
      </View>)}</View>
      <Text style={S.firstBoarding}>{wait<0?'Departure passed':wait===0?'Due now':'In '+wait+' min'}{wait>=0?' ('+kind+') from '+savedStop(mapGraph.stops[first.board.i][2]):''}</Text>
      {wait>=0&&later.length>0&&<Text style={S.rideSummary}>Also in {later.join(' and ')} min</Text>}
      {x===chosenTrip&&<>
       {x.legs.map((l,j)=>rideIsBus(l)&&<Text key={j} style={S.rideSummary} numberOfLines={2}>
        {rideName(l)}: {mapGraph.stops[l.board.i][2]} {'\u2192'} {mapGraph.stops[l.arr][2]}
       </Text>)}
       {planPaths.some(p=>p.walk)&&<Text style={S.rideSummary}>Dashed line: walk</Text>}
       <B label={details?'Hide steps':'Trip steps'} onPress={()=>setDetails(v=>!v)} style={S.secondary}/>
      </>}
     </View>})}
    </>}
   </>}
   {chosenTrip&&details&&!routeMap&&<>
    {!!chosenTrip.firstWalk&&<Sub>Walk to first stop · {chosenTrip.firstWalk} min</Sub>}
    {chosenTrip.legs.map((l,j)=>{const r=mapGraph.routes[l.r];return <View style={S.block} key={j}>
     <View style={S.line}><Pill>{rideName(l)}</Pill><Text style={[S.strong,{flex:1}]} numberOfLines={2}>{l.h?.replace(/^(North|South|East|West) - /,'')||r?.[1]}</Text></View>
     <View style={S.timeline}><Text style={S.clock}>{clock(l.dep)}</Text><Text style={S.timelineLabel}>{mapGraph.stops[l.board.i][2]}</Text></View>
     <View style={S.timeline}><Text style={S.clock}>{clock(l.at)}</Text><Text style={S.timelineLabel}>{mapGraph.stops[l.arr][2]}</Text></View>
     {rideIsBus(l)&&<B label="Show full bus route" onPress={()=>openRide(chosenTrip,j)} style={S.secondary}/>}
     <B label="Set reminder" a11y="Set stop reminder" style={S.secondary} disabled={alarmBusy} onPress={()=>{const [d,t]=timestamp();if(d!==chosenTrip.date)return setPlanStatus('Search again for today.');arm(mapGraph.stops[l.arr],Date.now()+(l.at-t)*60000,(r?.[3]||'TTC')+(l.live?' prediction':' schedule'))}}/>
    </View>})}
    {!!chosenTrip.walk&&<Sub>Final walk · {chosenTrip.walk} min</Sub>}
   </>}
  </Card>
  {!planner.avail.Viva&&!tripGraph?.hasLiveYrt&&<Text accessibilityRole="link" style={S.link} onPress={()=>Linking.openURL('https://www.yrt.ca/schedules-routes-and-services/plan-your-trip/').catch(()=>{})}>Check YRT trips ›</Text>}
  {!planner.avail['GO Bus']&&<Text accessibilityRole="link" style={S.link} onPress={openRegionalMaps}>Open regional directions in Google Maps ↗</Text>}
  <Text accessibilityRole="link" style={S.link} onPress={()=>Linking.openURL('https://www.ontario.ca/page/open-government-licence-ontario').catch(()=>{})}>Contains information licensed under the Open Government Licence – Ontario.</Text>
 </>}
 {tab==='saved'&&<Card>
  {!!saveError&&<Text accessibilityLiveRegion="polite" style={S.sub}>{saveError}</Text>}
  {openedBus&&savedMap?<><View style={S.line}><View style={{flex:1}}><H>{openedBus.name}</H><Sub>To {savedMap.terminal}</Sub></View>
   <B label="Back" a11y="Back to saved buses" onPress={()=>{setOpenedBus(null);toTop()}}/></View>
   {busPage(openedBus,savedMap)}
  </>:<>
   <H>Buses</H>
   {savedBuses?.length===0&&<Sub>Tap the star on a bus route to save its stop.</Sub>}
   {savedBuses?.map((bus,i)=>{
    const label=savedLabels[i],stop=savedStop(stopOf(bus)[2]);
    const direction=label.directionName?', '+label.directionName:'';
    return <View key={bus.key} style={S.savedRow}>
     <Pressable accessibilityRole="button" accessibilityLabel={'Open saved bus '+bus.name+direction+', to '+bus.terminal+', at '+stop}
      style={S.savedInfo} onPress={()=>{setOpenedBus(bus);toTop()}}>
      <View style={S.savedRouteHeader}>
       <Text style={S.savedRoute} numberOfLines={1}>{bus.name}</Text>
       {!!label.direction&&<Text style={S.savedDirection}>{label.direction}</Text>}
      </View>
      <Text style={S.savedDestination} numberOfLines={1}>{label.destination}</Text>
      {label.showVia&&<Text style={S.savedStop} numberOfLines={1}>via {label.via}</Text>}
      <Text style={S.savedStop} numberOfLines={1}>{stop}</Text>
     </Pressable>{favoriteTimes(bus)}<FavoriteStar saved accessibilityLabel={'Remove '+bus.name+' to '+bus.terminal+' at '+stopOf(bus)[2]} onPress={()=>changeBus(bus,true)}/>
    </View>;
   })}
   <H>Stops</H>
   {!Object.keys(favorites).length&&<Sub>No saved stops.</Sub>}
   {Object.entries(favorites).map(([k,f])=>{const n=matched(f.stop);return <View key={k} style={S.option}><View style={S.line}>
   <Pressable accessibilityRole="button" disabled={n<0} onPress={()=>select(n,f.route)} style={{flex:1,paddingVertical:8}}><Text style={S.strong}>{f.route?routeLabel(f.route)+' · ':''}{f.stop[2]}</Text>{n<0&&<Sub>Stop unavailable</Sub>}</Pressable><FavoriteStar saved accessibilityLabel={'Remove saved stop '+f.stop[2]} onPress={()=>toggle(f.stop,f.route)}/>
   </View></View>})}
  </>}
 </Card>}
 {tab==='roads'&&<Card>
  <View style={S.line}><View style={{flex:1}}><H>{anchor[2]}</H><Sub>Within 2.5 km</Sub></View><B label="↻" a11y="Refresh road restrictions" onPress={pullToRefresh} style={S.iconBtn}/></View>
  <Sub>City-reported impact, not traffic speed.</Sub>
  {roadState==='pending'&&<ActivityIndicator color={ink}/>}
  {roadState==='error'&&<Sub>Road restrictions unavailable.</Sub>}
  {roadState==='ok'&&!roads.length&&<Sub>No restrictions reported nearby.</Sub>}
  {roads.map(([d,[lat,lon,road,name,impact]],j)=>{const c=colors[impact==='Low'?'low':['Medium','Moderate'].includes(impact)?'medium':'high'];return <View style={S.option} key={name+j}><View style={S.line}><Text style={[S.strong,{flex:1}]}>{road}</Text><Text style={[S.impact,{color:c[1],backgroundColor:c[0]}]}>{c[2]}</Text></View><Sub>{(d/1000).toFixed(1)} km · {name}</Sub></View>})}
 </Card>}
 <Text accessibilityRole="link" style={S.link} onPress={()=>Linking.openURL('https://open.toronto.ca/open-data-license/').catch(()=>{})}>TTC & City of Toronto data · Toronto Open Government Licence</Text>
 {(tab==='plan'||arrivalMode==='surface'&&tab==='near')&&(planner?.avail.Viva||tripGraph?.hasLiveYrt||vivaPin||vivaArrival||arrivalBus?.meta[3]==='Viva'||mapStop&&mapStop.agency!=='TTC')&&<Text accessibilityRole="link" style={S.link} onPress={()=>Linking.openURL('https://www.yrt.ca/about-yrt/open-data/').catch(()=>{})}>Contains public transit Information made available under YRT's Open Data Licence.</Text>}
 {tab==='plan'&&planner?.avail['GO Bus']&&<Text accessibilityRole="link" style={S.link} onPress={()=>Linking.openURL('https://www.gotransit.com/en/partner-with-us/software-developers').catch(()=>{})}>Data used in this product or service is provided with the permission of Metrolinx. Metrolinx makes no representations or warranties of any kind, express or implied, with respect to the Data and assumes no responsibility for the accuracy or currency of the data used in this product or service.</Text>}

 {sponsor.placement==='footer'&&<SponsorBanner/>}
 </ScrollView>
 {sponsor.placement==='pinned'&&<SponsorBanner onDismiss={sponsor.dismiss}/>}
 <View style={S.tabs}>{tabs.map(([id,icon,label])=><Pressable key={id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:tab===id}} style={[S.nav,tab===id&&S.navOn]} onPress={()=>go(id)}><Text style={S.navIcon}>{icon}</Text><Text style={[S.navLabel,tab===id&&S.navLabelOn]}>{label}</Text></Pressable>)}</View>
 </SafeAreaView>
}
export default function App(){return <SafeAreaProvider><Main/></SafeAreaProvider>}
const S=StyleSheet.create({
 directory:{gap:4,marginTop:5},
 arrivalsPager:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},remindersLink:{alignSelf:'flex-end',paddingVertical:3},

 tripOption:{gap:8,paddingVertical:11,paddingHorizontal:8,borderBottomWidth:1,borderColor:border,borderRadius:9},
 ridePair:{flexDirection:'row',alignItems:'center'},rideArrow:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},rideArrowText:{fontSize:25,fontWeight:'800',color:'#174e9e'},rideSummary:{fontSize:12,color:muted},firstBoarding:{fontSize:14,color:ink,fontWeight:'600'},
 tripOptionOn:{backgroundColor:'#eff6ff'},rideChip:{minHeight:34,justifyContent:'center',borderRadius:7,paddingHorizontal:8,paddingVertical:4},
 rideText:{color:white,fontWeight:'800',fontSize:14},routeLegend:{flexDirection:'row',flexWrap:'wrap',gap:12},
 homeLink:{flexDirection:"row",alignItems:"center",gap:8,flex:1,minWidth:0},headerBack:{width:32,minHeight:42,justifyContent:"center",alignItems:"center"},headerArrow:{fontSize:30,fontWeight:"800",color:ink},
 arrivalColumns:{flexDirection:'row',gap:8,borderTopWidth:1,borderColor:border,paddingTop:8},
 firstArrival:{flex:1,minWidth:0,padding:3,gap:3,justifyContent:'center'},
 laterArrivals:{flexBasis:90,flexShrink:0,justifyContent:'center',minWidth:0,paddingHorizontal:3},
 laterArrival:{minHeight:38,paddingVertical:3,alignItems:'flex-end',justifyContent:'center'},laterDivider:{},
 laterEta:{fontSize:21,fontWeight:'900',color:ink},laterUnit:{fontSize:12,fontWeight:'700',color:muted},
 laterTerminal:{fontSize:12,lineHeight:15,fontWeight:'700',color:ink},noEta:{fontSize:20,color:muted},

 routeCard:{gap:8},routeNo:{minWidth:49,backgroundColor:'#174e9e',color:white,borderRadius:9,overflow:'hidden',paddingHorizontal:10,paddingVertical:4,fontSize:24,fontWeight:'900',textAlign:'center'},
 departure:{flexDirection:'row',alignItems:'center',gap:12,borderTopWidth:1,borderColor:border,paddingVertical:7},
 departureBody:{flex:1,flexShrink:1,gap:1},destinationLabel:{fontSize:11,fontWeight:'850',letterSpacing:.7,color:muted},
 terminal:{fontSize:17,fontWeight:'800',color:ink,flexShrink:1},
 routeFooter:{borderTopWidth:1,borderColor:border,paddingTop:8,flexDirection:'row',alignItems:'baseline',gap:7},
 fromLabel:{fontSize:11,fontWeight:'850',letterSpacing:.65,color:muted},stationName:{flex:1,fontSize:14,color:ink,fontWeight:'700'},
 stopTools:{flexDirection:'row',alignItems:'center',paddingHorizontal:3,gap:6},

 savedRow:{minHeight:66,paddingVertical:7,flexDirection:'row',alignItems:'center',gap:8,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:border},
 savedInfo:{flex:1,minWidth:0,gap:2},savedRoute:{flexShrink:1,color:ink,fontSize:17,fontWeight:'900'},
 savedRouteHeader:{flexDirection:'row',alignItems:'center',gap:6},savedDirection:{color:'#154c90',backgroundColor:'#e5effd',borderRadius:5,paddingHorizontal:5,paddingVertical:1,fontSize:11,fontWeight:'800'},
 savedDestination:{color:ink,fontSize:13,fontWeight:'700'},savedStop:{color:muted,fontSize:12},
 pageTitle:{fontSize:32,fontWeight:'900',letterSpacing:-.8,color:ink,marginBottom:1},
 logotype:{fontSize:20,fontWeight:'900',color:sky},
 nav:{flex:1,minHeight:52,borderRadius:12,justifyContent:'center',alignItems:'center',gap:1},
 navOn:{backgroundColor:'#dcecff'},navIcon:{fontSize:20,color:'#174e9e',lineHeight:22,fontWeight:'800'},
 navLabel:{fontSize:12,fontWeight:'700',color:muted},navLabelOn:{color:'#123c7a',fontWeight:'900'},
 locate:{minWidth:48,height:46,backgroundColor:'#e5f0ff'},iconBtn:{minWidth:40,minHeight:40,paddingHorizontal:7},
 chip:{minHeight:37,backgroundColor:'#e8f1fc'},
 etaRow:{flexDirection:'row',gap:6},timeLine:{flexDirection:'row',alignItems:'baseline',gap:4},
 unit:{fontWeight:'750',color:ink,fontSize:14},liveMeta:{color:'#17603a',fontWeight:'750'},destination:{fontSize:12,color:muted,maxWidth:'100%'},
 mapShell:{width:'100%',maxWidth:680,alignSelf:'center'},
 mapSearch:{borderRadius:19,gap:1,paddingVertical:4,paddingHorizontal:9,elevation:3,shadowColor:'#13283a',shadowOpacity:.18,shadowRadius:7,shadowOffset:{width:0,height:2}},
 mapInputRow:{flexDirection:'row',alignItems:'center',gap:7,minHeight:43},
 mapInputIcon:{width:21,fontSize:17,textAlign:'center'},
 mapInput:{flex:1,borderWidth:0,minHeight:44,paddingHorizontal:1,color:'#182d3b'},
 mapRule:{marginLeft:28,marginRight:44,height:1,backgroundColor:'#e6ecee'},
 mapIcon:{minWidth:41,minHeight:42,backgroundColor:'#f0f5fe',borderColor:'#ecf0f5',paddingHorizontal:6},
 mapPickRow:{flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:6},mapPickHint:{flex:1,color:muted,fontSize:12},mapPickButton:{paddingHorizontal:8},
 pinNote:{fontSize:11,color:'#526171',paddingLeft:30,paddingBottom:3},
 mapOption:{paddingVertical:4,minHeight:42},
 tripSheet:{marginHorizontal:1,borderRadius:20,elevation:3,shadowColor:'#13283a',shadowOpacity:.14,shadowRadius:8,shadowOffset:{width:0,height:1}},
 swap:{alignSelf:'flex-end',minWidth:46},secondary:{alignSelf:'flex-start',backgroundColor:'#fff',minHeight:39},
 tripTime:{fontSize:30,fontWeight:'900',color:ink},timeline:{flexDirection:'row',alignItems:'center',gap:9},clock:{fontSize:14,color:ink,fontWeight:'800',width:46},timelineLabel:{fontSize:14,color:muted,flex:1},
 activeRow:{backgroundColor:'#edf5ff'},

 safe:{flex:1,backgroundColor:white},scroll:{backgroundColor:paper},content:{padding:13,paddingBottom:14,gap:10,width:'100%',maxWidth:680,alignSelf:'center'},
 bar:{paddingHorizontal:15,paddingVertical:9,flexDirection:'row',gap:8,alignItems:'center',backgroundColor:white,borderBottomWidth:1,borderColor:border},logo:{width:34,height:34,borderRadius:11,backgroundColor:'#174e9e',alignItems:'center',justifyContent:'center'},brand:{color:ink,fontWeight:'850',fontSize:17},brandSmall:{color:'#bedaff',fontWeight:'750',fontSize:10,letterSpacing:1.4},badge:{marginLeft:'auto',color:'#17447f',backgroundColor:'#e5f0ff',paddingHorizontal:9,paddingVertical:3,borderRadius:7,fontSize:12,fontWeight:'800'},
 tabs:{paddingHorizontal:10,paddingVertical:5,flexDirection:'row',gap:4,backgroundColor:white,borderTopWidth:1,borderColor:border},btn:{minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:11,paddingVertical:6,borderRadius:10,borderWidth:1,borderColor:border,backgroundColor:'#eef5ff'},btnOn:{borderColor:'#1453a1',backgroundColor:'#174e9e'},pressed:{opacity:.7},btnText:{color:ink,fontWeight:'750',fontSize:14,textAlign:'center'},
 hero:{backgroundColor:'#174e9e',borderRadius:17,padding:19},heroCap:{fontWeight:'800',color:sky,fontSize:12,letterSpacing:1.1},heroTitle:{fontSize:32,fontWeight:'900',color:white},heroBody:{color:'#dcecff',fontSize:16,marginTop:4},card:{backgroundColor:white,borderRadius:15,borderColor:border,borderWidth:1,padding:12,gap:7},alarm:{backgroundColor:'#e8fae5',borderColor:'#84b889'},line:{flexDirection:'row',alignItems:'center',gap:6},cap:{fontSize:12,fontWeight:'800',letterSpacing:1,color:'#285687'},h:{fontSize:19,color:ink,fontWeight:'800'},strong:{fontSize:16,color:ink,fontWeight:'750'},sub:{fontSize:14,color:muted,lineHeight:20},label:{fontSize:15,fontWeight:'700',color:ink},input:{borderRadius:9,borderWidth:1,borderColor:'#9cb4d0',minHeight:46,paddingHorizontal:10,paddingVertical:8,color:ink,fontSize:16},options:{borderWidth:1,borderColor:border,borderRadius:9,padding:7},option:{paddingVertical:9,paddingHorizontal:5,minHeight:44,borderBottomWidth:1,borderColor:'#e6eef8'},chipRow:{flexDirection:'row',flexWrap:'wrap',gap:6},block:{borderTopWidth:1,borderColor:border,paddingTop:10,marginTop:3,gap:8},pill:{minWidth:37,overflow:'hidden',borderRadius:8,backgroundColor:'#174e9e',color:white,fontWeight:'900',paddingVertical:4,paddingHorizontal:7,textAlign:'center'},tile:{flex:1,minWidth:0,paddingVertical:6,paddingHorizontal:5,backgroundColor:'#f3f7fd',borderWidth:1,borderColor:border,borderRadius:9,alignItems:'center'},tileLive:{backgroundColor:'#e8f9e4'},eta:{fontSize:29,fontWeight:'850',color:ink},meta:{fontSize:12,textAlign:'center',color:muted},impact:{paddingVertical:3,paddingHorizontal:7,overflow:'hidden',borderRadius:7,fontSize:13,fontWeight:'800'},footer:{fontSize:12,color:muted},link:{fontSize:13,color:'#1754ad',textDecorationLine:'underline'}
});
