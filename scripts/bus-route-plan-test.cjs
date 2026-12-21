
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),fflate=require('fflate'),babel=require('@babel/core');
function load(path,read,ctx){
 let src=fs.readFileSync('src/'+path+'.js','utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
 return vm.runInNewContext(src+'\n'+read,ctx);
}
const scopes={...fflate,schedule:require('../src/schedule.json'),regionalSchedule:require('../src/regional-schedule.json')};
const r=load('router','({decode64,setup,useDate,getPlannerData,plan,searchStops,toronto})',scopes);
const g=load('busRoutes','({catalogue,ordered,clipRideShape,busRouteLayers,withLiveYrt,journeyKey})',{...fflate,...r,packed:require('../src/bus-route-catalogue.json')});
const cat=g.catalogue();
assert.ok(cat.ttc['97'].length>0&&cat.yrt['601'].length>1&&cat.yrt['99'].length>0&&cat.yrt['360'].length>0);
assert.ok(g.ordered(['a','b','c'],['a','c']));
assert.ok(!g.ordered(['a','b','c'],['c','a']));
const day='20261220',now=Date.parse('2026-12-20T18:00:00Z'),minute=780;
r.useDate(day);const base=r.getPlannerData(day);
assert.equal(base.avail.Viva,false);
const route=cat.yrt['601'].find(x=>x[2].includes('9774')&&x[2].includes('9769')&&x[2].indexOf('9774')<x[2].indexOf('9769'));
assert.ok(route,'public fixture should be Viva southbound');
const ids=route[2].slice(route[2].indexOf('9774'),route[2].indexOf('9769')+1);
const fixture={updated:now/1000,trips:[{r:'601',id:'fixture',updates:ids.map((id,i)=>[id,now/1000+300+i*90,now/1000+300+i*90])}]};
assert.strictEqual(g.withLiveYrt(base,{...fixture,updated:now/1000-121},day,minute,now),base,'stale snapshot rejected');
const wrong={...fixture,trips:[{...fixture.trips[0],updates:[...fixture.trips[0].updates].reverse()}]};
assert.strictEqual(g.withLiveYrt(base,wrong,day,minute,now),base,'wrong order rejected');
const graph=g.withLiveYrt(base,fixture,day,minute,now);
assert.equal(graph.hasLiveYrt,true);
const stop=id=>[cat.stops.get(id)[3]/1e5,cat.stops.get(id)[4]/1e5];
const opts=r.plan(stop('9774'),stop('9769'),minute,day,graph,true);
const opt=opts.find(x=>x.legs.some(l=>l.r==='viva:601'&&l.live));
assert.ok(opt,'route planner should find actual fixture bus');
const l=opt.legs.find(l=>l.r==='viva:601');
const layers=g.busRouteLayers(graph,l);
assert.equal(layers.approximate,false);
assert.ok(layers.selected.length>l.via.length&&layers.other.length>0,'full shape plus other direction');
assert.ok(layers.board&&layers.exit&&layers.boardName&&layers.exitName);
assert.ok(g.journeyKey(opt).includes('viva:601'));
for(const name of ['TransitApp','TripMap','TripSheetHandle'])babel.transformSync(fs.readFileSync('src/'+name+'.js','utf8'),{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx']});
const shape60=cat.ttc['60'].find(s=>cat.ttcStops.get(s[2].at(-1))?.[2]==='Finch Station'&&s[2].some(id=>cat.ttcStops.get(id)?.[2]==='Yonge St at Steeles Ave West South Side'));
assert.ok(shape60,'published TTC 60 toward Finch via southbound Yonge');
const ttcStops=shape60[2].map(id=>{const s=cat.ttcStops.get(id);return [id,s[1],s[2],s[3]/1e5,s[4]/1e5,'TTC']});
const board=ttcStops.findIndex(s=>s[2]==='Yonge St at Steeles Ave West South Side'),end=ttcStops.length-1;
const full=ttcStops.map((_,i)=>i),via=full.slice(board);
const display=g.busRouteLayers({stops:ttcStops},{r:'60',full,via,board:{i:board},arr:end});
assert.ok(display.selected.length>display.ridden.length,'near-Finch trip must not include route 60 west of Yonge');
assert.deepEqual(Array.from(display.ridden[0]),ttcStops[board].slice(3,5));
assert.deepEqual(Array.from(display.ridden.at(-1)),ttcStops[end].slice(3,5));
assert.ok(display.ridden.every(p=>p[1]>-79.43),'no unrelated westbound stretch in trip map');
const nb=cat.yrt['601'].find(x=>x[2].includes('9770')&&x[2].indexOf('9773')>x[2].indexOf('9770'));
assert.ok(nb,'northbound Viva from Steeles to Centre is in the catalogue');
const nbIds=nb[2].slice(nb[2].indexOf('9770'),nb[2].indexOf('9773')+1);
const northbound={updated:now/1000,trips:[{r:'601',id:'steeles-direct',updates:nbIds.map((id,i)=>[id,now/1000+360+i*105,now/1000+360+i*105])}]};
const centerpoint=g.withLiveYrt(base,northbound,day,minute,now);
const start=r.searchStops('Steeles Ave West at Yonge St Centerpoint Mall',true,'',centerpoint).find(x=>x.agency==='TTC');
const finish=centerpoint.stops.findIndex(x=>x[0]==='yrt:9773'||x[0]==='viva:9773');
assert.ok(start&&finish>=0);
const direct=r.plan(start.i,finish,minute,day,centerpoint,true).find(o=>o.legs.length===1&&o.legs[0].r==='viva:601');
assert.ok(direct&&direct.firstWalk>0&&direct.firstWalk<=6,'named Centerpoint origin must allow walking directly to Viva blue');
console.log('PASS: live-only Viva fixture routes correctly with expired timetable, stale/reversed data rejected, full official shapes and alternate directions, and native JSX compiles.');
if(process.argv.includes('--online')){
 const feed=load('feeds','({yrtTripFeed})',{...fflate,fetch,AbortController,setTimeout,clearTimeout});
 (async()=>{
  const data=await feed.yrtTripFeed();const tick=Date.now(),[d,t]=r.toronto(new Date(tick));r.useDate(d);
  const live=g.withLiveYrt(r.getPlannerData(d),data,d,t,tick);
  const rides=r.plan(stop('9774'),stop('9769'),t,d,live,true);
  console.log('Live public YRT trips:',data.trips.length,'compatible active timetable patterns:',live.patterns.filter(p=>p[4]==='yrt-live').length);
  console.log('Current trip options between two public test stops:',rides.slice(0,4).map(p=>p.legs.map(l=>[l.r,l.live]).join('+')).join(' | '));
  assert.ok(live.hasLiveYrt,'official live catalogue must create a compatible graph');
 })().catch(e=>{console.error(e.message);process.exitCode=1});
}
