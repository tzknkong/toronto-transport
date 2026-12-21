import {gunzipSync,strFromU8} from 'fflate';
import packed from './street-pack.json';
import {decode64} from './router';
const TILE=1900, X=8.06,Y=11.12;
const roadAliases={st:'street',rd:'road',ave:'avenue',av:'avenue',blvd:'boulevard',dr:'drive',cres:'crescent',ct:'court',ln:'lane',pkwy:'parkway',hwy:'highway',e:'east',w:'west',n:'north',s:'south'};
export const project=([lat,lon])=>[(lon+80)*1e4*X,-(lat-43)*1e4*Y];
export const unproject=([x,y])=>[43-y/Y/1e4,x/X/1e4-80];
const indexed=(x,y)=>x+':'+y;
const til=(x)=>Math.floor(x/TILE);
const constrain=(n,a,b)=>Math.min(b,Math.max(a,n));
let dataset;
function get(){
 if(dataset)return dataset;
 const [names, rows, municipalities, addressRows]=packed?JSON.parse(strFromU8(gunzipSync(decode64(packed)))):[[],[],[],[]];
 const tiles=new Map(), addressNames=new Map();
 let px=0,py=0,ri=0;
 const roads=rows.map(([ni,rank,dx,dy,...delta],id)=>{
  px+=dx;py+=dy;let x=px,y=py;
  const points=[[x*X,-y*Y]];
  for(let i=0;i<delta.length;i+=2){x+=delta[i];y+=delta[i+1];points.push([x*X,-y*Y])}
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const box=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
  for(let a=til(box[0]);a<=til(box[2]);a++)for(let b=til(box[1]);b<=til(box[3]);b++){
   const key=indexed(a,b),arr=tiles.get(key)||[];arr.push(id);tiles.set(key,arr);
  }
  return {ni,rank,points,box,id};
 });
 for(const [idDelta,first,range,place] of addressRows){
  ri+=idDelta;const id=ri,last=first+range;
  const name=roads[id].ni, a=addressNames.get(name)||[];
  a.push([id,first,last,place]);addressNames.set(name,a);
 }
 const addressIndex=[...addressNames.entries()].flatMap(([id,rows])=>{
  const normalized=normalizeStreet(names[id]);
  return normalized?[{name:names[id],normalized,rows}]:[];
 });
 dataset={roads,tiles,names,municipalities,addressIndex};return dataset;
}
const normalizeStreet=s=>s.toLowerCase().normalize('NFKC').replace(/[.'’]/g,'').replace(/[^\p{L}\p{N} ]+/gu,' ').trim().split(/\s+/).map(x=>roadAliases[x]||x).join(' ');
function streetMatch(candidate,query){
 const c=candidate.split(' '),q=query.split(' ');
 if(!query||q.length>c.length)return null;
 if(q.some((word,i)=>i===q.length-1?!c[i].startsWith(word):c[i]!==word))return null;
 return candidate===query?0:1;
}
function municipalityMatches(value,query){
 if(!query)return true;
 const clean=s=>normalizeStreet(s??'').replace(/^(?:city|town|township|municipality) of /,'');
 const city=clean(value),hint=clean(query);
 // Toronto's address dataset uses the amalgamated city name, without borough fields.
 const boroughs=['north york','east york','etobicoke','scarborough','york','old toronto'];
 return !!hint&&(city.startsWith(hint)||(city==='toronto'&&boroughs.includes(hint)));
}
function along(points,pct){
 const lens=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
 let nearest=lens.reduce((n,a)=>n+a,0)*pct;
 for(let j=0;j<lens.length;j++){
  if(nearest<=lens[j]||j===lens.length-1){
   const [a,b]=[points[j],points[j+1]],t=lens[j]?constrain(nearest/lens[j],0,1):0;
   return unproject([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
  }
  nearest-=lens[j];
 }
 return unproject(points[0]);
}
export function addressMatches(input,near,limit=5){
 const match=input.trim().match(/^(\d{1,5})\s+(.{2,})$/);
 if(!match)return [];
 const num=+match[1], [road,city]=match[2].split(',',2).map(x=>normalizeStreet(x));
 const {roads,municipalities,addressIndex}=get(), center=near?project(near):null;
 const results=[];
 for(const {name,normalized,rows} of addressIndex){
  const matchRank=streetMatch(normalized,road);
  if(matchRank===null)continue;
  for(const [id,first,last,place] of rows){
   if(num<Math.min(first,last)||num>Math.max(first,last))continue;
   if(first%2===last%2&&num%2!==first%2)continue;
   const municipality=municipalities[place];
   if(!municipalityMatches(municipality,city))continue;
   const pts=roads[id].points;
   const point=along(pts,last===first ? .5 : (num-first)/(last-first));
   const ranking=center?Math.hypot(...project(point).map((p,i)=>p-center[i])):0;
   results.push({i:null,name:num+' '+name.toLowerCase().replace(/\b\p{L}/gu,c=>c.toUpperCase()),point,agency:municipality||'Street address',score:matchRank*100000+ranking,estimate:true});
  }
 }
 const found=[];
 for(const r of results.sort((a,b)=>a.score-b.score)){
  if(found.some(x=>x.name===r.name&&x.agency===r.agency&&Math.hypot(...project(x.point).map((v,i)=>v-project(r.point)[i]))<400))continue;
  found.push(r);if(found.length===limit)break;
 }
 return found;
}
export function cameraFit(points,w,h){
 const projected=points.map(project);
 const center=projected[0]||project([43.7985,-79.4145]);
 if(projected.length<2)return {x:center[0],y:center[1]-190,mpp:8};
 const x=projected.map(p=>p[0]),y=projected.map(p=>p[1]);
 const left=Math.min(...x),right=Math.max(...x),top=Math.min(...y),bottom=Math.max(...y);
 const mpp=constrain(Math.max((right-left)/Math.max(200,w-100),(bottom-top)/Math.max(190,h-245)),3,150);
 return {x:(left+right)/2,y:(top+bottom)/2-50*mpp,mpp};
}
export const mapZoom=(camera,zoom)=>({...camera,mpp:constrain(camera.mpp/zoom,1.1,160)});
export function viewWorld(camera,w,h){
 const {x,y,mpp}=camera;return [x-w*mpp/2,y-h*mpp/2,x+w*mpp/2,y+h*mpp/2];
}
export function streetGeometry(bounds,mpp){
 const {roads,names,tiles}=get(), seen=new Set(), paths=['','','',''],labels=[];
 const [left,top,right,bottom]=bounds, minRank=mpp>80?3:mpp>34?2:mpp>14?1:0;
 const screen=([x,y])=>[(x-left)/mpp,(y-top)/mpp];
 for(let a=til(left);a<=til(right);a++)for(let b=til(top);b<=til(bottom);b++){
  for(const id of tiles.get(indexed(a,b))||[]){
   if(seen.has(id))continue;seen.add(id);
   const {ni,rank,points,box}=roads[id];
   if(rank<minRank||box[2]<left||box[0]>right||box[3]<top||box[1]>bottom)continue;
   const xy=points.map(screen);
   paths[rank]+='M'+xy.map(([x,y])=>x.toFixed(1)+' '+y.toFixed(1)).join('L');
   if(mpp>=31||!names[ni]||(rank===0&&mpp>8))continue;
   const j=(xy.length-1)>>1,p=xy[j],q=xy[j+1];
   const px=(p[0]+q[0])/2,py=(p[1]+q[1])/2;
   if(px>45&&px<(right-left)/mpp-45&&py>128&&py<(bottom-top)/mpp-8)
    labels.push({name:names[ni],x:px,y:py,rank});
  }
 }
 const chosen=[];
 for(const l of labels.sort((a,b)=>b.rank-a.rank)){
  if(chosen.some(x=>x.name===l.name||Math.abs(x.x-l.x)<90&&Math.abs(x.y-l.y)<40))continue;
  chosen.push(l);if(chosen.length>=12)break;
 }
 return {paths,labels:chosen,screen};
}
