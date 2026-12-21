const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),fflate=require('fflate');
const run=(name,append,ctx)=>vm.runInNewContext(fs.readFileSync('src/'+name+'.js','utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'')+'\n'+append,ctx);
const e=run('router','({decode64,useDate,getPlannerData,searchStops,plan})',{...fflate,schedule:require('../src/schedule.json'),regionalSchedule:require('../src/regional-schedule.json')});
const m=run('streetMap','({project,addressMatches,cameraFit,streetGeometry,mapZoom,viewWorld})',{...fflate,decode64:e.decode64,packed:require('../src/street-pack.json')});
const point=m.addressMatches('7817 Yonge St',[43.815,-79.43])[0];
assert.ok(point&&point.estimate&&point.name==='7817 Yonge Street');
assert.ok(point.point[0]>43.80&&point.point[0]<43.84&&point.point[1]<-79.40&&point.point[1]>-79.45);
assert.equal(m.addressMatches('7817 Fake Street').length,0);
const nearNorthYork=[43.77,-79.41];
for(const q of ['18 hol','  18   hol  ','18 holmes av','18 holmes ave, toronto','18 holmes avenue, north york']){
 const row=m.addressMatches(q,nearNorthYork).find(r=>r.name==='18 Holmes Avenue');
 assert.ok(row&&row.agency==='City of Toronto'&&row.estimate,'missing full address suggestion: '+q);
}
assert.equal(m.addressMatches('18 holmes ave, markham',nearNorthYork).some(r=>r.agency==='City of Toronto'),false);
assert.equal(m.addressMatches('18 holmes dr',nearNorthYork).some(r=>r.name==='18 Holmes Avenue'),false);

const day='20261218';e.useDate(day);const f=e.getPlannerData(day);
const from=e.searchStops('Yonge Steeles',true,'',f).find(x=>x.agency==='Viva');
assert.ok(from);
const trip=e.plan(from.i,point.point,720,day,f).find(x=>x.legs.some(l=>l.r.startsWith('viva:')));
assert.ok(trip&&trip.legs[0].via.length>=2);
assert.equal(trip.legs[0].via[0],trip.legs[0].board.i);
assert.equal(trip.legs[0].via.at(-1),trip.legs[0].arr);
const coords=[f.stops[from.i].slice(3,5),point.point,...trip.legs.flatMap(l=>l.via.map(i=>f.stops[i].slice(3,5)))];
const camera=m.cameraFit(coords,390,470);
assert.ok(m.mapZoom(camera,1.65).mpp<camera.mpp);
const map=m.streetGeometry(m.viewWorld(camera,390,470),camera.mpp);
assert.ok(map.paths.some(x=>x.length>100));
assert.ok(map.screen(m.project(point.point)).every(Number.isFinite));
console.log('PASS: local street-address range, nearby stopping point, Viva itinerary waypoints, zoom and offline streets.');
