// Return the side of the nearest route segment, away from the line if GPS is offset.
// Badge placement never changes the position of the pointer tip.
export function busPointerSide([lat,lon],route=[]){
 const scale=Math.cos(lat*Math.PI/180);
 let best=Infinity,side='east';
 for(let i=1;i<route.length;i++){
  const [a,b]=route[i-1],[c,d]=route[i];
  const x=(b-lon)*scale,y=lat-a,dx=(d-b)*scale,dy=a-c;
  const len=dx*dx+dy*dy;
  if(!len)continue;
  const t=Math.max(0,Math.min(1,-(x*dx+y*dy)/len));
  const px=x+t*dx,py=y+t*dy,dist=px*px+py*py;
  if(dist>=best)continue;
  best=dist;
  side=Math.abs(dy)>=Math.abs(dx)?(px>1e-9?'west':'east'):(py>1e-9?'north':'south');
 }
 return side;
}
