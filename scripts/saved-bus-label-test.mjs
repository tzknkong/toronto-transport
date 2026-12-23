import assert from 'node:assert/strict';
import {savedBusLabel,savedBusLabels} from '../src/savedBusLabel.mjs';
const samples=[
 ['Don Mills Station via Allstate Parkway and Hillmount Road - SB','SB','Don Mills Station'],
 ['Honda Canada via Allstate Parkway and Hillmount Road - NB','NB','Honda Canada'],
 ['North - 13 Avenue Rd towards Eglinton Station','NB','Eglinton Station'],
 ['Markham Road via Middlefield Collegiate Institute - EB','EB','Markham Road'],
 ['Finch GO Bus Terminal - WB','WB','Finch GO Bus Terminal'],
 ['Viva Blue to Finch',null,'Viva Blue to Finch'],
 ['North - Example - SB',null,'Example'],
];
for(const [raw,direction,destination] of samples){
 const label=savedBusLabel(raw);
 assert.equal(label.direction,direction);assert.equal(label.destination,destination);
}
const record=terminal=>({terminal,route:'yrt:24',board:0,stops:[['yrt:3272']]});
const records=[record('Honda Canada via Allstate Parkway - NB'),record('Honda Canada via Hillmount Road - NB'),record('Don Mills Station via Hillmount Road - SB')];
const before=JSON.stringify(records),labels=savedBusLabels(records);
assert.deepEqual(labels.map(x=>x.showVia),[true,true,false]);
assert.equal(JSON.stringify(records),before,'labels must not change the route/stop saved record');
console.log('PASS: TTC and YRT directions, short terminal names, exact saved records and duplicate branch labels.');
