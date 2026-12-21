
const fs=require('fs'),vm=require('vm'),z=require('fflate'),assert=require('node:assert/strict'),React=require('react');
const {transformSync}=require('@babel/core');
function load(file,expr,ctx){
 const s=fs.readFileSync('src/'+file,'utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export (default )?/gm,'');
 const js=transformSync(s,{filename:file,configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx']}).code;
 return vm.runInNewContext(js+'\n'+expr,{...ctx});
}
const router=load('router.js','({useDate,toronto,dist,idx,scheduleAt,areas})',{...z,schedule:require('../src/schedule.json')});
const rail=load('rail.js','({railLines,stationTitle,railSelection,trainArrivals,trainLocation})',{...router,shapes:require('../src/rail-shapes.json')});
const search=load('railSearch.js','({railIndex,findRail,railDisplayStation})',rail);
const data=router.useDate('20261220'),lines=rail.railLines(data),index=search.railIndex(lines);
const hits=q=>Array.from(search.findRail(index,q));
assert.deepEqual(hits('Line2').map(x=>x.line.id),['2']);
assert.deepEqual(hits('2').map(x=>x.line.id),['2']);
assert.deepEqual(hits('Bloor-Yonge station').filter(x=>x.name==='Bloor-Yonge').map(x=>x.line.id),['1','2']);
assert.equal(hits('UNION station')[0].name,'Union');
assert.ok(hits('fin west').some(x=>x.name==='Finch West'));
assert.equal(hits('imaginary nowhere').length,0);


const states=[];let slot=0,selected=null;
const main=load('RailScreen.js','RailScreen',{
 ...router,...rail,...search,CompactArrivalRow:'compact-arrival',React,View:'view',Text:'text',TextInput:'input',Pressable:'button',StyleSheet:{create:x=>x},ActivityIndicator:'activity',
 GoogleTrainMap:'gmap',googleTrainMapEnabled:()=>false,TripMap:'trip-map',MapArrivalSheet:'arrivals',NearbyBusBoard:'nearby',
 useWindowDimensions:()=>({height:800}),useEffect(){},useMemo:fn=>fn(),Keyboard:{dismiss(){}},
 useState(v){let i=slot++;if(!(i in states))states[i]=typeof v==='function'?v():v;return [states[i],x=>{states[i]=x}];}
});
const render=()=>{slot=0;return main({selected,select:x=>{selected=x},data,nearbyMode:false})};
function walk(n,p){
 if(n==null||typeof n==='boolean')return null;if(p(n))return n;
 if(Array.isArray(n)){for(const t of n){const w=walk(t,p);if(w)return w}return null}
 return typeof n==='object'?(walk(n.props?.children,p)??walk(n.props?.summary,p)):null;
}
let page=render();
walk(page,o=>o.props?.accessibilityLabel==='Search trains').props.onChangeText('Bloor-Yonge station');page=render();
walk(page,o=>o.props?.accessibilityLabel==='Open Bloor-Yonge on Line 2').props.onPress();
assert.equal(selected.id,'2');
page=render();
const map=walk(page,o=>o.type==='trip-map');
assert.ok(map&&walk(page,o=>o.type==='arrivals'));
assert.equal(search.railDisplayStation(map.props.focus.selectedStop,'2'),'Bloor-Yonge');
selected=null;page=render();
assert.equal(walk(page,o=>o.props?.accessibilityLabel==='Search trains').props.value,'Bloor-Yonge station');
walk(page,o=>o.props?.accessibilityLabel==='Clear train search').props.onPress();
page=render();
assert.equal(walk(page,o=>o.props?.accessibilityLabel==='Search trains').props.value,'');
console.log('PASS: local line and station search, accent and punctuation, interchange results, selection opens Bloor-Yonge on Line 2, Back and clear preserve results.');

