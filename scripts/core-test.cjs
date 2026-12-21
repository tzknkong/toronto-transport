const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const fflate=require('fflate');
const host={...fflate,schedule:require('../src/schedule.json'),fetch,AbortController,setTimeout,clearTimeout,console};
function load(name,next){
 let js=fs.readFileSync('src/'+name+'.js','utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
 return vm.runInNewContext(js+'\n'+next,{...host});
}
const engine=load('router','({useDate,plan,covers,scheduleAt,searchStops,liveIDs,liveTerminal,toronto,dist})');
let d=engine.useDate('20261216');
assert.equal(engine.toronto(new Date('2026-12-16T05:00:00Z'))[1],0);
const a=engine.searchStops('Finch Station',true)[0],b=engine.searchStops('Union Station',true)[0];
assert.ok(a&&b);
assert.ok(engine.plan(a.i,b.i,720,'20261216').some(x=>x.rides===1&&x.legs[0].r==='1'&&x.t-x.now<45));
const stop=d.stops.findIndex(s=>s[1]==='14689');
assert.ok(engine.scheduleAt(stop,720,'20261216').some(x=>x.scheduled.length===3&&x.terminal));
const surface=host.schedule?JSON.parse(fflate.strFromU8(fflate.gunzipSync(Buffer.from(host.schedule,'base64'))))[0]:null;
const pat=surface.patterns.find(x=>x[0]==='97'&&x[2].length>4);
const ids=pat[2].map(i=>surface.stops[i%16384][0]);
const terminal={id:ids[0],route:pat[0],terminalID:ids.at(-1),stopIDs:ids.slice(1)};
assert.equal(engine.liveTerminal(terminal).verified,true);
assert.equal(engine.liveTerminal({...terminal,terminalID:ids[1],stopIDs:ids.slice(1,2)}).verified,false);
assert.notEqual(engine.liveTerminal({...terminal,terminalID:ids[3],stopIDs:ids.slice(1,4),relationship:2}).planned,true);
assert.ok(engine.liveIDs(d.stops[stop]).length);
assert.equal(engine.covers(engine.useDate('20270103'),'20270103'),false);
const feeds=load('feeds','({stopBoard,roadBoard})');
(async()=>{
 const [arr,roads]=await Promise.all([feeds.stopBoard(['9534','24','4159','2708','5939','4997','2349','1656']),feeds.roadBoard()]);
 assert.ok(arr.updated>0);assert.ok(Array.isArray(arr.rows));assert.ok(arr.rows.every(r=>r.terminalID&&Array.isArray(r.next)));assert.ok(Array.isArray(roads));
 assert.ok(roads.every(x=>Number.isFinite(x[0])&&Number.isFinite(x[1])));
 console.log('PASS: current rail routing, exact scheduled times, stop-code mapping, expiry, live TTC '+arr.rows.length+' predictions, live city '+roads.length+' restrictions.');
})().catch(e=>{console.error(e);process.exitCode=1});
