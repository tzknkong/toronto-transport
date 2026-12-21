import {createServer} from 'node:http';
import {createReadStream,existsSync,statSync} from 'node:fs';
import {Readable} from 'node:stream';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const base=fileURLToPath(new URL('../.qa-dist',import.meta.url));
const endpoints={
 tr:'https://bustime.ttc.ca/gtfsrt/trips',
 ve:'https://bustime.ttc.ca/gtfsrt/vehicles',
 rail:'https://gtfsrt.ttc.ca/trips/subway?format=binary',
 road:'https://secure.toronto.ca/opendata/cart/road_restrictions/v3?format=json'
};
createServer(async (req,res)=>{
 const u=new URL(req.url,'http://localhost'), key=u.pathname.startsWith('/qa-feed/')?u.pathname.slice(9):null;
 if(key&&Object.hasOwn(endpoints,key)){
  try{
   const r=await fetch(endpoints[key],{signal:AbortSignal.timeout(8000)});
   res.writeHead(r.status,{'Content-Type':key==='road'?'application/json':'application/octet-stream','Cache-Control':'no-store'});
   if(r.body)Readable.fromWeb(r.body).pipe(res);else res.end();
  }catch{res.writeHead(503).end()}
  return;
 }
 let p=resolve(base,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!p.startsWith(base+sep)||!existsSync(p)||!statSync(p).isFile())return res.writeHead(404).end();
 const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.ico':'image/x-icon','.png':'image/png','.css':'text/css'}[extname(p)]||'application/octet-stream';
 res.writeHead(200,{'Content-Type':type});createReadStream(p).pipe(res);
}).listen(Number(process.argv[process.argv.indexOf('--port')+1])||Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log('QA preview ready'));
