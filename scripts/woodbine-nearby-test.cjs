const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{gunzipSync}=require('node:zlib');
const context=vm.createContext({
 gunzipSync,strFromU8:bytes=>Buffer.from(bytes).toString(),
 schedule:require('../src/schedule.json'),regionalSchedule:require('../src/regional-schedule.json'),packed:require('../src/bus-route-catalogue.json'),
});
function load(file,names){
 const code=fs.readFileSync('src/'+file,'utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
 return vm.runInContext('(function(){'+code+'\nreturn ({'+names+'})})()',context);
}
const router=load('router.js','decode64,setup,useDate,nearbySurface,vivaStops,searchViva');
Object.assign(context,router);
const cat=load('busRoutes.js','nearbyYrtStops,yrtStopRef,busDirectory,busDirectoryDirections');
const rows=load('nearbyBusRows.mjs','nearbyBusRows');
const {arrivalBoard}=load('arrivalBoard.js','arrivalBoard');
const {directionLabels}=load('directionPreview.js','directionLabels');
const point=[43.83165,-79.35336];
const data=router.useDate('20261223');
assert.equal(router.nearbySurface(point,data).length,0,'Old discovery reproduces the empty screenshot');
const getYrt=(p,limit,max)=>cat.nearbyYrtStops(p,limit,max,router.vivaStops(p,limit,max));
const near=router.nearbySurface(point,data,getYrt);
assert.ok(near.length>0&&near.every(s=>s.meters<=1500));
for(const code of ['3261','3263']){
 const stop=near.find(s=>s.code===code);
 assert.ok(stop,'Find both Woodbine/14th stops');
 assert.ok(stop.meters<50);
 const ref=cat.yrtStopRef(stop);
 assert.equal(ref.id,code);
 assert.equal(ref.labels['24'],'024');
 const now={minute:600,ms:1800000000000};
 const departures=rows.nearbyBusRows({stop,scheduled:[],predictions:[],labels:{},now,arrive:arrivalBoard});
 const woodbine=departures.find(r=>r.label==='024');
 assert.equal(woodbine.operator,'YRT');
 assert.equal(woodbine.stop.route,'yrt:24');
 assert.equal(woodbine.list.length,0,'Never invent ETA without source');
 const live=rows.nearbyBusRows({stop,scheduled:[],predictions:[{route:'yrt:24',trip:'demo',at:now.ms/1000+180}],labels:{'yrt:24':'024'},now,arrive:arrivalBoard,destination:()=>null});
 assert.equal(live.filter(r=>r.stop.route==='yrt:24').length,1,'No duplicate when live prediction arrives');
 assert.equal(live[0].list[0].minutes,3);
}
assert.ok(router.nearbySurface([43.7809,-79.415],data,getYrt).some(s=>s.agency==='TTC'));
assert.ok(router.nearbySurface([43.7809,-79.415],data,getYrt).some(s=>s.labels.some(l=>/blue/i.test(l))));
const choices=cat.busDirectoryDirections(cat.busDirectory().find(r=>r.agency==='TTC'&&r.route==='53')).map(directionLabels);
for(const [dest,number] of [['Staines','53A'],['Morningside','53B'],['Kennedy','53S'],['Finch Station','53']])
 assert.equal(choices.find(c=>c.dest===dest)?.number,number);
console.log('PASS: Woodbine/14th reproduces old empty result; new YRT 024 stops #3261/#3263, no/live ETA, Finch TTC/Viva, and published TTC 53 branch badges.');
