"""Export compact Viva stop locations for a static HTTPS host (not schedules)."""
import argparse
import base64
import datetime
import gzip
import hashlib
import json
import os
import re
import runpy
from pathlib import Path

CAP = 128 * 1024 - 1024
ATTRIBUTION = "Contains public transit Information made available under YRT's Open Data Licence."
SOURCE = "https://www.yrt.ca/about-yrt/open-data/"


def contents(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def export(pack, date, destination):
    route_names = [set() for _ in pack["stops"]]
    for route, _, path, _ in pack["patterns"]:
        for index in path:
            route_names[index % 16384].add(pack["routes"][route][1] or pack["routes"][route][0])
    stops = sorted([[key, code or key[5:], name, lat, lon, sorted(routes)]
                    for (key, code, name, lat, lon, *_), routes in zip(pack["stops"], route_names)])
    pattern = re.compile(r"[A-Za-z0-9_.:-]{1,72}")
    def label(value, length):
        return value.strip() and len(value) <= length and not re.search(r"[\x00-\x1f\x7f]", value)
    if not 1 <= len(stops) <= 2000 or len({s[0] for s in stops}) != len(stops) or not all(
        key.startswith("viva:") and pattern.fullmatch(key) and pattern.fullmatch(code) and label(name, 120)
        and 43 <= lat <= 45 and -81 <= lon <= -78 and 1 <= len(routes) <= 16 and all(label(r, 48) for r in routes)
        for key,code,name,lat,lon,routes in stops
    ):
        raise ValueError("Unexpected Viva stops; review the source before publishing")
    revision = hashlib.sha256(contents(stops)).hexdigest()
    meta = {"schema": 1, "sourceDate": date.isoformat(), "revision": revision}
    body = contents(dict(**meta, stops=stops, attribution=ATTRIBUTION, source=SOURCE))
    if len(body) > CAP:
        raise ValueError("Stop data exceeds the app's size cap")
    destination.mkdir(parents=True, exist_ok=True)
    # Publish the payload first. The manifest is the only mutable URL.
    path = destination / f"viva-stops.{revision}.json"
    if path.exists():
        old = json.loads(path.read_bytes())
        if old["stops"] != stops:
            raise ValueError("Existing revision has different stop data")
        # Identical stop data keeps the original snapshot date and version.
        meta["sourceDate"] = old["sourceDate"]
    else:
        path.write_bytes(body)
    staged = destination / ".manifest.tmp"
    staged.write_bytes(contents(meta))
    os.replace(staged, destination / "manifest.json")
    print(f"{len(stops)} stops | {path.stat().st_size} bytes | {meta['sourceDate']}")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    inputs = p.add_mutually_exclusive_group(required=True)
    inputs.add_argument("--gtfs", type=Path, help="A current licensed YRT GTFS ZIP")
    inputs.add_argument("--fixture-bundle", type=Path, help="Bundled snapshot for local QA only")
    p.add_argument("--source-date", type=datetime.date.fromisoformat, required=True)
    p.add_argument("--output", type=Path, required=True)
    a = p.parse_args()
    if a.fixture_bundle:
        pack = next(x for x in json.loads(gzip.decompress(base64.b64decode(json.loads(a.fixture_bundle.read_text()))))
                    if x["agency"] == "Viva")
    else:
        importer = runpy.run_path(str(Path(__file__).with_name("import-regional.py")))
        pack = importer["parse"](a.gtfs, "viva")
    export(pack, a.source_date, a.output)


if __name__ == "__main__":
    main()
