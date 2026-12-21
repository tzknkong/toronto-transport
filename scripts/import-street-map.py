"""Build offline Ontario Road Network map and address-range index for Toronto and York."""
import base64, concurrent.futures, gzip, json, math, os, time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

URL = 'https://services1.arcgis.com/TJH5KDher0W13Kgo/arcgis/rest/services/Ontario_Road_Network_Composite_Service_GeoHub_View_EN/FeatureServer/5/query'
BOUNDS = '-79.68,43.57,-79.13,44.10'
CACHE = Path('.street-map-download')
CACHE.mkdir(exist_ok=True)
FIELDS = 'OBJECTID,FULL_STREET_NAME,ROAD_CLASS,L_FIRST_HOUSE_NUMBER,L_LAST_HOUSE_NUMBER,R_FIRST_HOUSE_NUMBER,R_LAST_HOUSE_NUMBER,L_STANDARD_MUNICIPALITY,R_STANDARD_MUNICIPALITY'
BASE = dict(f='json',where='1=1',inSR=4326,outSR=4326,geometry=BOUNDS,geometryType='esriGeometryEnvelope')
PAGE = 1600

def request(args, key):
    f = CACHE / (key+'.json')
    if f.is_file():
        return json.loads(f.read_bytes())
    for n in range(3):
        try:
            q = Request(URL+'?'+urlencode({**BASE,**args}),headers={'User-Agent':'Toronto Next open-data build'})
            with urlopen(q,timeout=50) as r:
                raw=r.read()
            j=json.loads(raw)
            if 'error' in j:
                raise ValueError(j['error'])
            f.write_bytes(raw)
            return j
        except Exception:
            if n==2: raise
            time.sleep(2**n)

def fetch(offset):
    return request(dict(outFields=FIELDS,resultOffset=offset,resultRecordCount=PAGE,
                        orderByFields='OBJECTID ASC',geometryPrecision=5),f'roads-{offset}')['features']

def code(c):
    s=(c or '').lower()
    if 'freeway' in s or 'expressway' in s or 'highway' in s: return 3
    if 'arterial' in s: return 2
    if 'collector' in s: return 1
    return 0

def xy(lon,lat):
    return (round((lon+80)*10000),round((lat-43)*10000))

def value(a,k):
    s=str(a.get(k) or '')
    return int(s) if s.isdigit() and 0<int(s)<100000 else 0

def main():
    total=request(dict(returnCountOnly='true'),'road-count')['count']
    if not 1000<=total<=200000: raise ValueError(f'Unexpected size {total}')
    roads,names,places,addresses=[],{}, {}, []
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        for batch in pool.map(fetch,range(0,total,PAGE)):
            for f in batch:
                a=f['attributes']; name=(a.get('FULL_STREET_NAME') or '').strip()
                road_class=a['ROAD_CLASS'] or ''
                if road_class in {'Local / Strata','Alleyway / Laneway','Rapid Transit','Service','Ramp'}: continue
                cls=code(road_class)
                if not name and not cls: continue
                paths=list((f.get('geometry') or {}).get('paths',[]))
                for path in paths:
                    pts=[]
                    for lon,lat,*_ in path:
                        p=xy(lon,lat)
                        if not pts or p!=pts[-1]: pts.append(p)
                    if len(pts)<2: continue
                    ni=names.setdefault(name,len(names))
                    ri=len(roads)
                    # Delta-code each road polyline in local grid units.
                    flat=[*pts[0]]
                    for i in range(1,len(pts)): flat.extend((pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]))
                    roads.append([ni,cls,*flat])
                    for side in 'LR':
                        first=value(a,side+'_FIRST_HOUSE_NUMBER')
                        last=value(a,side+'_LAST_HOUSE_NUMBER')
                        if first and last and name:
                            city=(a.get(side+'_STANDARD_MUNICIPALITY') or '').strip()
                            pi=places.setdefault(city,len(places))
                            addresses.append([ri,first,last,pi])
            print(f'{len(roads)} street segments',flush=True)
    order=sorted(range(len(roads)),key=lambda i:(roads[i][2]//55,roads[i][3]//55,roads[i][2],roads[i][3]))
    ix={road:i for i,road in enumerate(order)}
    spatial=[]; px=py=0
    for i in order:
        ni,rank,x,y,*delta=roads[i]
        spatial.append([ni,rank,x-px,y-py,*delta]);px,py=x,y
    indexed=[]; prev=0
    for ri,a,b,place in sorted((ix[i],a,b,p) for i,a,b,p in set(map(tuple,addresses))):
        indexed.append([ri-prev,a,b-a,place]);prev=ri
    data=json.dumps([list(names),spatial,list(places),indexed],ensure_ascii=False,separators=(',',':')).encode()
    z=gzip.compress(data,mtime=0,compresslevel=9)
    Path('src/street-pack.json').write_text(json.dumps(base64.b64encode(z).decode())+'\n')
    print(f'{len(roads)} map segments; {len(addresses)} address ranges; {len(z):,} bytes compressed')
if __name__=='__main__':main()
