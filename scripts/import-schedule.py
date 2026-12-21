import csv,io,json,zipfile,sys,collections,gzip,base64
def feed(path, surface):
 z=zipfile.ZipFile(path)
 def rows(n):
  if n+'.txt' not in z.namelist(): return iter(())
  return csv.DictReader(io.TextIOWrapper(z.open(n+'.txt'),encoding='utf-8-sig'))
 cal={r['service_id']:[r['start_date'],r['end_date'],''.join(r[x] for x in ['monday','tuesday','wednesday','thursday','friday','saturday','sunday']),{}] for r in rows('calendar')}
 for r in rows('calendar_dates'):
  cal.setdefault(r['service_id'],['','','0000000',{}])[3][r['date']]=r['exception_type']=='1'
 cal={k:v for k,v in cal.items() if '1' in v[2] or any(v[3].values())}
 routes={r['route_id']:[r['route_short_name'] or r['route_id'],r['route_long_name'],r['route_type']] for r in rows('routes')}
 stops=[]; index={}
 for r in rows('stops'):
  index[r['stop_id']]=len(stops)
  stops.append([r['stop_id'],r['stop_code'],r['stop_name'],round(float(r['stop_lat']),5),round(float(r['stop_lon']),5)])
 trips={r['trip_id']:(r['route_id'],r['service_id'],r['trip_headsign']) for r in rows('trips') if r['service_id'] in cal and r['route_id'] in routes}
 def mins(s):
  h,m,sec=map(int,s.split(':'));return h*60+m+int(sec>=30)
 groups={}
 def save(id,points):
  if id not in trips or len(points)<2:return
  route,ser,head=trips[id]
  points.sort()
  ids=tuple((p[1],p[4],p[5]) for p in points)
  key=(route,head,ids)
  off=points[0][2]
  times=bytes(v for p in points for v in (min(255,max(0,p[2]-off)),min(255,max(0,p[3]-off))))
  g=groups.setdefault(key,{})
  g.setdefault(times,{}).setdefault(ser,[]).append(off)
 cur=None; ps=[]
 for r in rows('stop_times'):
  tid=r['trip_id']
  if tid!=cur:
   save(cur,ps);cur=tid;ps=[]
  if tid not in trips or r['stop_id'] not in index or not r['arrival_time'] or not r['departure_time']:continue
  ps.append((int(r['stop_sequence']),index[r['stop_id']],mins(r['arrival_time']),mins(r['departure_time']),r['pickup_type']=='1',r['drop_off_type']=='1'))
 save(cur,ps)
 patterns=[]
 for (route,head,ids),g in groups.items():
  patterns.append([route,head,[i if not nb and not na else (i+((1 if nb else 0)+(2 if na else 0))*16384) for i,nb,na in ids],[[base64.b64encode(t).decode(),[[s,sorted(set(o))] for s,o in services.items()]] for t,services in g.items()]])
 print(path,len(stops),len(patterns),len(trips),file=sys.stderr)
 return dict(surface=surface,stops=stops,routes=routes,patterns=patterns,cal=cal)
a=feed(sys.argv[1],True); b=feed(sys.argv[2],False)
c=[feed(p,False) for p in sys.argv[3:]]
data=json.dumps([a,b]+c,ensure_ascii=False,separators=(',',':')).encode()
blob=gzip.compress(data,mtime=0,compresslevel=9)
open('src/schedule.json','wb').write(b'"'+base64.b64encode(blob)+b'"')
print(len(data),len(blob))
