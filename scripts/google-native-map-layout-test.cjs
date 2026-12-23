
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),React=require('react');
const {transformSync}=require('@babel/core');
const busPointerSide=vm.runInNewContext(fs.readFileSync('src/busPointerSide.mjs','utf8').replace('export function','function')+'\nbusPointerSide');
const busPointer=vm.runInNewContext(fs.readFileSync('src/busPointer.js','utf8').replace(/^import .*$/gm,'').replace('export const','const')+'\nbusPointer',{busPointerSide,require:v=>v});
const ctx={busPointer,React,memo:f=>f,MapView:'native-map',View:'v',Marker:'marker',Polyline:'line',Text:'text',Pressable:'button',StyleSheet:{create:x=>x},
 require:v=>v,railPoint:()=>[43.7,-79.4],stationTitle:s=>s[0],PROVIDER_GOOGLE:'google',useCallback:f=>f,useEffect(){},useMemo:f=>f(),useRef:x=>({current:x}),useState:x=>[x,()=>{}],
 mapCoordinate:([latitude,longitude])=>({latitude,longitude}),routeGeometry:()=>({path:[{latitude:43.7,longitude:-79.4}],stations:[],initialRegion:{latitude:43.7,longitude:-79.4,latitudeDelta:.1,longitudeDelta:.1}}),
};
for(const f of ['GoogleTrainMap','GoogleBusMap']){
 const s=fs.readFileSync('src/'+f+'.native.js','utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export (default )?/gm,'');
 const src=transformSync(s,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx']}).code;
 const state=[],effects=[],refs=[],timers=new Map();
 let ns=0,ne=0,nr=0,tid=0,failed=0;const taps=[];
 const component=vm.runInNewContext(src+'\n'+f,{...ctx,
  useState:v=>{const i=ns++;if(!(i in state))state[i]=v;return [state[i],x=>state[i]=x]},
  useRef:v=>{const i=nr++;return refs[i]??(refs[i]={current:v})},
  useEffect:(fn,deps)=>{const i=ne++,prev=effects[i];if(!prev||deps.some((v,k)=>!Object.is(v,prev.deps[k]))){prev?.clean?.();effects[i]={deps,clean:fn()}}},
  setTimeout:(fn,ms)=>{const id=++tid;timers.set(id,{fn,ms});return id},
  clearTimeout:id=>{timers.delete(id)},
 });
 const props={height:310,onUnavailable:()=>{failed++},...(f==='GoogleTrainMap'?{
  line:{id:'2',color:'#123456',shape:[[43.7,-79.4],[43.71,-79.41]]},dir:{},
  marker:{kind:'estimate',prev:['A'],next:['B']}
 }:{destinationPoint:[43.8,-79.4],destinationName:'Test destination',onMapPoint:(point,name)=>taps.push([Array.from(point),name]),focus:{selected:[[43.7,-79.4],[43.71,-79.41]],other:[],stopRows:[],vehicles:[{id:'bus-1',point:[43.7,-79.4]}]}})};

 const render=()=>{ns=ne=nr=0;return component(props)};
 const result=render();
 const native=result.props.children.find(x=>x?.type==='native-map');
 assert.ok(native,f);
 assert.equal(native.props.provider,'google');
 assert.equal(native.props.style.position,'absolute');
 for(const side of ['top','right','bottom','left'])assert.equal(native.props.style[side],0,f+': '+side);
 assert.equal(result.props.style[1].height,310);
 assert.equal(typeof native.props.onMapLoaded,'function');
 const marker=native.props.children.flat(Infinity).find(o=>o?.type==='marker'&&o.props.image);
 assert.ok(marker,'vehicle marker is rendered with a sample feed position');
 assert.equal(marker.props.image,f==='GoogleTrainMap'?'./map-icons/train-estimate.png':'./map-icons/bus-east.png');
 if(f==='GoogleBusMap'){assert.equal(marker.props.anchor.x,1/52);assert.equal(marker.props.coordinate.latitude,43.7);assert.equal(marker.props.coordinate.longitude,-79.4);assert.equal(marker.props.tracksViewChanges,false);}
 assert.equal(marker.props.pinColor,undefined,'use the vehicle artwork, not a Google pin');
 if(f==='GoogleBusMap'){
  const pin=native.props.children.flat(Infinity).find(o=>o?.props?.identifier==='plan-destination');
  assert.equal(pin.props.title,'Test destination');
  const coordinate={latitude:43.8,longitude:-79.4};
  native.props.onPress({nativeEvent:{coordinate}});
  native.props.onPoiClick({nativeEvent:{coordinate,name:'Test place'}});
  native.props.onPress({nativeEvent:{coordinate,action:'marker-press'}});
  assert.deepEqual(taps,[[[43.8,-79.4],undefined],[[43.8,-79.4],'Test place']]);
 }

 assert.equal(timers.size,1);
 native.props.onMapReady();render();
 assert.equal(timers.size,1,'creating the native map is not the same as rendering tiles');
 const deadline=[...timers.values()][0];
 assert.equal(deadline.ms,9500);
 deadline.fn();
 assert.equal(failed,1,'if tiles never load, request an automatic fallback');
 native.props.onMapLoaded();render();
 assert.equal(timers.size,0,'successful tile rendering cancels the fallback');
 for(const e of effects)e.clean?.();
 assert.equal(timers.size,0);
}
console.log('PASS: both native Google maps fill their measured containers without depending on the removed StyleSheet alias.');

