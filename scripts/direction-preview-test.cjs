const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),z=require('fflate');
const {transformSync}=require('@babel/core');
const ctx={...z,schedule:require('../src/schedule.json'),regionalSchedule:require('../src/regional-schedule.json'),packed:require('../src/bus-route-catalogue.json'),Date,fetch,AbortController,clearTimeout,setTimeout};
function load(f,exp,scope=ctx){const s=fs.readFileSync('src/'+f,'utf8').replace(/^import .*$/gm,'').replace(/^export (default )?/gm,'');return vm.runInNewContext(transformSync(s,{configFile:false,babelrc:false}).code+'\n'+exp,scope)}
const router=load('router.js','({setup,decode64})'),routes=load('busRoutes.js','({busDirectory,busDirectoryDirections})',{...ctx,...router});
const ui=load('directionPreview.js','({directionPreview,directionLabels})');
const choices=routes.busDirectoryDirections(routes.busDirectory().find(x=>x.agency==='TTC'&&x.route==='7'));
assert.equal(choices.length,2);
for(const c of choices){
 const shape=ui.directionPreview(c),label=ui.directionLabels(c);
 assert.ok(shape&&shape.points&&!shape.points.includes('NaN'));
 assert.ok(!label.dest.includes('towards'));
 assert.equal(label.title==='Northbound',shape.end[1]<shape.start[1]);
 assert.ok(label.dest&&label.start);
 console.log(label.title,label.dest,label.start);
}
for(const item of routes.busDirectory())for(const c of routes.busDirectoryDirections(item)){
 const shape=ui.directionPreview(c),label=ui.directionLabels(c);
 assert.ok(label.dest);
 if(shape){assert.ok(Number.isFinite(shape.angle));assert.ok(shape.start.every(Number.isFinite)&&shape.end.every(Number.isFinite));}
}
console.log('Direction labels and real stop-based geometry verified across directory.');
