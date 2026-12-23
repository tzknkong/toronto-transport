
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),z=require('fflate'),React=require('react');
const {transformSync}=require('@babel/core');
const scope={...z,schedule:require('../src/schedule.json'),regionalSchedule:require('../src/regional-schedule.json'),packed:require('../src/bus-route-catalogue.json'),Date,fetch,AbortController,clearTimeout,setTimeout};
function load(file,exports,ctx=scope){
 const s=fs.readFileSync('src/'+file,'utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export (default )?/gm,'');
 return vm.runInNewContext(transformSync(s,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx']}).code+'\n'+exports,{...ctx});
}
const router=load('router.js','({setup,decode64,useDate,getPlannerData,plan,searchStops,toronto,terminalName,scheduleAt,covers,vivaDepartures,dist})');
const route=load('busRoutes.js','({busRouteLayers,busFromArrival,busLiveID,busTripFits,mapBusStops,busDirectory,filterBusDirectory,busDirectoryDirections,directoryTerminalCandidates})',{...scope,...router});
const store=load('savedBuses.mjs','({saveBusRecord,savedBusMap,readSavedBuses,savedBusKey,changeSavedBuses})');
const arrive=load('arrivalBoard.js','arrivalBoard'),detail=load('busDetail.js','({agencyOf,rawBusID,routeStopID,stopKeyOf,stopOf,stopIDOf,reboard,sameDirection,busArrivals,chooseDirectoryArrival,busStopEstimates,routeStopEstimates,routeBuses,otherBranchArrivals})',{...scope,...router,...store,...route,arrivalBoard:arrive});
const feeds=load('feeds.js','({busStopPredictions,busPositions})');
const allSurface=route.busDirectory();
assert.ok(allSurface.length>100);
assert.ok(allSurface.some(x=>x.agency==='TTC'&&x.type==='Bus'&&x.route==='93'));
assert.ok(allSurface.some(x=>x.agency==='TTC'&&x.type==='Streetcar'&&x.route==='501'));
assert.ok(allSurface.some(x=>x.agency==='Viva'&&x.route==='Blue'));
const directoryItem=allSurface.find(x=>x.agency==='TTC'&&x.route==='93');
const terminalMs=Date.parse('2026-12-22T04:07:00Z');
const terminalData=router.useDate('20261221');
for(const code of ['20','24']){
 const item=allSurface.find(x=>x.agency==='TTC'&&x.route===code);
 const terminals=route.directoryTerminalCandidates(item).map(m=>{
  assert.equal(m.leg.board.i,m.leg.full[0],'All bus departure must originate at first stop');
  const record=store.saveBusRecord(m.graph,m.leg,m.name,m.terminal);
  assert.equal(record.board,0);
  return {record,focus:store.savedBusMap(record,route.busRouteLayers,()=> '#174e9e'),distance:0};
 });
 const next=detail.chooseDirectoryArrival(terminals,(c,h)=>detail.busArrivals(c.record,c.focus,null,terminalMs,terminalData,h));
 assert.ok(next.times.length,'terminal departure for active route '+code);
 assert.equal(next.chosen.record.board,0);
 if(code==='24')assert.ok(!next.chosen.record.terminal.includes('Consumers Rd'),'regular terminal not daytime branch');
}
router.useDate('20261218');
assert.ok(!allSurface.some(x=>/GO Bus/.test(x.agency)));
for (const q of ['2','002','YRT 2','002 YRT']){
 const hits=route.filterBusDirectory(allSurface,q);
 assert.equal(hits[0]?.route,'002',q+' ranks YRT 002 above numeric prefix matches');
 assert.equal(hits[0]?.agency,'YRT');
 assert.ok(route.busDirectoryDirections(hits[0]).some(x=>x.leg.full.length>2),'YRT 002 opens its route');
}
assert.ok(route.filterBusDirectory(allSurface,'2').some(x=>x.route==='20'),'numeric prefixes still work');
assert.ok(route.filterBusDirectory(allSurface,'501 streetcar').some(x=>x.route==='501'),'streetcar searches still work');
const car=route.filterBusDirectory(allSurface,'501 streetcar').find(x=>x.route==='501');
assert.ok(car&&route.busDirectoryDirections(car).length>0,'directory opens the published streetcar directions');
const viva=route.filterBusDirectory(allSurface,'viva blue').find(x=>x.route==='Blue');
assert.ok(viva&&route.busDirectoryDirections(viva).some(x=>x.leg.full.length>2));
const ms=Date.parse('2026-12-18T18:00:00Z');
router.useDate('20261218');
const chosen=route.busFromArrival('Viva','601',['9774'],null,'FINCH TERMINAL')??route.busFromArrival('Viva','601',['9774'],{id:'9774',stopIDs:['9769']});
assert.ok(chosen,'Viva stop arrival route opens full shape');
const record=store.saveBusRecord(chosen.graph,chosen.leg,chosen.name,chosen.terminal);
const focus=store.savedBusMap(record,route.busRouteLayers,()=> '#087cba');
assert.equal(route.busLiveID(['8140','8140','St Clair Ave East at Denvale Rd',43.70617,-79.30884,'TTC'],'TTC')==='8140',false,'raw TTC ID cannot be reused blindly');
assert.ok(focus.stopRows.length>20);
assert.ok(focus.stopRows.every(x=>x[2]));
const stop2=focus.stopRows.filter((s,i)=>i>1&&i<focus.stopRows.length-2&&s[0]!==record.stops[record.board][0])[0];
const next=detail.reboard(record,focus,stop2);
assert.ok(next&&next.key!==record.key);
const id=detail.stopIDOf(next),raw=s=>s[0].replace(/^(viva|yrt):/,'');
const i=focus.stopRows.findIndex(s=>raw(s)===id), future=focus.stopRows.slice(i+1).map(raw);
const eta={route:'601',id,at:ms/1000+180,trip:'test-bus',stopIDs:future,next:future.map((s,j)=>[s,ms/1000+245+j*55])};
const opposite={...eta,trip:'wrong',at:ms/1000+60,direction:String(1-Number(focus.direction))};
const otherStop={...eta,trip:'wrongStop',at:ms/1000+60,id:'XXXX'};
const result={updated:ms/1000,rows:[opposite,otherStop,eta]};
assert.ok(detail.sameDirection(eta,next,focus));
assert.ok(!detail.sameDirection(opposite,next,focus));
assert.equal(detail.busArrivals(next,focus,result,ms,null)[0].minutes,3);
assert.equal(detail.busStopEstimates(next,focus,result,ms).get(i+1),ms+245000);
assert.equal(detail.busStopEstimates(next,focus,{...result,updated:ms/1000-151},ms).size,0);
assert.equal(detail.busStopEstimates(next,focus,{...result,rows:[opposite,otherStop]},ms).size,0);
const upstreamIndex=i-1,upstreamId=raw(focus.stopRows[upstreamIndex]),upcoming=focus.stopRows.slice(i).map(raw);
const upstream={route:'601',id:upstreamId,at:ms/1000+90,trip:'earlier-stop-bus',stopIDs:upcoming,next:upcoming.map((s,j)=>[s,ms/1000+180+j*65])};
const both={...result,rows:[...result.rows,upstream,{...upstream,at:ms/1000+1,direction:String(1-Number(focus.direction))}]};
const all=detail.routeStopEstimates(next,focus,both,ms,null);
assert.equal(all.get(upstreamIndex).at,ms+90000,'previous stop has its own next bus');
assert.equal(all.get(i).at,ms+180000,'selected stop has its own next bus');
assert.equal(all.get(i+1).at,ms+245000,'valid downstream ETA preserved');
const otherSelection=detail.reboard(record,focus,focus.stopRows[i+1]);
const same=detail.routeStopEstimates(otherSelection,focus,both,ms,null);
assert.deepEqual(Array.from(same),Array.from(all),'selection must not change any ETA');
const expired=Date.parse('2026-12-20T18:00:00Z');
assert.equal(detail.routeStopEstimates(next,focus,both,expired,null).size,0,'expired timetable and stale feed do not fabricate times');
const positions={updated:ms/1000,rows:[{id:'actual',trip:'test-bus',route:'601',point:focus.selected[8],time:ms/1000},
 {id:'wrong',trip:'wrong',route:'601',point:focus.selected[8],time:ms/1000},
 {id:'stale',trip:'test-bus',route:'601',point:focus.selected[8],time:ms/1000-300}]};
assert.equal(detail.routeBuses(next,focus,positions,result,ms).map(x=>x.id).join(','),'actual');
assert.equal(detail.routeBuses(next,focus,{...positions,trips:[{id:'test-bus',route:'601',stops:future}]},null,ms)[0].id,'actual');
assert.equal(store.readSavedBuses(JSON.stringify([next]))[0].stops[next.board][2],stop2[2]);
const past=Date.parse('2026-12-20T18:00:00Z');
assert.equal(detail.busArrivals(next,focus,result,past,null).length,0,'stale live and expired static data cannot show');
const screenState=[];
let slot=0,save,mapsOn=false,queried;
const ctx={FavoriteStar:'favorite-star',...detail,...scope,React,Image:'vehicle-icon',require:v=>v,View:'view',Text:'text',Pressable:'button',StyleSheet:{create:x=>x},TripMap:'diagram',GoogleBusMap:'google',MapArrivalSheet:'arrivals-sheet',googleBusMapEnabled:()=>mapsOn,
 useEffect(){},memo:f=>f,useRef:v=>({current:v}),useCallback:f=>f,useMemo:f=>f(),useState(v){let k=slot++;if(!(k in screenState))screenState[k]=typeof v==='function'?v():v;return [screenState[k],x=>screenState[k]=typeof x==='function'?x(screenState[k]):x]},
 useBusBoards:records=>{queried=Array.from(records,detail.stopIDOf).join('|');return {ms,YRT:{board:result,positions}}}};
const directoryRows=load('TransitApp.js','SurfaceDirectoryRows',{...ctx,...router,...route,...store,
 CompactArrivalRow:'directory-arrival-row',routeColor:()=> '#174e9e',createVivaRefresh:()=>()=>Promise.resolve(),AsyncStorage:{},
 useBusBoards:records=>({ms,TTC:{board:null},YRT:{board:null}}),
 busArrivals:()=>[{minutes:5,live:true},{minutes:12,live:false}],
});
const directoryView=directoryRows({rows:[directoryItem],data:null,openRoute:()=>{}});
const directoryResult=directoryView.props.children[1][0];
assert.equal(directoryResult.props.route,'93');
assert.match(directoryResult.props.destination,/^To /);
assert.match(directoryResult.props.stop,/^From /);
assert.equal(directoryResult.props.times.length,2);
assert.equal(directoryResult.props.tag,'Live + sched.');
const Page=load('BusPage.js','BusPage',ctx);
const render=()=>{slot=0;return Page({record,focus,savedBuses:[],onSave:r=>{save=r}})};
function find(t,p){if(t==null||typeof t==='boolean')return null;if(p(t))return t;if(Array.isArray(t)){for(const n of t){const v=find(n,p);if(v)return v}return null}
 return typeof t==='object'?(find(t.props?.children,p)??find(t.props?.summary,p)):null}
let ui=render();
const mapBefore=find(ui,n=>n.type==='diagram');
const sheetBefore=find(ui,n=>n.type==='arrivals-sheet');
assert.ok(mapBefore&&sheetBefore&&!sheetBefore.props.expanded);
assert.ok(find(ui,n=>n.props?.children==='All stops'),'a preview timeline is visible without opening a second screen');
assert.ok(ui.props.children.indexOf(mapBefore)<ui.props.children.indexOf(sheetBefore),'arrivals below the map');
const initialQuery=queried;
mapBefore.props.focus.onPickStop(stop2);ui=render();
assert.equal(queried,initialQuery,'selecting a stop keeps the feed scope and camera stable');
assert.equal(find(ui,n=>n.type==='diagram').props.height,mapBefore.props.height);
assert.equal(find(ui,n=>n.type==='diagram').props.focus.listCamera,null,'marker selection does not force a zoom');
find(ui,n=>n.props?.accessibilityLabel==='Select stop '+stop2[2]).props.onPick(stop2);ui=render();
const request=find(ui,n=>n.type==='diagram').props.focus.listCamera;
assert.deepEqual(Array.from(request.point),Array.from(stop2.slice(3,5)));
ui=render();assert.strictEqual(find(ui,n=>n.type==='diagram').props.focus.listCamera,request,'ordinary render does not request a new camera');
find(ui,n=>n.props?.accessibilityLabel==='Select stop '+stop2[2]).props.onPick(stop2);ui=render();
assert.notEqual(find(ui,n=>n.type==='diagram').props.focus.listCamera,request,'same stop retap re-centers');
assert.ok(find(ui,n=>n.type==='diagram').props.focus.vehicles.length);
assert.equal(find(ui,n=>n.type==='vehicle-icon').props.source,'./map-icons/bus.png');
assert.ok(find(ui,n=>typeof n.props?.eta==='string'&&n.props.eta.length>0),'downstream ETA appears on a route row');
find(ui,n=>n.props?.accessibilityLabel==='Save bus at this stop').props.onPress();
assert.equal(detail.stopIDOf(save),id);
assert.equal(detail.busArrivals(save,focus,result,ms,null)[0].minutes,3);
find(ui,n=>n.type==='arrivals-sheet').props.onChange(true);ui=render();
assert.ok(find(ui,n=>n.props?.accessibilityLabel==='Select stop '+stop2[2]));
if(focus.stopRows.length>24){
 const last=focus.stopRows[24][2];
 assert.equal(find(ui,n=>n.props?.accessibilityLabel==='Select stop '+last),null);
 const more=find(ui,n=>n.props?.onPress&&typeof n.props.children?.props?.children?.[0]==='string'&&n.props.children.props.children[0].startsWith('Show more stops'));
 assert.ok(more);more.props.onPress();ui=render();
 assert.ok(find(ui,n=>n.props?.accessibilityLabel==='Select stop '+last));
}
const stops=route.mapBusStops([43.7809,-79.4150],1000,100);
assert.ok(stops.some(s=>s.agency==='TTC')&&stops.some(s=>s.agency==='Viva'),'public Finch map has both TTC and Viva dots');
const busStopModule=load('MapStopSheet.js','({mapStopRows})',{...scope,...router,...route,React,StyleSheet:{create:x=>x}});
assert.ok(busStopModule.mapStopRows({key:'yrt:9774',agency:'Viva',id:'9774',point:[43.84,-79.43]},null,ms,null).length===0);
mapsOn=true;screenState.length=0;ui=render();
assert.ok(find(ui,n=>n.type==='google'));
assert.equal(find(ui,n=>n==='Route diagram'||n==='Retry map'||n.type==='diagram'),null);
find(ui,n=>n.type==='google').props.onUnavailable();ui=render();
assert.ok(find(ui,n=>n.type==='diagram'));
assert.equal(find(ui,n=>n.type==='google'),null);
assert.ok(find(ui,n=>typeof n==='string'&&n.includes('Google Maps did not load')));
find(ui,n=>n.props?.onPress&&n.props.children?.props?.children==='Retry map').props.onPress();
ui=render();assert.ok(find(ui,n=>n.type==='google'));

const yrtTwo=route.busFromArrival('YRT','2',['9770'],null,null,true);
const middlefield=yrtTwo.find(x=>x.terminal.includes('Middlefield'));
const cornell=yrtTwo.find(x=>x.terminal.includes('Cornell'));
assert.ok(middlefield&&cornell);
const mf=store.saveBusRecord(middlefield.graph,middlefield.leg,middlefield.name,middlefield.terminal);
const mfFocus=store.savedBusMap(mf,route.busRouteLayers,()=> '#174e9e');
const co=store.saveBusRecord(cornell.graph,cornell.leg,cornell.name,cornell.terminal);
const coFocus=store.savedBusMap(co,route.busRouteLayers,()=> '#174e9e');
const depart={route:'2',id:'9770',at:ms/1000+9*60,stopIDs:co.stops.slice(co.board+1).map(s=>detail.routeStopID(s,co))};
const twoBoard={updated:ms/1000,rows:[depart]};
assert.equal(detail.busArrivals(mf,mfFocus,twoBoard,ms,null).length,0,'do not mix Cornell departures with Middlefield');
assert.equal(detail.busArrivals(co,coFocus,twoBoard,ms,null)[0].minutes,9);
const alternate=detail.otherBranchArrivals(mf,mfFocus,twoBoard,ms);
assert.equal(alternate.length,1);
assert.match(alternate[0].terminal,/Cornell Bus Terminal/i);
assert.equal(alternate[0].minutes,9);
assert.equal(detail.otherBranchArrivals(mf,mfFocus,{...twoBoard,updated:ms/1000-151},ms).length,0);
assert.equal(detail.otherBranchArrivals(mf,mfFocus,{...twoBoard,rows:[{...depart,direction:1}]},ms).length,0);
assert.equal(detail.otherBranchArrivals(mf,mfFocus,{...twoBoard,rows:[{...depart,stopIDs:depart.stopIDs.slice(0,-1)}]},ms).length,0);

const fixtureStop={key:'yrt:9774',agency:'Viva',id:'9774',code:'9774',name:'Public test stop',point:record.stops[record.board].slice(3,5)};
const fixtureBoard={updated:ms/1000,rows:[{id:'9774',route:'601',trip:'direct-save',at:ms/1000+120}]};
const stopSheet=load('MapStopSheet.js','MapStopSheet',{...ctx,...router,...route,...detail,...store,ArrivalTimes:'arrival-times',
 busFromArrival:()=>chosen,useBusBoards:()=>({ms,YRT:{board:fixtureBoard}})});
slot=0;screenState.length=0;let directSave;
let sheet=stopSheet({stop:fixtureStop,savedBuses:[],onSave:r=>{directSave=r}});
let quick=find(sheet,n=>n.props?.accessibilityLabel?.startsWith('Save Viva Blue to '));
assert.ok(quick,'a resolved route at a map-selected stop has a direct save button');
quick.props.onPress();
assert.equal(detail.stopIDOf(directSave),fixtureStop.id);
assert.equal(directSave.terminal,record.terminal);
assert.deepEqual(Array.from(store.readSavedBuses(JSON.stringify([next,directSave])),r=>detail.stopIDOf(r)),[id,fixtureStop.id]);
const repeats={...focus,stopRows:[...focus.stopRows.slice(0,2),stop2,...focus.stopRows.slice(3,-1),[...stop2],focus.stopRows.at(-1)]};
const repeated=detail.reboard(record,repeats,repeats.stopRows.at(-2));
assert.equal(repeated.board,repeats.stopRows.length-2,'pin selects the actual stop row rather than its first repeated occurrence');
assert.equal(detail.reboard(record,focus,focus.stopRows.at(-1)),null,'there is no boarding in this direction at its terminal');
console.log('PASS: bus detail stop list, timetable expiry, exact directions, GPS markers, saved-stop countdown and persistence.');
if(process.argv.includes('--online')){
 (async()=>{
  for(const agency of ['TTC','YRT']){
   const p=await feeds.busPositions(agency),ids=agency==='YRT'?['9774','9769','9809']:JSON.parse(z.strFromU8(z.gunzipSync(Buffer.from(scope.packed,'base64'))))[8].map(s=>s[0]);
   const board=await feeds.busStopPredictions(agency,ids);
   assert.ok(p.rows.length&&p.trips.length,'live position and trip join');
   console.log(agency+': '+p.rows.length+' fresh GPS positions; '+p.trips.length+' trips linked; '+board.rows.length+' predictions at public test stops.');
   {
    let tested=0,shown=0,withBus=0;
    for(const r of board.rows.slice(0,600)){
     const c=route.busFromArrival(agency==='TTC'?'TTC':'Viva',r.route,[r.id],r);
     if(!c)continue;
     const rec=store.saveBusRecord(c.graph,c.leg,c.name,c.terminal),f=rec&&store.savedBusMap(rec,route.busRouteLayers,()=> '#114422');
     if(!f)continue;
     tested++;
     if(detail.busArrivals(rec,f,board,Date.now(),null).length)shown++;
     if(detail.routeBuses(rec,f,p,board,Date.now()).length)withBus++;
    }
    console.log(agency+' detail resolved '+tested+' public predictions; '+shown+' display exact-direction arrival times; '+withBus+' have at least one matched actual bus location.');
   }
  }
 })().catch(e=>{console.error(e);process.exitCode=1})
}

