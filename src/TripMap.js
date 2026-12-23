import React,{useMemo,useRef,useState,useEffect} from 'react';
import {PanResponder,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,Image as SvgImage,Path,Polyline,Rect,Text as DrawText} from 'react-native-svg';
import {streetGesture,touchSample} from './mapCamera';
import {busPointer} from './busPointer';
import {busRouteLayers} from './busRoutes';
import {vivaStops} from './router';
import {cameraFit,mapZoom,project,streetGeometry,unproject,viewWorld} from './streetMap';
export const routeColor=(s)=>s?.[3]==='Viva'?(s[0].toLowerCase().includes('purple')?'#8056a3':s[0].toLowerCase().includes('orange')?'#b15426':s[0].toLowerCase().includes('yellow')?'#a87812':'#087cbc'):s?.[3]==='GO Bus'?'#26834b':'#283cca';
const streetColors=['#d4dce2','#c7d2da','#bbcbd5','#efcf9d'];
const streetWidths=[1.05,1.65,2.55,3.7];
const locatePoint=(row,graph)=>row?.point??graph?.stops[row?.i]?.slice(3,5);
function pathPoints(coords,screen){
 return coords.map(p=>screen(project(p)).map(x=>x.toFixed(1)).join(',')).join(' ');
}
function dashedPoints(coords,screen){
 const p=coords.map(c=>screen(project(c)));
 return p.map(([x,y],i)=>{
  const a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
  return [x-6*dy/len,y+6*dx/len].map(v=>v.toFixed(1)).join(',');
 }).join(' ');
}
function readable(s){
 const title=x=>x.charAt(0).toUpperCase()+x.slice(1).toLowerCase();
 if(!s)return '';
 return (s===s.toUpperCase()?s.split(/\s+/).map(title).join(' '):s).replace(/\bStreet\b/g,'St').replace(/\bAvenue\b/g,'Ave').replace(/\bRoad\b/g,'Rd');
}
function overlayName(s,k){
 const n=readable(s).replace(/ (?:platform|at bus bay) .*/i,'');
 return n.length>k?n.substring(0,k-1)+'…':n;
}
export default function TripMap({height,from,to,trip,ridePaths,graph,gps,locate,onStop,onMapPoint,getViva=vivaStops,getStops,showNearbyStops=true,focus,children}){
 const [width,setWidth]=useState(360);
 const start=locatePoint(from,graph),end=locatePoint(to,graph);
 const fitKey=[...(start||[]),';',...(end||[]),';',trip?.legs.map(l=>l.r+':'+l.board.i+':'+l.arr).join('/')||'',focus?.key??''].join(',');
 const layers=useMemo(()=>trip?.legs.map((l,j)=>({
  color:ridePaths?.find(p=>p.leg===j)?.color??routeColor(graph.routes[l.r]),label:[graph.routes[l.r]?.[3]||'TTC',graph.routes[l.r]?.[0]||l.r].join(' '),
  points:ridePaths?.find(p=>p.leg===j)?.points??busRouteLayers(graph,l)?.ridden??(l.via||[l.board.i,l.arr]).map(i=>graph.stops[i].slice(3,5)),
  first:graph.stops[l.board.i][2],last:graph.stops[l.arr][2]
 }))||[],[trip,graph,ridePaths]);
 const pathCoords=layers.flatMap(l=>l.points);
 const fitted=useMemo(()=>cameraFit((focus?[...focus.selected,...focus.other.flat()]:[start,end,...pathCoords]).filter(Boolean),width,height),[fitKey,width,height]);
 const [camera,setCamera]=useState(fitted),cam=useRef(fitted),gesture=useRef(null),lastTap=useRef(null);
 const frame=useRef(null),surface=useRef(null),viewport=useRef({width,height});
 viewport.current={width,height};
 const hit=useRef(()=>false);
 const commit=(c,immediate=false)=>{
  cam.current=c;
  if(immediate){
   if(frame.current!==null)cancelAnimationFrame(frame.current);
   frame.current=null;setCamera(c);
  }else if(frame.current===null)frame.current=requestAnimationFrame(()=>{frame.current=null;setCamera(cam.current)});
 };
 useEffect(()=>{commit(fitted,true)},[fitted]);
 const lastListCamera=useRef(null);
 useEffect(()=>{
  const selection=focus?.listCamera;
  if(!selection||selection===lastListCamera.current)return;
  lastListCamera.current=selection;
  const [x,y]=project(selection.point);commit({x,y,mpp:2.4},true);
 },[focus?.listCamera]);
 useEffect(()=>()=>{if(frame.current!==null)cancelAnimationFrame(frame.current)},[]);
 useEffect(()=>{
  if(Platform.OS!=='web')return;
  const el=surface.current;
  const wheel=e=>{
   e.preventDefault();
   const r=el.getBoundingClientRect(),p={x:e.clientX-r.left,y:e.clientY-r.top,span:100};
   commit(streetGesture(cam.current,p,{...p,span:100*Math.exp(-Math.max(-120,Math.min(120,e.deltaY))*.005)},width,height));
  };
  el?.addEventListener?.('wheel',wheel,{passive:false});
  return ()=>el?.removeEventListener?.('wheel',wheel);
 },[width,height]);
 const panner=useMemo(()=>{
  const read=(e,g)=>touchSample(e.nativeEvent.touches)??{x:g.moveX||e.nativeEvent.pageX,y:g.moveY||e.nativeEvent.pageY,span:0,count:1};
  const local=(p,o)=>({...p,x:p.x-o.x,y:p.y-o.y});
  return PanResponder.create({
   onStartShouldSetPanResponder:()=>true,
   onPanResponderGrant:(e,g)=>{
    const {locationX,locationY,pageX,pageY}=e.nativeEvent,p=read(e,g);
    if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
    const offset={x:(Number.isFinite(pageX)?pageX:p.x)-(locationX??0),y:(Number.isFinite(pageY)?pageY:p.y)-(locationY??0)};
    const start=local(p,offset);
    gesture.current={offset,start,camera:cam.current,moved:false};
   },
   onPanResponderMove:(e,g)=>{
    const a=gesture.current,p=read(e,g);
    if(!a||!Number.isFinite(p?.x)||!Number.isFinite(p?.y))return;
    const s=local(p,a.offset);
    if(s.count!==a.start.count){
     gesture.current={...a,start:s,camera:cam.current,moved:true};return;
    }
    if(!a.moved&&Math.hypot(s.x-a.start.x,s.y-a.start.y)<4&&s.count===1)return;
    a.moved=true;
    const {width:w,height:h}=viewport.current;
    commit(streetGesture(a.camera,a.start,s,w,h));
   },
   onPanResponderRelease:()=>{
    const a=gesture.current;gesture.current=null;
    if(!a||a.moved||a.start.count!==1){lastTap.current=null;return}
    const s=a.start, now=Date.now();
    if(hit.current(s.x,s.y)){lastTap.current=null;return}
    const last=lastTap.current;
    if(last&&now-last.now<330&&Math.hypot(last.x-s.x,last.y-s.y)<28){
     const {width:w,height:h}=viewport.current;
     commit(streetGesture(cam.current,{...s,span:1},{...s,span:1.8},w,h));lastTap.current=null;
    }else lastTap.current={x:s.x,y:s.y,now};
   },
   onPanResponderTerminationRequest:()=>false,
   onPanResponderTerminate:()=>{gesture.current=null;lastTap.current=null}
  });
 },[]);
 const bounds=viewWorld(camera,width,height);
 const {paths,labels,screen}=useMemo(()=>streetGeometry(bounds,camera.mpp),[camera,width,height]);
 const pc=coords=>screen(project(coords));
 const marks=useMemo(()=>{
  if(focus||!showNearbyStops||trip||camera.mpp>20)return [];
  const out=[];
  for(const stop of (getStops??getViva)(unproject([camera.x,camera.y]),Math.min(9000,Math.hypot(width,height)*camera.mpp/2),100)){
   const [x,y]=pc(stop.point);
   if(x<12||x>width-12||y<124||y>height-20||out.some(m=>Math.hypot(m.x-x,m.y-y)<22))continue;
   out.push({stop,x,y});if(out.length>=32)break;
  }
  return out;
 },[camera,width,height,getViva,getStops,showNearbyStops,focus,trip]);
 const routeMarks=focus?.onPickStop?focus.stopRows.map((s,i)=>{const [x,y]=pc(s.slice(3,5));return {s,i,x,y}}).filter(m=>m.x>=0&&m.x<=width&&m.y>=0&&m.y<=height):[];
 hit.current=(x,y)=>{
  const best=routeMarks.map(m=>({...m,delta:Math.hypot(m.x-x,m.y-y)})).filter(m=>m.delta<=21).sort((a,b)=>a.delta-b.delta)[0];
  if(best){focus.onPickStop(best.s);return true}
  const marker=marks.find(m=>Math.hypot(m.x-x,m.y-y)<21);
  if(marker){onStop?.(marker.stop);return true}
  if(!focus&&onMapPoint){
   const {x:cx,y:cy,mpp}=cam.current;
   onMapPoint(unproject([cx+(x-width/2)*mpp,cy+(y-height/2)*mpp]));
   return true;
  }
  return false;
 };
 const vehicleArtwork=useMemo(()=>focus?.vehicles?.map(v=>v.kind==='train'?null:busPointer(v.point,focus.selected))??[],[focus?.vehicles,focus?.selected]);
 const pointsOf=layers.flatMap(l=>l.points);
 const location=focus?null:gps?pc(gps):start?pc(start):null;
 const origin=!focus&&start&&gps&&!from.gps?pc(start):null;
 const dest=!focus&&end?pc(end):null;
 const timeAnchor=!focus&&pointsOf.length?pc(pointsOf[(pointsOf.length*.62)|0]):null;
 const timeText=trip?Math.max(1,Math.ceil(trip.t-trip.now))+' min':'';
 const timeX=timeAnchor?Math.max(48,Math.min(width-49,timeAnchor[0]+22)):0;
 const timeY=timeAnchor?Math.max(161,Math.min(height-54,timeAnchor[1]-13)):0;
 const lastRide=layers.at(-1)?.points.at(-1);
 return <View style={[styles.map,{height}]} onLayout={e=>setWidth(Math.round(e.nativeEvent.layout.width)||360)}>
  <View ref={surface} testID="trip-map-surface" style={[StyleSheet.absoluteFill,Platform.OS==='web'&&{touchAction:'none',cursor:'grab'}]} {...panner.panHandlers}>
   <View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} accessibilityLabel="Interactive street map with route, stops and trip time">
    <Rect width={width} height={height} fill="#eef2f3"/>
    {paths.map((d,i)=>d?<Path key={i} d={d} fill="none" stroke={streetColors[i]} strokeWidth={streetWidths[i]} strokeLinecap="round" strokeLinejoin="round"/>:null)}
    {labels.map(p=><DrawText key={p.name} x={p.x} y={p.y} fill="#51636d" textAnchor="middle" fontSize={p.rank>1?11:10}>{overlayName(p.name,24)}</DrawText>)}
    {!focus&&trip?.firstWalk>0&&start&&layers[0]&&<Polyline points={pathPoints([start,layers[0].points[0]],screen)} stroke="#4e6372" strokeDasharray="3 6" strokeWidth={3} strokeLinecap="round" fill="none"/>}
    {focus&&<>
     {focus.other.map((p,i)=><Polyline key={'other-'+i} points={dashedPoints(p,screen)} stroke={focus.color} strokeOpacity={.44} strokeDasharray="7 9" strokeWidth={4} strokeLinecap="round" fill="none"/>)}
     <Polyline points={pathPoints(focus.selected,screen)} stroke={focus.color} strokeWidth={5.7} strokeLinecap="round" strokeLinejoin="round" fill="none"/>
     {routeMarks.map(({s,i,x,y})=><Circle key={s[0]+i} cx={x} cy={y} r={s===focus.selectedStop?7:3.8} fill={s===focus.selectedStop?(focus.key?.startsWith('rail:')?'#703994':focus.color):'white'} stroke={s===focus.selectedStop?'white':focus.key?.startsWith('rail:')?'#703994':focus.color} strokeWidth={1.6}/>)}
     {routeMarks.filter(({s})=>s===focus.selectedStop).map(({s,x,y})=><DrawText key={'selected'+s[0]} x={Math.min(width-146,x+9)} y={Math.max(14,y-7)} fill="#10251f" stroke="#fff" strokeWidth={0.25} fontSize={11} fontWeight="800">{overlayName(s[2],30)}</DrawText>)}
     {(focus.vehicles??[]).map((v,i)=>{
      const [x,y]=pc(v.point),p=vehicleArtwork[i];
      if(!p)return <SvgImage key={v.id} x={x-12} y={y-12} width={24} height={24} href={require('./map-icons/train-estimate.png')}/>;
      const w=p.width*24/42,h=p.height*24/42;
      return <SvgImage key={v.id} x={x-w*p.anchor.x} y={y-h*p.anchor.y} width={w} height={h} href={p.image}/>;
     })}
     {!focus.onPickStop&&[focus.board,focus.exit].map((p,i)=>p&&<Circle key={i} cx={pc(p)[0]} cy={pc(p)[1]} r={6} fill={i?'white':focus.color} stroke={i?focus.color:'white'} strokeWidth={2.5}/>)}
    </>}
    {!focus&&layers.flatMap((l,j)=>{
     const path=pathPoints(l.points,screen), anchor=pc(l.points[(l.points.length*.45)|0]), show=camera.mpp<35;
     const [fx,fy]=pc(l.points[0]),[lx,ly]=pc(l.points.at(-1));
     const labelW=Math.min(94,l.label.length*6.3+13);
     return [
      <Polyline key={j+'halo'} points={path} stroke="#fff" strokeLinecap="round" strokeLinejoin="round" strokeWidth={9} fill="none"/>,
      <Polyline key={j+'route'} points={path} stroke={l.color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={5.5} fill="none"/>,
      !ridePaths&&j>0&&<Polyline key={j+'walk'} points={pathPoints([layers[j-1].points.at(-1),l.points[0]],screen)} stroke="#4e6372" strokeDasharray="3 6" strokeWidth={2.7} fill="none"/>,
      ...[l.points[0],l.points.at(-1)].map((p,i)=>{
       const [x,y]=pc(p);return <Circle key={j+'stop'+i} cx={x} cy={y} r={show?3.8:3} fill="white" stroke={l.color} strokeWidth={1.65}/>;
      }),
      show&&fy>137&&<DrawText key={j+'first'} x={Math.min(width-118,fx+9)} y={fy-6} fontSize={10.5} fill="#253b47" fontWeight="700">{overlayName(l.first,25)}</DrawText>,
      show&&ly>148&&<DrawText key={j+'last'} x={Math.min(width-119,lx+9)} y={ly+14} fontSize={10.5} fill="#253b47" fontWeight="700">{overlayName(l.last,25)}</DrawText>,
      <Rect key={j+'badge'} x={anchor[0]-labelW/2} y={anchor[1]+10} width={labelW} height={19} rx={5} fill={l.color}/>,
      <DrawText key={j+'text'} x={anchor[0]} y={anchor[1]+23.4} fontSize={11} fill="white" textAnchor="middle" fontWeight="700">{l.label}</DrawText>
     ];
    })}
    {!focus&&ridePaths?.filter(p=>p.walk).map((p,i)=><Polyline key={'walk:'+i} points={pathPoints(p.points,screen)}
     stroke={p.color} strokeDasharray="4 5" strokeWidth={2.7} strokeLinecap="round" fill="none"/>)}
    {!ridePaths&&!focus&&trip?.walk>0&&lastRide&&end&&<Polyline points={pathPoints([lastRide,end],screen)} stroke="#4e6372" strokeDasharray="3 6" strokeWidth={3} strokeLinecap="round" fill="none"/>}
    {marks.map(({stop,x,y})=><Circle key={stop.key} cx={x} cy={y} r={4.5} fill="#fff" stroke={stop.agency==='TTC'?'#a32835':'#7f35a0'} strokeWidth={2}/>)}
    {origin&&<Circle cx={origin[0]} cy={origin[1]} r={6} fill="white" stroke="#1761db" strokeWidth={2.7}/>}
    {location&&<><Circle cx={location[0]} cy={location[1]} r={13} fill="#2878f5" fillOpacity={.2}/><Circle cx={location[0]} cy={location[1]} r={7} fill="#1560df" stroke="white" strokeWidth={2.5}/></>}
    {dest&&<><Path d={`M${dest[0]} ${dest[1]}c -2 -6 -10 -13 -10 -19a 10 10 0 0 1 20 0c 0 6 -8 13 -10 19z`} fill="#e14035" stroke="#fff" strokeWidth={1.5}/><Circle cx={dest[0]} cy={dest[1]-19} r={3.6} fill="#fff"/></>}
    {timeAnchor&&<><Rect x={timeX-43} y={timeY-16} width={86} height={28} rx={8} fill="#2539ad" stroke="white" strokeWidth={1.4}/><DrawText x={timeX} y={timeY+2.5} fontSize={14} fill="white" fontWeight="800" textAnchor="middle">{timeText}</DrawText></>}
   </Svg></View>
  </View>
  <View pointerEvents="box-none" style={styles.panel}>{children}</View>
  <View style={[styles.controls,height<260&&styles.compactControls]}>
   {[['+','Zoom in',()=>commit(mapZoom(cam.current,1.65))],['−','Zoom out',()=>commit(mapZoom(cam.current,1/1.65))],['⛶','Fit trip',()=>commit(fitted)],['◎','Center on my location',()=>gps?commit(cameraFit([gps],width,height)):locate?.()]].filter((_,i)=>i!==3||!!gps||!!locate).map(([t,label,onPress])=><Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.control,height<260&&styles.compactControl]}><Text style={styles.symbol}>{t}</Text></Pressable>)}
  </View>
  {!focus&&getStops&&camera.mpp>20&&<Text pointerEvents="none" style={styles.zoomHint}>Zoom in to see bus stops</Text>}
  <Text pointerEvents="none" style={styles.credit}>Ontario Road Network · OGL Ontario</Text>
 </View>
}
const styles=StyleSheet.create({
 map:{width:'100%',overflow:'hidden',backgroundColor:'#edf2f4',borderBottomWidth:1,borderColor:'#e6ebee'},
 panel:{position:'absolute',top:10,left:12,right:12},
 controls:{position:'absolute',right:12,bottom:15,backgroundColor:'white',borderRadius:13,borderColor:'#d7dee2',borderWidth:1,elevation:2},
 compactControls:{flexDirection:'row',right:8,bottom:8},compactControl:{width:35,height:35},
 control:{width:42,height:42,alignItems:'center',justifyContent:'center',borderBottomWidth:StyleSheet.hairlineWidth,borderColor:'#e3e8ec'},
 symbol:{fontSize:23,color:'#25425a',fontWeight:'800'},
 zoomHint:{position:"absolute",left:8,bottom:24,backgroundColor:"#fff",color:"#334758",padding:5,borderRadius:5,fontSize:12},
 credit:{position:'absolute',bottom:5,left:6,backgroundColor:'#ffffffdb',fontSize:9,color:'#44535d',paddingHorizontal:4}
});
