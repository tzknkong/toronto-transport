
from pathlib import Path
import zipfile,csv,io,gzip,base64,json,collections,math,sys
root=Path.home()/'tnm'
def parse(path,agency):
 z=zipfile.ZipFile(path)
 def rows(name):
  return csv.DictReader(io.TextIOWrapper(z.open(name+'.txt'),encoding='utf-8-sig',newline=''))
 def coords(y,x):return [round(float(y)*1e5),round(float(x)*1e5)]
 routes={r['route_id']:[r['route_short_name'] or r['route_id'],r['route_long_name'],r['route_type']] for r in rows('routes')}
 stops={s['stop_id']:[s['stop_id'],s.get('stop_code') or '',s['stop_name'],*coords(s['stop_lat'],s['stop_lon'])] for s in rows('stops') if s.get('stop_lat') and s.get('stop_lon')}
 trips={}
 for t in rows('trips'):
  route=t['route_id']; shape=t.get('shape_id')
  if not shape or route not in routes or routes[route][2] not in ('0','3'):continue
  k=(route,t.get('direction_id',''),shape)
  if k not in trips:trips[k]=(t['trip_id'],t.get('trip_headsign',''))
 shapes=collections.defaultdict(list); targets={k[2] for k in trips}
 for p in rows('shapes'):
  if p['shape_id'] in targets:
   shapes[p['shape_id']].append((int(p['shape_pt_sequence']),coords(p['shape_pt_lat'],p['shape_pt_lon'])))
 tids={v[0] for v in trips.values()};paths=collections.defaultdict(list)
 for r in rows('stop_times'):
  if r['trip_id'] in tids and r['stop_id'] in stops:paths[r['trip_id']].append((int(r['stop_sequence']),r['stop_id']))
 def simplify(p):
  if len(p)<3:return p
  out={0,len(p)-1}; work=[(0,len(p)-1)]
  while work:
   a,b=work.pop();u,v=p[a];x,y=p[b];dy=x-u;dx=(y-v)*.73;den=dy*dy+dx*dx;j=0;best=10**2
   for k in range(a+1,b):
    sy=p[k][0]-u;sx=(p[k][1]-v)*.73;t=max(0,min(1,(dy*sy+dx*sx)/den)) if den else 0
    d=(sy-t*dy)**2+(sx-t*dx)**2
    if d>best:best=d;j=k
   if j:out.add(j);work.extend(((a,j),(j,b)))
  return [p[k] for k in sorted(out)]
 out=collections.defaultdict(list); shaped={}
 for (r,d,h),(trip,name) in trips.items():
  if h not in shaped:shaped[h]=simplify([p for _,p in sorted(shapes.get(h,[]))])
  points=shaped[h]; ordered=[n for _,n in sorted(paths.get(trip,[]))]
  if len(points)<2 or len(ordered)<2:continue
  out[r].append([d,name,ordered,[p for xy in points for p in xy]])
 print(agency,'routes',len(out),'variants',sum(map(len,out.values())),'stops',len(stops),file=sys.stderr)
 return (dict(out),routes,list(stops.values()))
yrt,routes,stops=parse(root/'public-gtfs'/'yrt-catalogue.zip','YRT')
ttc,ttc_routes,ttc_stops=parse(root/'public-gtfs'/'ttc-shapes.zip','TTC')
surface,surface_routes,surface_stops=parse(root/'public-gtfs'/'ttc-surface-shapes.zip','TTC BusTime')
raw=json.dumps([ttc,yrt,routes,stops,ttc_routes,ttc_stops,surface,surface_routes,surface_stops],ensure_ascii=False,separators=(',',':')).encode()
pack=base64.b64encode(gzip.compress(raw,mtime=0,compresslevel=9)).decode()
(root/'src'/'bus-route-catalogue.json').write_text(json.dumps(pack),encoding='utf8')
print('Compressed bus geometry and YRT stop catalogue:',len(pack), 'base64 bytes')
