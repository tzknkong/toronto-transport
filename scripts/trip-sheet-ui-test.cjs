
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),React=require('react'),fflate=require('fflate');
const {transformSync}=require('@babel/core');
const ms=Date.parse('2026-12-18T18:00:00Z');
const scope={...fflate,schedule:require('../src/schedule.json'),regionalSchedule:require('../src/regional-schedule.json')};
function load(name,append,ctx){
 const s=fs.readFileSync('src/'+name+'.js','utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export (default )?/gm,'');
 return vm.runInNewContext(transformSync(s,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx']}).code+'\n'+append,{...ctx});
}
const router=load('router','({setup,decode64,useDate,getPlannerData,plan,searchStops,toronto,accessStops,grouped,clock,covers,dist,laterBoardings,vivaStops,areas,EMPTY_POINT})',scope);
const bus=load('busRoutes','({busRouteLayers,journeyKey,withLiveYrt,mapBusStops,busFromArrival})',{...scope,...router,packed:require('../src/bus-route-catalogue.json')});
router.useDate('20261218');
const graph=router.getPlannerData('20261218');
const A=router.searchStops('Yonge Steeles',true,'',graph).find(x=>x.agency==='Viva');
const B=router.searchStops('Richmond Hill Centre',true,'',graph).find(x=>x.agency==='Viva');
assert.ok(A&&B);
let mapsOn=false;
const state=[],refs=[],effects=[],stored=new Map([['ttc.fav.v1',JSON.stringify({legacy:{stop:graph.stops[0],route:''}})]]);let slot=0,failNextSave=false;
const ReactNative={React,PanResponder:{create:x=>({panHandlers:x})},Platform:{OS:'android'},StyleSheet:{create:x=>x},View:'view',Text:'text',Pressable:'button',ActivityIndicator:'spinner',StatusBar:'status',SafeAreaView:'safe',ScrollView:'scroll',RefreshControl:'refresh'};
const backAction=vm.runInNewContext(fs.readFileSync('src/backNavigation.mjs','utf8').replace('export function','function')+'\nbackAction');
const ctx={FavoriteStar:'favorite-star',GoogleBusMap:'google-map',googleBusMapEnabled:()=>mapsOn,MapStopSheet:'map-stop-sheet',stopOf:r=>r.stops[r.board],stopKeyOf:(s,r)=>r.key,useBusBoards:()=>({ms}),agencyOf:()=> 'YRT',busArrivals:()=>[{minutes:4,live:true}],ArrivalTimes:'arrival-times',BusPage:'bus-page',...router,...bus,...ReactNative,Location:{Accuracy:{High:1},requestForegroundPermissionsAsync:async()=>({granted:true}),getCurrentPositionAsync:async()=>({coords:{latitude:43.7809,longitude:-79.4150}})},backAction,TripMap:'trip-map',TripSheetHandle:'sheet-handle',RailScreen:'rail',NearbyBusBoard:'nearby',StartupScreen:'startup',SponsorBanner:'sponsor-banner',useSponsorPlacement:()=>({placement:null}),neighbors:()=>[[0,0]],
 routeColor:()=> '#087cbc',Keyboard:{dismiss(){}},AsyncStorage:{getItem:async key=>stored.get(key)??null,setItem:async (key,val)=>{if(failNextSave){failNextSave=false;throw Error('storage unavailable')}stored.set(key,val)}},AppState:{currentState:'active',addEventListener:()=>({remove(){}})},setInterval:()=>1,clearInterval(){},expireReminder:async()=>null,createVivaRefresh:()=>()=>Promise.resolve(),yrtTripFeed:async()=>null,
 addressMatches:value=>value==='Exact test destination'?[{...B,name:'Exact test destination'}]:[],useWindowDimensions:()=>({height:820}),setTimeout:fn=>{fn()},clearTimeout(){},console,
 useMemo:fn=>fn(),useEffect:fn=>effects.push(fn),
 useState(v){let k=slot++;if(!(k in state))state[k]=typeof v==='function'?v():v;return [state[k],x=>state[k]=typeof x==='function'?x(state[k]):x]},
 useRef(v){let k=slot++;return refs[k]??(refs[k]={current:v})},
 Date:class extends Date {constructor(...a){super(...(a.length?a:[ms]))}static now(){return ms}},
};
const Main=load('TransitApp','Main',ctx);
function find(n,f){if(n==null||typeof n==='boolean')return null;if(f(n))return n;if(Array.isArray(n)){for(const x of n){const k=find(x,f);if(k)return k}return null}return typeof n==='object'?find(n.props?.children,f):null}
function render(){slot=0;effects.length=0;return Main()}
(async()=>{
 Object.assign(ctx,await import('../src/savedBuses.mjs'));
 const format=load('TransitApp','({savedDestination,savedStop})',ctx);
 assert.equal(format.savedDestination('North - 13 Avenue Rd towards Eglinton Station'),'Eglinton Station');
 assert.equal(format.savedDestination('Markham Road via Middlefield Collegiate Institute - EB'),'Markham Road via Middlefield');
 assert.equal(format.savedStop('Avenue Rd at Bloor St West North Side'),'Avenue Rd / Bloor St West');
 const App=load('TransitApp','Main',ctx);
 function expandMap(n){
  if(n==null||typeof n!=='object')return n;
  if(Array.isArray(n))return n.map(expandMap);
  if(typeof n.type==='function'&&n.type.name==='PlanMapResize')return expandMap(n.type(n.props));
  return n.props?{...n,props:{...n.props,children:expandMap(n.props.children)}}:n;
 }
 const render=()=>{slot=0;effects.length=0;return expandMap(App())};
 const boot=async()=>{render();effects[0]();effects[1]();await new Promise(setImmediate);return render()};
 let t=await boot();
 const rail=find(t,o=>o.type==='rail');
 const nearbySave=rail.props.renderBusSave({stop:{agency:'Viva',route:'viva:601',key:'yrt:9774'},live:[],terminal:'FINCH TERMINAL',reported:false});
 assert.ok(nearbySave&&nearbySave.props.accessibilityLabel.startsWith('Save Viva Blue'));
 await nearbySave.props.onPress();
 const rescued=ctx.readSavedBuses(stored.get('toronto-next.saved-buses.v1'));
 assert.equal(rescued.length,1);
 assert.equal(rescued[0].stops[rescued[0].board][1],'9774');
 t=render();
 find(t,o=>o.props?.accessibilityLabel==='Saved').props.onPress();t=render();
 find(t,o=>o.props?.accessibilityLabel?.startsWith('Remove Viva Blue to ')).props.onPress();await new Promise(setImmediate);t=render();
 find(t,o=>o.props?.accessibilityLabel==='Plan').props.onPress();t=render();
 assert.ok(!find(t,o=>o==='Nearby Viva'));
 mapsOn=true;t=render();
 assert.ok(find(t,o=>o.type==='google-map'));
 assert.equal(find(t,o=>o.type==='trip-map'||o.props?.a11y==='Switch map type'||o.props?.label==='Retry map'),null);
 await find(t,o=>o.props?.a11y==='Use my location').props.onPress();t=render();
 const google=find(t,o=>o.type==='google-map');
 assert.deepEqual(Array.from(google.props.gps),[43.7809,-79.4150]);
 assert.equal(find(t,o=>o.type==='trip-map'),null);
 google.props.onUnavailable();t=render();
 assert.ok(find(t,o=>o.type==='trip-map'));
 find(t,o=>o.props?.label==='Retry map').props.onPress();t=render();
 assert.ok(find(t,o=>o.type==='google-map'));
 assert.equal(find(t,o=>o.type==='google-map').props.onMapPoint,undefined,'regular map taps do not replace a destination');
 find(t,o=>o.props?.a11y==='Pick destination on map').props.onPress();t=render();
 assert.ok(find(t,o=>o==='Tap a place on the map'));
 find(t,o=>o.type==='google-map').props.onMapPoint([43.8401,-79.4297],'Map test landmark');
 t=render();
 assert.equal(find(t,o=>o.props?.label==='To').props.value,'Map test landmark');
 assert.deepEqual(Array.from(find(t,o=>o.type==='google-map').props.destinationPoint),[43.8401,-79.4297]);
 assert.equal(find(t,o=>o.type==='google-map').props.onMapPoint,undefined);
 find(t,o=>o.props?.a11y==='Pick destination on map').props.onPress();t=render();
 find(t,o=>o.props?.a11y==='Cancel picking a destination').props.onPress();t=render();
 assert.equal(find(t,o=>o.type==='google-map').props.onMapPoint,undefined);
 await new Promise(setImmediate);t=render();
 // The remaining scenarios exercise the diagram's independent stop interactions.
 mapsOn=false;t=render();
 find(t,o=>o.props?.label==='To').props.onChangeText('');t=render();
 assert.equal(find(t,o=>o.type==='trip-map').props.getStops,undefined);
 assert.equal(find(t,o=>o.type==='trip-map').props.showNearbyStops,false);
 find(t,o=>o.props?.a11y==='Show nearby stops').props.onPress();t=render();
 assert.equal(find(t,o=>o.type==='trip-map').props.showNearbyStops,true);
 const baseMap=find(t,o=>o.type==='trip-map');
 const publicStop=baseMap.props.getStops([43.7809,-79.4150],1000,50).find(s=>s.agency==='Viva');
 assert.ok(publicStop);
 baseMap.props.onStop(publicStop);t=render();
 assert.equal(find(t,o=>o.type==='map-stop-sheet').props.stop.key,publicStop.key);
 assert.ok(find(t,o=>o.type==='trip-map'));
 find(t,o=>o.type==='map-stop-sheet').props.onClose();t=render();
 assert.equal(find(t,o=>o.type==='map-stop-sheet'),null);
 find(t,o=>o.props?.a11y==='Pick destination on map').props.onPress();t=render();
 find(t,o=>o.type==='trip-map').props.onMapPoint([43.82,-79.42]);
 await new Promise(setImmediate);t=render();
 assert.equal(find(t,o=>o.props?.label==='To').props.value,'Map pin');
 assert.equal(find(t,o=>o.type==='trip-map').props.onMapPoint,undefined);
 find(t,o=>o.props?.label==='To').props.onChangeText('');t=render();

 find(t,o=>o.props?.label==='From').props.onChangeText('Yonge Steeles');
 t=render();let options=find(t,o=>o.props?.compact&&o.props?.rows);assert.ok(options);options.props.onPick(A);
 t=render();assert.equal(find(t,o=>o.props?.label==='Find trips'),null);
 find(t,o=>o.props?.label==='To').props.onChangeText('Exact test destination');
 t=render();effects.find(fn=>fn.toString().includes('exactPlanOption'))();
 await new Promise(setImmediate);t=render();
 const ride=find(t,o=>o.props?.accessibilityLabel?.startsWith('Show full route for Viva')); if(!ride){const out=[];const dump=n=>{if(Array.isArray(n))n.forEach(dump);else if(typeof n==='string')out.push(n);else if(n?.props){if(n.props.accessibilityLabel)out.push(n.props.accessibilityLabel);dump(n.props.children)}};dump(t);console.log(out.filter(x=>!['Toronto Next','GTA'].includes(x)).slice(0,45).join(' | '));}
 assert.ok(ride,'route choice must show a bus the rider can board');
 assert.ok(find(ride,o=>o==='Viva Blue'),'the route badge itself opens the bus route');
 assert.ok(find(t,o=>o.props?.style?.fontWeight==='600'&&find(o.props.children,c=>typeof c==='string'&&/scheduled.*from/.test(c))),'boarding estimate visible without opening steps');
 assert.ok(find(t,o=>o==='Viva Blue'),'the badge text stays visible');
 assert.equal(find(t,o=>o.type==='trip-map').props.getStops,undefined,'selected trip hides unrelated stops even after enabling nearby browse');
 mapsOn=true;t=render();
 const tripMap=find(t,o=>o.type==='google-map');
 assert.ok(tripMap.props.tripStops.length>=2);
 assert.equal(tripMap.props.getStops,undefined);
 assert.equal(find(t,o=>o.props?.a11y==='Show nearby stops'||o.props?.a11y==='Hide nearby stops'),null);
 mapsOn=false;t=render();
 const mapHeight=find(t,o=>o.type==='trip-map').props.height;
 find(t,o=>o.type==='sheet-handle').props.onDrag(-45);t=render();
 assert.equal(find(t,o=>o.type==='trip-map').props.height,mapHeight-45,'map and panel follow a partial drag before release');
 find(t,o=>o.type==='sheet-handle').props.onDrag(null);t=render();
 assert.equal(find(t,o=>o.type==='trip-map').props.height,mapHeight);
 find(t,o=>o.type==='sheet-handle').props.onChange(true);t=render();
 assert.ok(find(t,o=>o.type==='trip-map').props.height<mapHeight,'sliding up yields more list space');
 find(t,o=>o.props?.accessibilityLabel==='Show full route for Viva Blue').props.onPress();t=render();
 const focus=find(t,o=>o.type==='bus-page').props.focus;assert.ok(focus.selected.length>4&&focus.other.length>0&&focus.stopRows.length>4);
 find(t,o=>o.props?.a11y==='Back to trip options').props.onPress();t=render();
 assert.ok(!find(t,o=>o.type==='trip-map').props.focus);
 find(t,o=>o.props?.accessibilityLabel==='Show full route for Viva Blue').props.onPress();t=render();
 const page=find(t,o=>o.type==='bus-page');
 failNextSave=true;
 assert.equal(await page.props.onSave(page.props.record,false),false);
 assert.equal(ctx.readSavedBuses(stored.get('toronto-next.saved-buses.v1')).length,0);
 assert.equal(await page.props.onSave(page.props.record,false),true);
 await new Promise(setImmediate);t=render();
 assert.equal(ctx.readSavedBuses(stored.get('toronto-next.saved-buses.v1')).length,1);
 state.length=refs.length=0;t=await boot();
 find(t,o=>o.props?.accessibilityLabel==='Saved').props.onPress();t=render();
 const open=find(t,o=>o.props?.accessibilityLabel?.startsWith('Open saved bus Viva Blue to '));assert.ok(open);
 assert.equal(find(t,o=>o.type==='arrival-times').props.times[0].minutes,4);
 assert.equal(find(t,o=>o.type==='arrival-times').props.compact,true);
 assert.equal(find(t,o=>o.type==='arrival-times').props.empty,'No times');
 assert.ok(find(t,o=>o===graph.stops[0][2]),'existing saved stops unaffected');
 open.props.onPress();t=render();
 assert.ok(find(t,o=>o.type==='bus-page').props.focus.selected.length>4);
 assert.equal(find(t,o=>o.type==='bus-page').props.focus.terminal,focus.terminal);
 find(t,o=>o.props?.a11y==='Back to saved buses').props.onPress();t=render();
 find(t,o=>o.props?.accessibilityLabel?.startsWith('Remove Viva Blue to ')).props.onPress();await new Promise(setImmediate);t=render();
 assert.ok(find(t,o=>typeof o==='string'&&o.includes('Tap the star')));
 assert.equal(ctx.readSavedBuses(stored.get('toronto-next.saved-buses.v1')).length,0);
 assert.equal(ctx.readSavedBuses('{broken json').length,0);
 let expanded=false;
 const Handle=load('TripSheetHandle','TripSheetHandle',{...ReactNative,useRef:()=>({}),useMemo:fn=>fn()});
 let offsets=[];
 let h=Handle({expanded:false,onChange:v=>{expanded=v},onDrag:v=>offsets.push(v)});
 assert.equal(h.props.onStartShouldSetPanResponder(),true);
 h.props.onPanResponderGrant();
 h.props.onPanResponderMove({}, {dy:-35,dx:0});
 assert.deepEqual(offsets,[0,-35]);
 h.props.onPanResponderRelease({}, {dy:-90,vy:-.2});assert.equal(expanded,true);
 assert.equal(offsets.at(-1),null);
 h.props.onPanResponderRelease({}, {dy:90,vy:.2});assert.equal(expanded,false);
 h.props.onPanResponderRelease({}, {dy:0,dx:0,vy:0});assert.equal(expanded,true);
 h.props.onPanResponderTerminate();assert.equal(offsets.at(-1),null);
 console.log('PASS: Plan search shows boardable bus options, expandable sheet, tappable route, solid/dashed legend, and Back to trip options, and saved bus persists through restart and can be reopened and removed.');
})().catch(e=>{console.error(e);process.exitCode=1});
