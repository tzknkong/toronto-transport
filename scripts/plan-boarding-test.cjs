const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/router.js','utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
const {laterBoardings,setup}=vm.runInNewContext(source+'\n({laterBoardings,setup})');
const day='20261221',r='yrt:24',h='Honda via Hillmount';
const cal={regular:[day,day,'1111111',{}],expired:['20261219','20261219','1111111',{}]};
const p=(route,head,path,times,service='regular',kind)=>[route,head,path,[[[0,0,7,7,15,15],[[service,times]]]],kind];
const leg={r,h,board:{i:0,k:0},full:[0,1,2],dep:100,live:false};
const feed={stops:[0,1,2,3].map(i=>[String(i),'','Stop '+i,43.8,-79.4]),cal,patterns:[
 p(r,h,[0,1,2],[100,113,126,150]),p(r,h,[0,1,2],[113,126]),p(r,h,[0,1,3],[105,116]),
 p(r,h+' via Allstate',[0,1,2],[102,104]),p(r,h,[0,1,2],[108],'expired'),
 p(r,h,[0,1,2],[107,118],'regular','yrt-live'),p(r,h,[0,1,2],[110,132],'regular','yrt-live'),
 p(r,h,[0,1,3],[106,116],'regular','yrt-live')]};
setup(feed,true);
assert.deepEqual(Array.from(laterBoardings(leg,day,feed)),[113,126]);
assert.deepEqual(Array.from(laterBoardings({...leg,live:true,dep:107},day,feed)),[110,118]);
assert.deepEqual(Array.from(laterBoardings({...leg,dep:150},day,feed)),[]);
assert.deepEqual(Array.from(laterBoardings({...leg,board:{i:1,k:1},dep:107},day,feed)),[120,133]);
console.log('PASS: exact branch, stop, calendar and source for later departures.');