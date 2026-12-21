import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {backAction} from '../src/backNavigation.mjs';
import {nearbyBusRows} from '../src/nearbyBusRows.mjs';
const base={tab:'near',arrivalMode:'rail'};
const cases=[
 [{},null],[{nearbyMode:true},'nearby'],[{selectedRail:{id:'2'},nearbyMode:true},'line'],
 [{arrivalMode:'surface'},'surface'],[{arrivalMode:'surface',vivaArrival:true,surfaceFromNearby:true},'surface'],
 [{arrivalMode:'surface',vivaArrival:true},'viva'],[{arrivalMode:'surface',searching:true},'search'],
 [{arrivalMode:'surface',ride:true,searching:true},'ride'],[{tab:'plan',showPick:'from',details:true},'picker'],
 [{tab:'plan',vivaPin:true},'pin'],[{tab:'plan',details:true},'steps'],[{tab:'plan'},'tab'],[{tab:'saved'},'tab']
];
for(const [change,wanted] of cases)assert.equal(backAction({...base,...change}),wanted,JSON.stringify(change));
const arrive=vm.runInNewContext(fs.readFileSync('src/arrivalBoard.js','utf8').replace('export function','function')+'\narrivalBoard');
const now={ms:10000000,minute:720},stop={key:'ttc:1',labels:['97'],agency:'TTC'};
const trip=(id,delay,terminal,verified=true)=>({trip:id,route:'97',at:now.ms/1000+delay,dest:{name:terminal,verified}});
const mk=(over={})=>nearbyBusRows({stop,scheduled:[{route:'97',terminal:'Finch',scheduled:[721,725,736,742]}],
 predictions:[trip('a',120,'Finch'),trip('b',180,'Finch'),trip('c',60,'Davisville'),trip('d',-30,'Stale'),trip('e',90,'Finch',false)],
 labels:{97:'97'},now,arrive,destination:x=>x.dest,...over});
const results=mk();
const finch=results.find(x=>x.terminal==='Finch'&&!x.reported);
assert.deepEqual(Array.from(finch.list,x=>[x.minutes,x.live]),[[2,true],[3,true],[16,false]]);
assert.equal(finch.stop.route,'97');
assert.equal(results.find(x=>x.reported).list[0].minutes,2);
assert.equal(results.find(x=>x.terminal==='Davisville').list[0].minutes,1);
assert.ok(!results.some(x=>x.terminal==='Stale'));
const scheduled=mk({predictions:[]});assert.equal(scheduled[0].list.length,3);assert.equal(scheduled[0].list[0].live,false);
const unavailable=mk({stop:{...stop,agency:'Viva',labels:['Viva Blue']},scheduled:[],predictions:[]});
assert.equal(unavailable[0].list.length,0);assert.equal(unavailable[0].label,'Viva Blue');
console.log('PASS: Android Back priority; live and scheduled times, direction separation, expiry and unavailable fallbacks.');
