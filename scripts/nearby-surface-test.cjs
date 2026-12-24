const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),fflate=require('fflate');
const context={...fflate,schedule:require('../src/schedule.json'),regionalSchedule:require('../src/regional-schedule.json'),shapes:require('../src/rail-shapes.json')};
function load(path,exports){
 const source=fs.readFileSync(path,'utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
 return vm.runInNewContext(source+'\n'+exports,context);
}
const d=load('src/router.js','({useDate,nearbySurface,nearbyRadius,searchViva,dist,idx,scheduleAt,vivaDepartures,vivaLiveStop,vivaLiveTerminal,liveIDs,liveTerminal,covers})');
Object.assign(context,d);
const rail=load('src/rail.js','({railLines,railSelection,stationTitle,trainArrivals})');
const current=d.useDate('20261220');
const terminal=d.searchViva('9809')[0], point=Array.from(terminal.point);
assert.ok(rail.railLines(current).every(line=>rail.railSelection(line,point).meters>d.nearbyRadius),'Newmarket is outside the train radius');
const newmarket=d.nearbySurface(point,current);
assert.equal(newmarket[0].code,'9809');
assert.equal(newmarket[0].agency,'Viva');
assert.equal(newmarket[0].meters,0);
assert.ok(newmarket.every((s,i)=>s.meters<=1500&&(i===0||s.meters>=newmarket[i-1].meters)));
const finch=d.nearbySurface([43.7809,-79.415],current);
assert.ok(finch.some(s=>s.agency==='TTC')&&finch.some(s=>s.agency==='Viva'));
assert.ok(finch.filter(s=>s.agency==='TTC').every(s=>s.labels.every(l=>!['1','2','4','5','6'].includes(l))), 'Train platforms are not bus results');
assert.ok(finch.length>16,'The complete list is available beyond the first page');
assert.equal(new Set(finch.map(s=>s.key)).size,finch.length);
const fake={key:'viva:9876',code:'9876',name:'Updated Viva stop',meters:1,agency:'Viva'};
let calls=0;
const updated=d.nearbySurface(point,current,(gps,radius,max)=>{calls++;assert.equal(gps,point);assert.equal(radius,1500);assert.equal(max,Infinity);return [fake]});
assert.equal(calls,1);assert.equal(updated[0],fake);
for(const p of [null,[NaN,0],[0,0]])assert.equal(d.nearbySurface(p,current).length,0);
console.log('PASS: no-train Newmarket still shows Viva; Finch includes TTC + Viva; distances, all results, refreshed data, and empty cases checked.');

// Render the actual React screen with native components represented as DOM tags.
// Effects are not run: inject simulated GPS instead of requesting device location.
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {transformSync}=require('@babel/core');
const host=tag=>({children})=>React.createElement(tag,null,children);
const native={View:host('div'),Text:host('span'),Pressable:host('button'),ActivityIndicator:host('i'),TextInput:host('input'),useWindowDimensions:()=>({height:800}),Platform:{OS:'android'},StyleSheet:{create:x=>x,hairlineWidth:1}};
const compile=path=>transformSync(fs.readFileSync(path,'utf8'),{
 configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']
}).code;

const imports={react:React,'react-native':native,'expo-location':{},'react-native-svg':{},'./feeds':{},'./busRoutes':{yrtStopRef:()=>null,busFromArrival:()=>null},'./router':{...d,areas:{finch:[43.7809,-79.415]},toronto:()=>['20261220',720]},'./rail':rail,'./mapCamera':{},'./GoogleTrainMap':{googleTrainMapEnabled:()=>false}};
const screenModule=path=>{
 const mod={exports:{}};
 vm.runInNewContext(compile(path),{module:mod,exports:mod.exports,require:k=>{assert.ok(k in imports,k);return imports[k]}});
 return mod.exports;
};
imports['./arrivalBoard']=load('src/arrivalBoard.js','({arrivalBoard})');
imports['./nearbyBusRows.mjs']=load('src/nearbyBusRows.mjs','({nearbyBusRows})');
imports['./CompactArrivalRow']=screenModule('src/CompactArrivalRow.js');
imports['./feedCycle.mjs']=screenModule('src/feedCycle.mjs');
imports['./NearbyBusBoard']=screenModule('src/NearbyBusBoard.js');
Object.assign(context,rail);
imports['./railSearch']=load('src/railSearch.js','({findRail,railIndex,railDisplayStation})');
imports['./TripMap']=host('div');imports['./MapArrivalSheet']=host('div');
const mod=screenModule('src/RailScreen.js');
const screen=(coords,nearbyMode=true)=>renderToStaticMarkup(React.createElement(mod.default,{data:current,coords,nearbyMode,renderBusSave:row=>React.createElement('button',null,'Save bus at '+row.stop.code)}));
const html=screen(point);
assert.match(html,/No train stations within 1\.5 km/);
assert.match(html,/Nearby buses &amp; streetcars/);
assert.match(html,/Newmarket Terminal/i);
assert.match(html,/#9809/);
assert.match(html,/Save bus at 9809/);
assert.doesNotMatch(screen(null),/No (train|TTC|Viva)/);
assert.doesNotMatch(screen(point,false),/Nearby buses &amp; streetcars/);
assert.match(screen([43.7809,-79.415]),/Page 1/);
assert.match(html,/Blue[\s\S]*Viva/i);
assert.match(html,/No times/);
assert.match(html,/GO Bus schedules/);
assert.match(screen([43.7809,-79.415]),/TTC/);
console.log('PASS: Nearby shows TTC/Viva bus routes, fallback labels and official GO link even without nearby trains.');
