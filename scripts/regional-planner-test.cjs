const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),fflate=require('fflate');
const source=fs.readFileSync('src/router.js','utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
const e=vm.runInNewContext(source+'\n({useDate,getPlannerData,searchStops,plan,covers})',{
 ...fflate,schedule:require('../src/schedule.json'),regionalSchedule:require('../src/regional-schedule.json')
});
const day='20261218';
const legacy=e.useDate(day), f=e.getPlannerData(day);
assert.ok(f.avail.TTC && f.avail.Viva);
assert.equal(f.avail['GO Bus'],false);
assert.ok(Object.keys(f.routes).some(k=>k.startsWith('viva:')));
assert.ok(!Object.keys(legacy.routes).some(k=>k.startsWith('viva:')));
const find=(s,agency)=>e.searchStops(s,true,'',f).find(r=>r.agency===agency);
const a=find('Finch Station','TTC'),b=find('Richmond Hill Centre','Viva'),u=find('Union Station','TTC');
assert.ok(a&&b&&u,JSON.stringify({a,b,u}));
const modes=p=>p.legs.map(l=>f.routes[l.r][3]||'TTC');
assert.ok(e.plan(a.i,b.i,720,day,f).some(p=>modes(p).join()==='Viva'));
const multi=e.plan(u.i,b.i,720,day,f);
assert.ok(multi.some(p=>modes(p).includes('TTC')&&modes(p).includes('Viva')),JSON.stringify(multi.map(modes)));
assert.ok(multi.every(p=>p.legs.slice(1).every((l,j)=>l.dep >= p.legs[j].at+2)));
const after=e.getPlannerData('20261220');
assert.equal(after.avail.Viva,false);assert.equal(after.avail.TTC,true);
assert.ok(!e.searchStops('Richmond Hill Centre',true,'',after).some(r=>r.agency==='Viva'));
assert.equal(e.getPlannerData(day).avail.Viva,true);
console.log('PASS: Finch → Richmond Hill Centre, Union → Richmond Hill Centre via TTC + Viva, feed expiry, and TTC arrivals unaffected.');
