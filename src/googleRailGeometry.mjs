export function mapCoordinate(point) {
 if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))return null;
 const [latitude,longitude]=point;
 if(Math.abs(latitude)>90||Math.abs(longitude)>180)return null;
 return {latitude,longitude};
}
export function routeGeometry(line,direction) {
 const path=line.shape.map(mapCoordinate).filter(Boolean);
 const stations=direction.stops.flatMap((stop,index)=>{
  const coordinate=mapCoordinate(stop.slice(3,5));
  return coordinate?[{key:stop[0]+':'+index,coordinate,stop,index}]:[];
 });
 const center=path[Math.floor(path.length/2)]??stations[0]?.coordinate;
 return {path,stations,initialRegion:center&&{...center,latitudeDelta:.14,longitudeDelta:.32}};
}
