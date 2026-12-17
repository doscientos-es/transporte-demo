"""Merge and simplify useful city layers. No building or customer records."""

import json
import sys
from collections import defaultdict
from pathlib import Path

from shapely import LineString, MultiLineString, Point, Polygon, box, line_merge, union_all
from shapely.ops import polygonize

from basemap import parts
from catalogue import MAPS, polyline, write_json

CENTRES = {
    'barcelona': box(2.054, 41.303, 2.241, 41.465),
    'madrid': box(-3.77, 40.346, -3.523, 40.487),
}
ROAD = {
    'motorway': 'express', 'trunk': 'express', 'primary': 'large',
    'secondary': 'large', 'tertiary': 'small', 'motorway_link': 'small',
    'trunk_link': 'small', 'primary_link': 'small', 'secondary_link': 'small',
    'unclassified': 'local', 'residential': 'local', 'living_street': 'local',
    'tertiary_link': 'local',
}


def streets(folder):
    layers = {name: defaultdict(list) for name in CENTRES}
    with (folder / 'spain.osm.ndjson').open(encoding='utf8') as stream:
        for line in stream:
            _, area, kind, _, _, _, nodes = json.loads(line)
            if not area:
                continue
            category = ROAD.get(kind, kind)
            points = [(n[1] / 100000, n[2] / 100000) for n in nodes]
            if category == 'local' and not CENTRES[area].contains(Point(points[0])):
                continue
            if category in ('green', 'water'):
                if len(points) < 4 or points[0] != points[-1] or Polygon(points).area < 0.0000014:
                    continue
            layers[area][category].append(points)
    for name, layer in layers.items():
        data = {}
        coast = layer.pop('coast', None)
        if coast:
            frame = box(1.97, 41.27, 2.3, 41.52)
            cut = MultiLineString(coast).intersection(frame)
            lands = polygonize(union_all([frame.boundary, cut]))
            mainland = next(land for land in lands if land.contains(Point(2.16, 41.395)))
            if mainland.area > 0.9 * frame.area:
                raise RuntimeError('No se pudo reconstruir el litoral')
            data['frame'] = list(frame.bounds)
            data['land'] = [polyline(mainland.exterior.coords, 0.000044)]
        for kind, lines in layer.items():
            merged = line_merge(MultiLineString(lines))
            data[kind] = [polyline(ln.coords, 0.00008 if kind == 'local' else 0.000061)
                          for ln in parts(merged) if ln.length > 0.00018]
        write_json(MAPS / (name + '.json'), data)


if __name__ == '__main__':
    streets(Path(sys.argv[1]))
