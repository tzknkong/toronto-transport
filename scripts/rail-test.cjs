const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),fflate=require('fflate');
const context={...fflate,schedule:require('../src/schedule.json'),shapes:require('../src/rail-shapes.json'),fetch,AbortController,setTimeout,clearTimeout,console};
function load(name,expressions){
 const code=fs.readFileSync('src/'+name+'.js','utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
 return vm.runInNewContext(code+'\n'+expressions,{...context});
}
const router=load('router','({useDate,toronto,idx,dist,scheduleAt})');
Object.assign(context,router);
const rail=load('rail','({railLines,railSelection,tripForDirection,trainArrivals,trainLocation,railPoint,stationTitle})');
const feeds=load('feeds','({railFeed})');
(async()=>{
 const lines=rail.railLines(router.useDate('20261217'));
 assert.equal(lines.map(x=>x.id).join(','),'1,2,4,5,6');
 const l=lines[0],find=(coord)=>lines.filter(x=>rail.railSelection(x,coord).meters<=1500).map(x=>x.id);
 assert.deepEqual(Array.from(find([43.7809,-79.4150])),['1']);
 assert.deepEqual(Array.from(find([0,0])),[]);
 assert.ok(lines.every(x=>x.shape.length>=4&&x.directions.length===2));
 const now=1797498000,dir=l.directions[0], k=4;
 const trip={route:l.id,stops:dir.stops.slice(k-2,k+2).map((s,j)=>({id:s[0],at:now+(j-1)*120-20}))};
 assert.ok(rail.tripForDirection(l,trip,0));
 const marker=rail.trainLocation(dir,trip,now);
 assert.equal(marker.kind,'estimate');
 assert.ok(rail.railPoint(l.shape,marker).every(Number.isFinite));
 const next=rail.trainLocation(dir,{...trip,stops:trip.stops.slice(2)},now);
 assert.equal(next.kind,'next-stop');
 assert.equal(rail.trainLocation(dir,null,now),null);
 const [date,t]=router.toronto(new Date(now*1000));
 assert.equal(rail.trainArrivals(l,0,k,{trips:[trip]},date,t,now)[0].live,true);
 const live=await feeds.railFeed();
 assert.ok(Math.abs(Date.now()/1000-live.updated)<180);
 assert.ok(live.trips.length>0);
 const resolved=live.trips.filter(t=>lines.some(l=>l.directions.some((_,d)=>rail.tripForDirection(l,t,d))));
 assert.ok(resolved.length>0);
 console.log('PASS: all 5 lines; GPS radius; route directions; train estimate and missing-data fallbacks; '+live.trips.length+' official live updates, '+resolved.length+' matched to map routes.');
})().catch(e=>{console.error(e);process.exitCode=1});

