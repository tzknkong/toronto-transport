const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),fflate=require('fflate');
const code=fs.readFileSync('src/router.js','utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
const e=vm.runInNewContext(code+'\n({useDate,getPlannerData,neighbors,vivaStops,searchViva,vivaDepartures})',{
 ...fflate,schedule:require('../src/schedule.json'),regionalSchedule:require('../src/regional-schedule.json')
});
const stop=e.searchViva('9809')[0];
assert.match(stop.name,/newmarket terminal/i);
const data=e.useDate('20261218'),near=e.vivaStops(stop.point,1500,8);
assert.equal(e.neighbors(['','','',...stop.point],1100,data).length,0,'Reproduces old TTC-only result');
assert.equal(near[0].code,'9809');
assert.equal(near[0].meters,0);
assert.ok(near.every((s,i)=>i===0||s.meters>=near[i-1].meters));
assert.ok(e.vivaDepartures(stop,720,'20261218').some(r=>r.scheduled.length>0&&r.terminal&&r.label));
assert.equal(e.vivaDepartures({...stop,point:[stop.point[0]+0.02,stop.point[1]]},720,'20261218'),null);
assert.equal(e.vivaDepartures({...stop,key:'viva:99999'},720,'20261218'),null);
assert.equal(e.getPlannerData('20261220').avail.Viva,false);
assert.equal(e.vivaDepartures(stop,720,'20261220'),null,'Never displays stale times');
assert.equal(e.vivaStops(stop.point,1500,8)[0].code,'9809','Still discovers the stop when the schedule expires');
assert.equal(e.vivaStops([43.6453,-79.3806],1500).length,0);
assert.equal(e.vivaStops([NaN,-79.38],1500).length,0);
console.log('PASS: GPS sample at Newmarket Terminal finds Viva stop #9809 where no TTC stop exists, plus exact lookup and stale timetable rejection.');
