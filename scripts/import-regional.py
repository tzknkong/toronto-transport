"""Convert licensed static GTFS archives to a compact, date-bounded planner pack."""
import argparse
import base64
import collections
import csv
import gzip
import io
import json
import struct
import zipfile
from pathlib import Path

AGENCIES = {'viva': ('Viva', 'viva:'), 'go': ('GO Bus', 'go:')}
DAYS = 'monday tuesday wednesday thursday friday saturday sunday'.split()


def time_min(s):
    h, m, sec = map(int, s.split(':'))
    return h * 60 + m + (sec >= 30)


def parse(path, agency):
    label, prefix = AGENCIES[agency]
    with zipfile.ZipFile(path) as archive:
        def rows(name):
            try:
                file = archive.open(name + '.txt')
            except KeyError:
                return
            with io.TextIOWrapper(file, encoding='utf-8-sig', newline='') as wrapped:
                yield from csv.DictReader(wrapped)

        cal = {r['service_id']: [r['start_date'], r['end_date'], ''.join(r[d] for d in DAYS), {}]
               for r in rows('calendar')}
        for r in rows('calendar_dates'):
            cal.setdefault(r['service_id'], ['', '', '0000000', {}])[3][r['date']] = r['exception_type'] == '1'
        cal = {k: v for k, v in cal.items() if '1' in v[2] or any(v[3].values())}

        routes = {}
        for r in rows('routes'):
            rid, long, short, mode = r['route_id'], r.get('route_long_name',''), r.get('route_short_name',''), r['route_type']
            if not (mode in {'3','11'} or mode.isdecimal() and 700 <= int(mode) < 800):
                continue
            if agency == 'viva' and not (long.lower().startswith('viva ') or short.lower().startswith('viva ')):
                continue
            routes[rid] = [short or long or rid, long, mode, label]

        trips = {r['trip_id']: (r['route_id'], r['service_id'], r.get('trip_headsign','')) for r in rows('trips')
                 if r['route_id'] in routes and r['service_id'] in cal}
        valid_stops = {}
        for r in rows('stops'):
            try:
                lat, lon = float(r['stop_lat']), float(r['stop_lon'])
            except (ValueError, TypeError):
                continue
            if not (40 <= lat <= 47 and -85 <= lon <= -73):
                continue
            sid = r['stop_id']
            valid_stops[sid] = [prefix+sid,r.get('stop_code',''),r.get('stop_name') or sid,round(lat,5),round(lon,5),label]

        points = collections.defaultdict(list)
        for r in rows('stop_times'):
            tid, sid = r['trip_id'], r['stop_id']
            if tid not in trips or sid not in valid_stops or not r['arrival_time'] or not r['departure_time']:
                continue
            points[tid].append((int(r['stop_sequence']), sid, time_min(r['arrival_time']), time_min(r['departure_time']),
                                int(r.get('pickup_type','0') in {'1','2','3'})+
                                2*int(r.get('drop_off_type','0') in {'1','2','3'})))
        used_services, used_routes = set(), set()
        stops, index, groups = [], {}, {}
        for tid, ps in points.items():
            if len(ps) < 2:
                continue
            ps.sort()
            rid, service, head = trips[tid]
            times = [time for row in ps for time in row[2:4]]
            start = times[0]
            if times != sorted(times) or times[-1] - start > 65535:
                continue
            used_services.add(service)
            used_routes.add(rid)
            path = []
            for _, sid, _, _, flags in ps:
                if sid not in index:
                    index[sid] = len(stops)
                    stops.append(valid_stops[sid])
                path.append(index[sid] + flags * 16384)
            v = struct.pack('<'+'H'*len(times), *(t-start for t in times))
            k = (prefix+rid,head,tuple(path))
            groups.setdefault(k, {}).setdefault(v, {}).setdefault(prefix+service, set()).add(start)
        if not groups or len(stops) >= 16384:
            raise ValueError(f'{label}: empty or oversized planner feed')
        patterns = [[r,h,list(path),[[base64.b64encode(v).decode(),[[s,sorted(tt)] for s,tt in by_service.items()]]
                                    for v,by_service in variants.items()]] for (r,h,path),variants in groups.items()]
        print(f'{label}: {len(used_routes)} routes, {len(stops)} stops, {len(patterns)} patterns')
        return dict(agency=label, stops=stops, routes={prefix+r:routes[r] for r in sorted(used_routes)},
                    cal={prefix+s:cal[s] for s in sorted(used_services)}, patterns=patterns, wide=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--viva')
    parser.add_argument('--go')
    parser.add_argument('--output', type=Path, default=Path('src/regional-schedule.json'))
    args = parser.parse_args()
    feeds = [parse(getattr(args, agency), agency) for agency in AGENCIES if getattr(args, agency)]
    if not feeds:
        parser.error('provide at least one licensed GTFS ZIP')
    blob = gzip.compress(json.dumps(feeds,ensure_ascii=False,separators=(',',':')).encode(),mtime=0)
    args.output.write_text(json.dumps(base64.b64encode(blob).decode())+'\n')

if __name__=='__main__':
    main()
