
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),React=require('react');
const {transformSync}=require('@babel/core');
let slot=0,nativeBack;
const state=[],refs=[],effects=[];
const finch=[43.7809,-79.415,'Finch Station'];
const sample={key:'viva:9769',code:'9769',name:'Finch GO Bus Terminal Platform 2',labels:['blue','blue B'],point:finch.slice(0,2),meters:143,agency:'Viva'};
const directory=Array.from({length:12},(_,i)=>({key:'TTC:'+i,route:String(501+i),type:'Streetcar',name:'Streetcar '+i,agency:'TTC'}));
const savedBusLabels=vm.runInNewContext(fs.readFileSync('src/savedBusLabel.mjs','utf8').replace(/^export /gm,'')+'\nsavedBusLabels');
const ctx={savedBusLabels,AppState:{currentState:"active"},directoryTerminalCandidates:()=>[],chooseDirectoryArrival:()=>({times:[]}),
 startFeedCycle:({onStart})=>{onStart?.();return ()=>{}},busDirectory:()=>directory,filterBusDirectory:(rows,q)=>q?rows.filter(r=>r.route===q):rows,busDirectoryDirections:()=>[],
 CompactArrivalRow:'compact-arrival',GoogleBusMap:'google-map',googleBusMapEnabled:()=>false,MapStopSheet:'map-stop-sheet',mapBusStops:()=>[],useBusBoards:()=>({ms:Date.now()}),busFromArrival:(...args)=>args.at(-1)===true?[]:null,liveIDs:()=>[],routeLabel:r=>r,
 scheduleAt:()=>Array.from({length:8},(_,i)=>({route:String(101+i),terminal:'Public terminus '+(i+1),scheduled:[730+i]})),
 arrivalBoard:(live,scheduled)=>[...live,...scheduled],React,StyleSheet:{create:x=>x},Platform:{OS:'android'},console,RefreshControl:'pull-refresh',
 Keyboard:{dismiss(){}},BackHandler:{addEventListener(name,fn){assert.equal(name,'hardwareBackPress');nativeBack=fn;return {remove(){nativeBack=null}}}},
 backAction:vm.runInNewContext(fs.readFileSync('src/backNavigation.mjs','utf8').replace('export function','function')+'\nbackAction'),
 Location:{requestForegroundPermissionsAsync:async()=>({granted:true}),getCurrentPositionAsync:async()=>({coords:{latitude:43.8,longitude:-79.4}}),Accuracy:{High:1}},
 useState(init){const i=slot++;if(!(i in state))state[i]=typeof init==='function'?init():init;return [state[i],v=>state[i]=typeof v==='function'?v(state[i]):v]},
 useRef(init){const i=slot++;return refs[i]??(refs[i]={current:init})},
 useMemo:fn=>fn(),useEffect:fn=>effects.push(fn),useWindowDimensions:()=>({height:844}),
 areas:{finch},AsyncStorage:{},createVivaRefresh:()=>()=>Promise.resolve(),
 vivaStops:()=>[sample],searchViva:q=>q==='9769'?[sample]:[],searchStops:q=>q==='123'?[{name:'Finch Station',i:0}]:[],
 EMPTY_POINT:{i:null,name:''},toronto:()=>['20261220',720],neighbors:()=>[[0,0]],covers:()=>true,
 useDate:()=>({stops:[['f','123','Finch Station',43.78,-79.41]],routes:{},byCode:new Map()}),
 setTimeout:fn=>{fn()},clearTimeout:()=>{},
 SafeAreaView:'safe-area',StatusBar:'status-bar',ScrollView:'scroll-view',View:'view',Text:'text',Pressable:'button',ActivityIndicator:'spinner',
 FavoriteStar:'favorite-star',RailScreen:'rail-screen',NearbyBusBoard:'nearby-bus',StartupScreen:'startup-screen',SponsorBanner:'sponsor-banner',useSponsorPlacement:()=>({placement:null}),
};
const code=transformSync(fs.readFileSync('src/TransitApp.js','utf8').replace(/^import .*$/gm,'').replace(/^export default /gm,''),{
 configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx']
}).code;
const {Main:view,SurfaceDirectoryRows}=vm.runInNewContext(code+'\n({Main,SurfaceDirectoryRows})',ctx);
function render(){slot=0;effects.length=0;return view()}
function find(node,test){
 if(node==null||typeof node==='boolean')return null;
 if(test(node))return node;
 if(node.type===SurfaceDirectoryRows)return find(SurfaceDirectoryRows(node.props),test);
 if(Array.isArray(node)){for(const x of node){const hit=find(x,test);if(hit)return hit}return null}
 if(typeof node==='object')return find(node.props?.children,test);
 return null;
}
render();effects[0]();
let tree=render();
const screen=()=>find(tree,n=>n.type==='rail-screen');
const routes=q=>screen().props.renderSurfaceDirectory(q,false);
assert.ok(screen());
assert.equal(find(tree,n=>n.props?.accessibilityLabel==='Bus & Streetcar'&&n.props.accessibilityRole==='tab'),null);
let page=routes('');
assert.ok(find(page,n=>n.type==='compact-arrival'&&n.props.route==='501'&&!n.props.showTimes));
assert.equal(find(page,n=>n.type==='compact-arrival'&&n.props.route==='511'),null);
find(page,n=>n.props?.a11y==='Next route directory page').props.onPress();tree=render();page=routes('');
assert.ok(find(page,n=>n.type==='compact-arrival'&&n.props.route==='511'));
find(page,n=>n.props?.a11y==='Previous route directory page').props.onPress();tree=render();
assert.ok(find(routes('501'),n=>n.type==='compact-arrival'&&n.props.route==='501'));
assert.equal(find(routes('501'),n=>n.type==='compact-arrival'&&n.props.route==='502'),null);
assert.ok(find(routes(''),n=>n.type==='compact-arrival'&&n.props.route==='501'));
const stopResults=routes('123');
find(stopResults,n=>n.props?.rows?.[0]?.i===0).props.onPick({name:'Finch Station',i:0});
tree=render();
const closeBus=effects.find(fn=>fn.toString().includes('if (!surfaceKey)'))();tree=render();
assert.ok(find(tree,n=>n.type==='compact-arrival'&&n.props.route==='101'&&n.props.times[0].minutes>=0));
assert.equal(find(tree,n=>n.props?.label==='Search stops or routes'),null);
assert.equal(find(tree,n=>n.props?.label==='Finch'),null);
find(tree,n=>n.props?.a11y==='Next bus routes page').props.onPress();tree=render();
assert.ok(find(tree,n=>n.type==='compact-arrival'&&n.props.route==='107'));
find(tree,n=>n.props?.a11y==='Previous bus routes page').props.onPress();tree=render();
assert.ok(find(tree,n=>n.type==='compact-arrival'&&n.props.route==='101'));
closeBus();
find(tree,n=>n.props?.a11y==='Back to all routes').props.onPress();tree=render();
assert.ok(screen());
find(routes('9769'),n=>n.props?.accessibilityLabel==='Viva '+sample.name+', stop 9769').props.onPress();
tree=render();
assert.ok(find(tree,n=>n.type==='nearby-bus'&&n.props.stops[0]?.code==='9769'));
(async()=>{
 const release=effects.find(fn=>fn.toString().includes('hardwareBackPress'))();
 assert.equal(nativeBack(),true);tree=render();
 find(tree,n=>n.props?.a11y==='Back to all routes').props.onPress();tree=render();
 assert.ok(screen());
 find(tree,n=>n.props?.accessibilityLabel==='Saved').props.onPress();tree=render();
 assert.ok(find(tree,n=>n==='Buses'));
 assert.equal(nativeBack(),true);tree=render();assert.ok(screen());
 let calls=0,end;
 const unreg=screen().props.registerRefresh(force=>{assert.equal(force,true);calls++;return new Promise(r=>{end=r})});
 const sc=t=>find(t,n=>n.type==='scroll-view');
 const task=sc(tree).props.refreshControl.props.onRefresh();
 await Promise.resolve();tree=render();assert.equal(sc(tree).props.refreshControl.props.refreshing,true);
 sc(tree).props.refreshControl.props.onRefresh();assert.equal(calls,1);
 end();await task;tree=render();assert.equal(sc(tree).props.refreshControl.props.refreshing,false);
 unreg();release();
 console.log('PASS: buses and streetcars render in All Trains without a separate tab; directory paging, shared route/stop search, stop-level paging and Back verified.');
})().catch(e=>{console.error(e);process.exitCode=1});
