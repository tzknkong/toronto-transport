
import React,{memo,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import MapView,{Marker,Polyline,PROVIDER_GOOGLE} from 'react-native-maps';
import {busPointer} from './busPointer';
export {googleTrainMapEnabled as googleBusMapEnabled} from './GoogleTrainMap';
const coord=p=>({latitude:p[0],longitude:p[1]});
const quietBusLabels=[{featureType:'transit.station.bus',elementType:'labels',stylers:[{visibility:'off'}]}];
const START=[43.78,-79.416];
const dot=require('./map-icons/stop.png'), selectedDot=require('./map-icons/stop-active.png');
const Dot=memo(function Dot({id,point,onPress,active}){
 return <Marker identifier={id} coordinate={point} anchor={{x:.5,y:.5}} image={active?selectedDot:dot} zIndex={active?3:1}
  onPress={onPress} tracksViewChanges={false}/>;
});
// Stable row objects and callbacks let unaffected markers skip React updates.
const RouteDot=memo(function RouteDot({id,stop,active,pick}){
 const point=useMemo(()=>coord(stop.slice(3,5)),[stop]);
 const onPress=useCallback(()=>pick(stop),[pick,stop]);
 return <Dot id={id} point={point} active={active} onPress={onPress}/>;
});
export default function GoogleBusMap({focus,height,onUnavailable,center=START,gps,getStops,onStop,selectedStop,paths,tripStops,onMapPoint,destinationPoint,destinationName,children}){
 const map=useRef(null),cb=useRef(onUnavailable);
 cb.current=onUnavailable;
 const first=useRef({...coord(focus?.selected?.[0]??center),latitudeDelta:.09,longitudeDelta:.09});
 const [region,setRegion]=useState(first.current);
 const latestRegion=useRef(first.current);
 const regionChanged=useCallback(next=>{latestRegion.current=next;if(getStops)setRegion(next)},[getStops]);
 useEffect(()=>{if(getStops)setRegion(latestRegion.current)},[getStops]);
 const pin=useMemo(()=>destinationPoint?coord(destinationPoint):null,[destinationPoint?.[0],destinationPoint?.[1]]);
 const pick=(e,name)=>{const c=e.nativeEvent.coordinate;if(c&&e.nativeEvent.action!=='marker-press')onMapPoint?.([c.latitude,c.longitude],name)};
 const gpsPoint=useMemo(()=>gps?coord(gps):null,[gps]);
 const located=useRef(null);
 const [ready,setReady]=useState(false),[loaded,setLoaded]=useState(false),[layout,setLayout]=useState(false);
 const path=useMemo(()=>focus?.selected?.map(coord)??paths?.flatMap(p=>p.points.map(coord))??[],[focus?.selected,paths]);
 const busMarkers=useMemo(()=>focus?.vehicles.map(v=>({...v,coordinate:coord(v.point),pointer:busPointer(v.point,focus.selected)}))??[],[focus?.vehicles,focus?.selected]);
 const lastListCamera=useRef(null);
 const alternatePaths=useMemo(()=>focus?.other?.map(x=>x.map(coord))??[],[focus?.other]);
 const fit=useCallback(()=>map.current?.fitToCoordinates(path,{edgePadding:{top:children?110:28,bottom:47,left:32,right:34},animated:false}),[path,!!children]);
 useEffect(()=>{if(ready&&layout&&path.length>1)fit()},[ready,layout,path,fit]);
 useEffect(()=>{
  const selection=focus?.listCamera;
  if(!ready||!layout||!selection||lastListCamera.current===selection)return;
  lastListCamera.current=selection;
  map.current?.animateToRegion({...coord(selection.point),latitudeDelta:.009,longitudeDelta:.009},300);
 },[ready,layout,focus?.listCamera]);
 useEffect(()=>{
  if(!ready||!layout||!gpsPoint||located.current===gpsPoint)return;
  located.current=gpsPoint;
  map.current?.animateToRegion({...gpsPoint,latitudeDelta:.018,longitudeDelta:.018},250);
 },[ready,layout,gpsPoint]);
 useEffect(()=>{
  if(loaded)return;
  const timer=setTimeout(()=>cb.current?.(),9500);
  return ()=>clearTimeout(timer);
 },[loaded]);
 const marks=useMemo(()=>{
  if(!getStops||region.latitudeDelta>.046)return [];
  const found=getStops([region.latitude,region.longitude],Math.min(3900,region.latitudeDelta*83000),90),out=[];
  const scale=region.latitudeDelta/27;
  for(const s of found){
   if(Math.abs(s.point[0]-region.latitude)>region.latitudeDelta*.52||Math.abs(s.point[1]-region.longitude)>region.longitudeDelta*.52)continue;
   if(s.key!==selectedStop?.key&&out.some(p=>Math.hypot(p.point[0]-s.point[0],(p.point[1]-s.point[1])*.73)<scale))continue;
   out.push(s);if(out.length===38)break;
  }
  if(selectedStop&&!out.some(s=>s.key===selectedStop.key))out.push(selectedStop);
  return out;
 },[getStops,region,selectedStop]);
 return <View style={[S.frame,{height}]} onLayout={()=>setLayout(true)}>
  <MapView ref={map} provider={PROVIDER_GOOGLE} style={S.mapSurface} moveOnMarkerPress={false}
   onPress={onMapPoint?e=>pick(e):undefined} onPoiClick={onMapPoint?e=>pick(e,e.nativeEvent.name):undefined}
   initialRegion={first.current} onRegionChangeComplete={regionChanged} onMapReady={()=>setReady(true)} onMapLoaded={()=>setLoaded(true)}
   showsUserLocation={false} showsMyLocationButton={false} showsTraffic={false} toolbarEnabled={false} pitchEnabled={false}
   customMapStyle={focus?undefined:quietBusLabels}
   accessibilityLabel={focus?'Google Maps with bus route and stop markers':getStops?'Google Maps with nearby transit stops':'Trip planning map'}>
   {alternatePaths.map((x,i)=><Polyline key={i} coordinates={x} strokeColor={focus.color+'77'} strokeWidth={3} lineDashPattern={[9,10]}/>)}
   {focus?<Polyline coordinates={path} strokeColor={focus.color} strokeWidth={6} lineCap="round"/>:
    paths?.map((p,i)=><React.Fragment key={i}>
     <Polyline coordinates={p.points.map(coord)} strokeColor="#fff" strokeWidth={p.walk?5:10} zIndex={p.walk?0:1} lineCap="round"/>
     <Polyline coordinates={p.points.map(coord)} strokeColor={p.color} strokeWidth={p.walk?3:6}
      lineDashPattern={p.walk?[7,6]:undefined} zIndex={p.walk?1:2} lineCap="round"/>
    </React.Fragment>)}
   {focus?.stopRows.map((s,i)=><RouteDot key={s[0]+':'+i} id={s[0]+':'+i} stop={s}
    active={s===focus.selectedStop} pick={focus.onPickStop}/>)}
   {tripStops?.map(s=><Marker key={s.id} identifier={'trip-stop:'+s.id} coordinate={coord(s.point)} title={s.name}
    image={dot} anchor={{x:.5,y:.5}} tracksViewChanges={false} zIndex={2}/>)}
   {pin&&<Marker identifier="plan-destination" coordinate={pin} pinColor="#cf3737" title={destinationName||'Destination'} zIndex={5}/>}
   {gpsPoint&&<Marker identifier="plan-origin-gps" coordinate={gpsPoint} pinColor="#1763db" title="Your location" tracksViewChanges={false}/>}
   {marks.map(s=><Dot key={s.key} id={s.key} point={coord(s.point)} active={s.key===selectedStop?.key} onPress={()=>onStop?.(s)}/>)}
   {busMarkers.map(v=><Marker key={v.id} title="Live vehicle" anchor={v.pointer.anchor} coordinate={v.coordinate} image={v.pointer.image} flat tracksViewChanges={false} zIndex={4}/>)}
  </MapView>
  {children!=null&&<View pointerEvents="box-none" style={S.search}>{children}</View>}
  {path.length>1&&<Pressable accessibilityRole="button" accessibilityLabel="Fit route" style={S.fit} disabled={!ready} onPress={fit}><Text>Fit route</Text></Pressable>}
  {!focus&&getStops&&region.latitudeDelta>.046&&<Text pointerEvents="none" style={S.hint}>Zoom in to see bus stops</Text>}
 </View>;
}
const S=StyleSheet.create({mapSurface:{position:"absolute",top:0,right:0,bottom:0,left:0},frame:{width:'100%',borderRadius:10,overflow:'hidden',backgroundColor:'#edf2f4'},
 search:{position:'absolute',top:10,left:12,right:12},fit:{position:'absolute',right:8,bottom:22,backgroundColor:'#fff',padding:10,borderRadius:8},
 hint:{position:'absolute',left:12,bottom:26,color:'#283143',backgroundColor:'#fff',padding:6,borderRadius:6}});

