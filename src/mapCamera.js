export const MAP_W=360, MAP_H=310, MAX_ZOOM=5, ZOOM_STEP=1.55;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const FIT={z:1,x:MAP_W/2,y:MAP_H/2};
export function frame(z,x,y){
 z=clamp(z,1,MAX_ZOOM);
 const rx=MAP_W/2/z,ry=MAP_H/2/z;
 return {z,x:clamp(x,rx,MAP_W-rx),y:clamp(y,ry,MAP_H-ry)};
}
export function viewBox(c){
 const w=MAP_W/c.z,h=MAP_H/c.z;
 return [c.x-w/2,c.y-h/2,w,h].map(x=>+x.toFixed(4)).join(' ');
}
export function gestureCamera(start,now,w,h){
 const ratio=start.span>0&&now.span>0?now.span/start.span:1;
 const z=clamp(start.camera.z*ratio,1,MAX_ZOOM);
 const scale=Math.min(w/MAP_W,h/MAP_H)*z;
 return frame(z,start.camera.x-(now.x-start.x)/scale,start.camera.y-(now.y-start.y)/scale);
}
export function touchSample(touches){
 const a=touches?.[0], b=touches?.[1];
 if(!a)return null;
 return {x:b?(a.pageX+b.pageX)/2:a.pageX,y:b?(a.pageY+b.pageY)/2:a.pageY,
  span:b?Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY):0,count:b?2:1};
}

// Keep the same point of the map under the pinch midpoint (or mouse pointer).
export function streetGesture(camera,first,next,w,h){
 const ratio=first.span>0&&next.span>0?next.span/first.span:1;
 const mpp=clamp(camera.mpp/ratio,1.1,160),cx=w/2,cy=h/2;
 return {mpp,x:camera.x+(first.x-cx)*camera.mpp-(next.x-cx)*mpp,
             y:camera.y+(first.y-cy)*camera.mpp-(next.y-cy)*mpp};
}
