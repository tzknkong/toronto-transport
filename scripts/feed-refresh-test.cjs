const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
let count=0, time=5000, settle;
function fetch(){count++;return new Promise(r=>{settle=()=>r({ok:true,arrayBuffer:async()=>new Uint8Array([count])})})}
const context={fetch,Date:{now:()=>time},AbortController,setTimeout:()=>1,clearTimeout(){}};
const f=fs.readFileSync('src/feeds.js','utf8').replace(/^import .*$/gm,'').replace(/^export \\{.*$/gm,'').replace(/^export /gm,'');
const upstream=vm.runInNewContext(f+'\nupstream',context);
(async()=>{
 const first=upstream('sample','https://example.invalid',22000);
 assert.equal(upstream('sample','https://example.invalid',22000,undefined,true),first);
 settle();await first;assert.equal(count,1);
 time+=500;
 assert.equal(upstream('sample','https://example.invalid',22000,undefined,true),first);
 time+=1500;
 assert.equal(upstream('sample','https://example.invalid',22000),first);
 const manual=upstream('sample','https://example.invalid',22000,undefined,true);
 assert.notEqual(manual,first);assert.equal(count,2);
 settle();await manual;
 console.log('PASS: manual refresh revalidates rather than using cached realtime data and deduplicates simultaneous requests.');
})().catch(e=>{console.error(e);process.exitCode=1});
