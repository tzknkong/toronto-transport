
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),React=require('react');
const {transformSync}=require('@babel/core');
const state=[];let slot=0,mapsOn=false,trainMarker=null;
const ctx={railIndex:()=>[],findRail:()=>[],railDisplayStation:s=>s[2],React,Image:'vehicle-icon',require:v=>v,Platform:{OS:'android'},View:'view',Text:'text',Pressable:'button',ActivityIndicator:'spinner',
 AppState:{},AccessibilityInfo:{},StyleSheet:{create:x=>x},TripMap:'street-map',MapArrivalSheet:'arrival-sheet',GoogleTrainMap:'native-map',
 useWindowDimensions:()=>({height:820}),useMemo:fn=>fn(),useEffect(){},useState:v=>{const k=slot++;if(!(k in state))state[k]=typeof v==='function'?v():v;return [state[k],x=>state[k]=typeof x==='function'?x(state[k]):x]},
 googleTrainMapEnabled:()=>mapsOn,nearbySurface:()=>[],areas:{finch:[43.78,-79.41]},toronto:()=>['20261220',600],
 stationTitle:s=>s[2],trainArrivals:(_,d,i)=>[{t:2+i*3,live:false}],trainLocation:()=>trainMarker,railPoint:()=>[43.75,-79.4]};
const stops=[['a','','Alpha Station',43.75,-79.4],['b','','Bravo Station',43.76,-79.4],['c','','Charlie Station',43.77,-79.4]];
const line={id:'1',color:'#b48212',directions:[{stops,terminal:'Charlie'},{stops:[...stops].reverse(),terminal:'Alpha'}],shape:stops.map(s=>s.slice(3,5))};
ctx.railLines=()=>[line];
const code=fs.readFileSync('src/RailScreen.js','utf8').replace(/^import .*$/gm,'').replace('export default function','function');
const Screen=vm.runInNewContext(transformSync(code,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx']}).code+'\nRailScreen',ctx);
let selected={id:'1',d:0,index:0};
const show=()=>{slot=0;return Screen({selected,select:v=>selected=v,data:{}})};
function find(n,p){if(n==null||typeof n==='boolean')return null;if(p(n))return n;if(Array.isArray(n)){for(const t of n){const hit=find(t,p);if(hit)return hit}return null}return typeof n==='object'?(find(n.props?.children,p)??find(n.props?.summary,p)):null}
let tree=show();
const map=find(tree,o=>o.type==='street-map'),sheet=find(tree,o=>o.type==='arrival-sheet');
assert.ok(tree.props.children.indexOf(map)<tree.props.children.indexOf(sheet));
assert.equal(map.props.height,262,'train map takes about one third of the viewport');
assert.ok(find(tree,o=>o.props?.accessibilityLabel==='Back to trains'));
assert.ok(find(sheet,o=>o.props?.list?.some(x=>x.t===2)));
map.props.focus.onPickStop(stops[1]);tree=show();
assert.equal(selected.index,1);
assert.equal(find(tree,o=>o.type==='street-map').props.focus.key,map.props.focus.key);
assert.equal(find(tree,o=>o.type==='street-map').props.height,map.props.height,'map height is stable on stop changes');
assert.ok(find(tree,o=>o.props?.list?.some(x=>x.t===5)));
find(tree,o=>o.type==='street-map').props.focus.onPickStop(stops[2]);tree=show();
assert.ok(find(tree,o=>o==='Last stop'));
assert.ok(find(tree,n=>n==='Selected station'));
assert.ok(find(tree,n=>n==='Tap a station'));
assert.equal(find(tree,n=>n==='Train estimate'),null,'no legend entry for a missing train marker');
selected={id:'1',d:0,index:0};
trainMarker={kind:'estimate',next:stops[1]};
tree=show();
assert.ok(find(tree,n=>n==='Train estimate'));
assert.equal(find(tree,n=>n.type==='vehicle-icon').props.source,'./map-icons/train-estimate.png');
assert.equal(find(tree,n=>n.type==='street-map').props.focus.vehicles[0].kind,'train');
mapsOn=true;tree=show();
assert.ok(find(tree,n=>n==='Train estimate'));
trainMarker={kind:'next',next:stops[1]};tree=show();
assert.ok(find(tree,n=>n==='Next reported stop'));
assert.ok(find(tree,n=>n.type==='native-map'));
assert.equal(find(tree,n=>n.type==='street-map'||n==='Diagram'||n.props?.accessibilityLabel==='Retry map'),null);
find(tree,n=>n.type==='native-map').props.onUnavailable();tree=show();
assert.ok(find(tree,n=>n.type==='street-map'));
assert.ok(find(tree,n=>n.props?.accessibilityLabel==='Retry map'));
find(tree,n=>n.props?.accessibilityLabel==='Retry map').props.onPress();
tree=show();assert.ok(find(tree,n=>n.type==='native-map'));
console.log('PASS: subway marker selection updates bottom arrivals without replacing the map or claiming boarding at the last stop.');

