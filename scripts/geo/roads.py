"""Reduce interurban OSM road centre lines for the medium scale map."""

import json
import re
import sys
from collections import defaultdict
from pathlib import Path

from shapely import MultiLineString, line_merge

from basemap import parts
from catalogue import MAPS, polyline, write_json


def roads(folder):
    lines = defaultdict(list)
    shields = {}
    seen = set()
    for data in ['spain', 'languedoc']:
        with (folder / f'{data}.osm.ndjson').open(encoding='utf8') as stream:
            for line in stream:
                way, area, kind, name, _, _, nodes = json.loads(line)
                if way in seen or kind not in ('motorway', 'trunk', 'primary'):
                    continue
                seen.add(way)
                points = [(n[1] / 100000, n[2] / 100000) for n in nodes]
                lines['express' if kind == 'motorway' else 'large'].append(points)
                if kind == 'motorway' and not area:
                    code = name.split(';')[0]
                    if re.match(r'^[A-Z]{1,3}-\d{1,2}$', code):
                        x, y = points[len(points) // 2]
                        shields.setdefault((code, round(x * 2), round(y * 2)),
                                           [code, round(x, 4), round(y, 4)])
    result = {'shields': list(shields.values())}
    for kind, segments in lines.items():
        merged = line_merge(MultiLineString(segments))
        result[kind] = [polyline(ln.coords, 0.0007 if kind == 'express' else 0.0011)
                        for ln in parts(merged) if ln.length > 0.002]
    write_json(MAPS / 'vias.json', result)


if __name__ == '__main__':
    roads(Path(sys.argv[1]))
