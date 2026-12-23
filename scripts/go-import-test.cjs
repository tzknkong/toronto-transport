const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),fflate=require('fflate');
const python=process.platform==='win32'?'python':'python3';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tn-go-'));
try {
 const zip=path.join(dir,'synthetic.zip'), json=path.join(dir,'fixture.json');
 // Synthetic QA data: exercise filtering and a route key shared with TTC.
 const tables={
 'routes.txt':'route_id,route_short_name,route_long_name,route_type\n1,1,QA Bus,3\nT,Train,QA Train,2\n',
 'calendar_dates.txt':'service_id,date,exception_type\n1,20261218,1\n',
 'trips.txt':'route_id,service_id,trip_id,trip_headsign\n1,1,A,QA East\nT,1,B,QA Rail\n',
 'stops.txt':'stop_id,stop_name,stop_lat,stop_lon\n1,QA Bus West,43.7809,-79.4150\n2,QA Bus East,43.9123,-79.321\n3,QA Rail Only,43.9124,-79.322\n',
 'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type\nA,12:00:00,12:00:00,1,1,0,1\nB,12:00:00,12:00:00,1,1,0,1\nA,12:25:00,12:25:00,2,2,1,0\nB,12:15:00,12:15:00,3,2,1,0\n'
 };
 const make=cp.spawnSync(python,['-c','import json, sys, zipfile; z=zipfile.ZipFile(sys.argv[1],"w"); [z.writestr(k,v) for k,v in json.load(sys.stdin).items()];z.close()',zip],{input:JSON.stringify(tables),encoding:'utf8'});
 assert.equal(make.status,0,make.stderr);
 const out=cp.spawnSync(python,['scripts/import-regional.py','--go',zip,'--output',json],{encoding:'utf8'});
 assert.equal(out.status,0,out.stderr);
 const source=fs.readFileSync('src/router.js','utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
 const e=vm.runInNewContext(source+'\n({useDate,getPlannerData,searchStops,plan})',{...fflate,schedule:require('../src/schedule.json'),regionalSchedule:JSON.parse(fs.readFileSync(json,'utf8'))});
 const day='20261218';e.useDate(day);const f=e.getPlannerData(day);
 assert.equal(f.avail['GO Bus'],true);
 assert.ok(f.routes['1']&&f.routes['go:1']&&!f.routes['go:T']);
 const a=e.searchStops('QA Bus West',true,'',f)[0],b=e.searchStops('QA Bus East',true,'',f)[0];
 const x=e.plan(a.i,b.i,700,day,f)[0];assert.equal(x.legs[0].r,'go:1');assert.equal(x.t,745);
 const g=e.getPlannerData('20261219');assert.equal(g.avail['GO Bus'],false);
 console.log('PASS: GO Bus import with synthetic data, train exclusion, exception calendar and independent TTC/GO route IDs.');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
