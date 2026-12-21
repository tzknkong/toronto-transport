import React,{memo,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import Constants from 'expo-constants';
import MapView,{Marker,Polyline,PROVIDER_GOOGLE} from 'react-native-maps';
import {railPoint,stationTitle} from './rail';
import {mapCoordinate,routeGeometry} from './googleRailGeometry.mjs';

export function googleTrainMapEnabled(){
 const opt=Constants.expoConfig?.extra?.googleTrainMap;
 if(Constants.executionEnvironment==='storeClient')return Platform.OS==='android'&&opt?.expoGoAndroid===true;
 return opt?.[Platform.OS]===true;
}
const dot=require('./map-icons/stop.png'), activeDot=require('./map-icons/stop-active.png');
const trainIcon=require('./map-icons/train-estimate.png');
const padding={top:27,right:28,bottom:33,left:28};
const StopMarker=memo(function StopMarker({id,coordinate,index,selected,pick}){
 const press=useCallback(()=>pick(index),[pick,index]);
 return <Marker identifier={id} coordinate={coordinate} image={selected?activeDot:dot}
  anchor={{x:.5,y:.5}} tracksViewChanges={false} zIndex={selected?2:1} onPress={press}/>;
});
export default function GoogleTrainMap({line,dir,index,marker,onPick,height=310,onUnavailable}){
 const ref=useRef(null),fallback=useRef(onUnavailable);fallback.current=onUnavailable;
 const [loaded,setLoaded]=useState(false);
 useEffect(()=>{if(loaded)return;const timer=setTimeout(()=>fallback.current?.(),9500);return ()=>clearTimeout(timer)},[loaded]);
 const [ready,setReady]=useState(false),[laidOut,setLaidOut]=useState(false);
 const {stations,initialRegion}=useMemo(()=>routeGeometry(line,dir),[line,dir]);
 const path=useMemo(()=>line.shape.map(mapCoordinate).filter(Boolean),[line]);
 const latestPick=useRef(onPick);latestPick.current=onPick;
 const pick=useCallback(i=>latestPick.current(i),[]);
 const fit=useCallback((animated=false)=>{
  if(path.length>1)ref.current?.fitToCoordinates(path,{edgePadding:padding,animated});
 },[path]);
 useEffect(()=>{if(ready&&laidOut)fit()},[ready,laidOut,fit]);
 const train=marker&&mapCoordinate(railPoint(line.shape,marker));
 if(!initialRegion)return null;
 return <View style={[styles.container,{height}]} onLayout={({nativeEvent:{layout}})=>{if(layout.width>0&&layout.height>0)setLaidOut(true)}}>
  <MapView ref={ref} provider={PROVIDER_GOOGLE} style={styles.mapSurface}
   initialRegion={initialRegion} moveOnMarkerPress={false} onMapLoaded={()=>setLoaded(true)} onMapReady={()=>setReady(true)}
   showsUserLocation={false} showsMyLocationButton={false} showsTraffic={false}
   showsIndoors={false} pitchEnabled={false} toolbarEnabled={false}
   accessibilityLabel={'Google street map for TTC Line '+line.id}>
   <Polyline coordinates={path} strokeWidth={8} strokeColor="#ffffff"/>
   <Polyline coordinates={path} strokeWidth={5} strokeColor={line.color}/>
   {stations.map(({key,coordinate,index:i})=><StopMarker key={key} id={key} coordinate={coordinate}
    index={i} selected={i===index} pick={pick}/>)}
   {train&&<Marker coordinate={train} identifier="next-train" image={trainIcon} anchor={{x:.5,y:.5}} tracksViewChanges={false} zIndex={3}
    title={marker.kind==='estimate'?'Estimated train':'Next reported stop'}
    description={marker.kind==='estimate'?stationTitle(marker.prev)+' → '+stationTitle(marker.next):stationTitle(marker.next)}/>}
  </MapView>
  <Pressable accessibilityRole="button" accessibilityLabel="Fit train route" disabled={!ready}
   onPress={()=>fit(true)} style={styles.fit}><Text style={styles.fitText}>⛶</Text></Pressable>
 </View>;
}
const styles=StyleSheet.create({mapSurface:{position:"absolute",top:0,right:0,bottom:0,left:0},
 container:{height:310,position:'relative',overflow:'hidden',borderRadius:14,backgroundColor:'#edf4fc'},
 fit:{position:'absolute',right:9,top:9,width:42,height:42,alignItems:'center',justifyContent:'center',
  backgroundColor:'#fff',borderRadius:9,borderColor:'#d6e3f0',borderWidth:1},
 fitText:{fontSize:22,fontWeight:'800',color:'#102844'}
});
