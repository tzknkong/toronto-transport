// North-up schematic from the ordered published stops (no map service required).
export function directionPreview(option){
 const {graph,leg}=option,stops=leg.full.map(i=>graph.stops[i]).filter(Boolean);
 const points=stops.map(s=>[s[3],s[4]]).filter(p=>p.every(Number.isFinite));
 if(points.length<2)return null;
 const lat=points.reduce((s,p)=>s+p[0],0)/points.length;
 const projected=points.map(([y,x])=>[x*Math.cos(lat*Math.PI/180),-y]);
 const xs=projected.map(p=>p[0]),ys=projected.map(p=>p[1]);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const spanX=maxX-minX,spanY=maxY-minY;
 const scale=Math.min(86/Math.max(spanX,1e-9),66/Math.max(spanY,1e-9));
 const p=projected.map(([x,y])=>[60+(x-(minX+maxX)/2)*scale,48+(y-(minY+maxY)/2)*scale]);
 const seg=p.slice(1).map((b,i)=>Math.hypot(b[0]-p[i][0],b[1]-p[i][1]));
 const total=seg.reduce((a,b)=>a+b,0);
 if(!total)return null;
 const at=d=>{let remain=d;for(let i=0;i<seg.length;i++){if(seg[i]>0&&remain<=seg[i]){const t=remain/seg[i];return p[i].map((v,j)=>v+t*(p[i+1][j]-v))}remain-=seg[i]}return p.at(-1)};
 const tip=at(total*.56),base=at(total*.40);
 const angle=Math.atan2(tip[1]-base[1],tip[0]-base[0])*180/Math.PI;
 return {points:p.map(a=>a.map(v=>v.toFixed(2)).join(',')).join(' '),start:p[0],end:p.at(-1),arrow:tip,angle};
}
export function directionLabels(option){
 const raw=String(option.terminal||'').trim();
 const d=raw.match(/^(North|South|East|West)(?:bound)?\s*[-:]\s*/i);
 const title=d?d[1][0].toUpperCase()+d[1].slice(1).toLowerCase()+'bound':'Toward';
 const dest=raw.replace(/^(?:North|South|East|West)(?:bound)?\s*[-:]\s*/i,'').split(/\s+towards?\s+/i).at(-1)||raw;
 const start=String(option.graph.stops[option.leg.full[0]]?.[2]||'').replace(/\s+at Bus Bay.*$/i,'').replace(/\s+Platform\s+\d+$/i,'');
 // Prefer the branch explicitly published in the headsign (e.g. 53S).
  // Otherwise use the signed route number, never infer a suffix from direction.
  const meta=option.graph.routes?.[option.leg.r];
  const branch=d&&raw.slice(d[0].length).match(/^(\d+[A-Z]?)\s/i)?.[1];
  const number=branch?.toUpperCase()||String(meta?.[0]??'').replace(/^Viva\s+/i,'');
  return {title,dest,start,number};
}
