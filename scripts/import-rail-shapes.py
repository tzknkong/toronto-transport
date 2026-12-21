import csv,io,json,math,sys,zipfile
from collections import defaultdict

z=zipfile.ZipFile(sys.argv[1])
def records(name):
 return csv.DictReader(io.TextIOWrapper(z.open(name+'.txt'),encoding='utf-8-sig'))
wanted=set('12456')
shape_lines={r['shape_id']:r['route_id'] for r in records('trips') if r['route_id'] in wanted and r['shape_id']}
raw=defaultdict(list)
for row in records('shapes'):
 sid=row['shape_id']
 if sid in shape_lines:
  raw[sid].append((int(row['shape_pt_sequence']),float(row['shape_pt_lat']),float(row['shape_pt_lon'])))
def coords(points):
 return [(a,b) for _,a,b in sorted(points)]
def distance(a,b):
 return math.hypot((a[0]-b[0])*111195,(a[1]-b[1])*80600)
def length(p):
 return sum(distance(a,b) for a,b in zip(p,p[1:]))
def error(p,a,b):
 x,y=(b[1]-a[1])*80600,(b[0]-a[0])*111195
 u,v=(p[1]-a[1])*80600,(p[0]-a[0])*111195
 t=max(0,min(1,(u*x+v*y)/(x*x+y*y))) if x or y else 0
 return math.hypot(u-t*x,v-t*y)
def simplify(p):
 if len(p)<3:return p
 i=max(range(1,len(p)-1), key=lambda i:error(p[i],p[0],p[-1]))
 return simplify(p[:i+1])[:-1]+simplify(p[i:]) if error(p[i],p[0],p[-1]) > 18 else [p[0],p[-1]]
out={}
for r in sorted(wanted):
 candidates=[coords(p) for sid,p in raw.items() if shape_lines[sid]==r]
 path=simplify(max(candidates,key=length))
 out[r]=[[round(x,5),round(y,5)] for x,y in path]
with open('src/rail-shapes.json','w') as target:
 json.dump(out,target,separators=(',',':'))
print({r:len(p) for r,p in out.items()})

