const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
(async()=>{
 const {createVivaRefresh,directoryNearby,directorySearch,KEY,MAX_BYTES}=await import('../src/vivaDirectory.mjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'viva-directory-'));
 try{
  const exportWith=(date)=>execFileSync(process.platform==='win32'?'python':'python3',['scripts/export-viva-stops.py','--fixture-bundle','src/regional-schedule.json','--source-date',date,'--output',dir]);
  exportWith('2026-12-01');
  const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
  exportWith('2026-12-02');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),m);
  const snapshot=JSON.parse(fs.readFileSync(path.join(dir,'viva-stops.'+m.revision+'.json')));
  const stop=directorySearch(snapshot,'9809')[0];
  assert.match(stop.name,/newmarket terminal/i);
  assert.equal(directoryNearby(snapshot,stop.point,1500,8)[0].code,'9809');
  let now=Date.UTC(2026,11,20), request=[],current=m, payload=snapshot, failure=false, observed, writes=0;
  const disk=new Map(),storage={getItem:async k=>disk.get(k),setItem:async(k,v)=>{disk.set(k,v);writes++}};
  const refresh=createVivaRefresh({storage,now:()=>now,manifest:'https://example.test/viva/manifest.json',fetcher:async url=>{
    assert.match(url,/^https:\/\/example\.test\/viva\/(manifest\.json|viva-stops\.[a-f0-9]{64}\.json)$/);
    request.push(url);
    if(failure)throw Error('Offline');
    return new Response(typeof payload==='string'&&!url.endsWith('manifest.json')?payload:JSON.stringify(url.endsWith('manifest.json')?current:payload));
  }});
  const run=()=>refresh(x=>observed=x);
  assert.equal((await Promise.all([run(),run()]))[0].status,'updated');
  assert.equal(request.length,2); assert.equal(writes,1); assert.equal(disk.size,1); assert.ok(Buffer.byteLength(disk.get(KEY))<MAX_BYTES);
  assert.equal((await run()).status,'throttled'); assert.equal(request.length,2);
  now+=86400000;
  assert.equal((await run()).status,'unchanged'); assert.equal(request.length,3);
  now+=86400000; failure=true;
  assert.equal((await run()).status,'offline'); assert.equal(observed.revision,m.revision);
  now+=86400000; failure=false; current={...m,revision:'b'.repeat(64),sourceDate:'2026-12-20'};payload=' '.repeat(MAX_BYTES+1);
  assert.equal((await run()).status,'offline'); assert.equal(observed.revision,m.revision);
  now+=86400000; payload={...snapshot,...current,stops:[...snapshot.stops,['viva:9999','9999','Fixture stop',43.83001,-79.42001,['VIVA BLUE']]]};
  assert.equal((await run()).status,'updated'); assert.equal(disk.size,1);
  assert.equal(directorySearch(observed,'9999')[0].name,'Fixture stop');
  assert.equal(JSON.parse(disk.get(KEY)).directory.revision,current.revision);
  console.log('PASS: '+snapshot.stops.length+' stops, '+Buffer.byteLength(JSON.stringify(snapshot))+' bytes; tested unchanged revision, single cache key, offline retention, corrupt/over-limit rejection, and replacement.');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
