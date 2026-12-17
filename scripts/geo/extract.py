"""Stream Geofabrik extracts. Do not copy raw input or temporary files into the app."""

import json
import sys
from pathlib import Path

import osmium as osm

from catalogue import catalogue

SPEED = {
    'motorway': 90, 'trunk': 78, 'primary': 65, 'secondary': 53,
    'tertiary': 39, 'unclassified': 27, 'residential': 21, 'living_street': 14,
    'motorway_link': 49, 'trunk_link': 44, 'primary_link': 39, 'secondary_link': 30,
    'tertiary_link': 29,
}
GREEN = [('leisure', 'park'), ('leisure', 'garden'), ('natural', 'wood'), ('landuse', 'forest')]
WATER = [('natural', 'coastline'), ('natural', 'water'), ('waterway', 'river')]
ZOOM_AREAS = [('barcelona', 1.94, 41.25, 2.35, 41.57), ('madrid', -3.87, 40.24, -3.43, 40.59)]


def extract(path):
    # Include neighbourhood streets at the docks, interurban roads elsewhere.
    cells = {(int(p['lng'] * 40) + dx, int(p['lat'] * 40) + dy)
             for p in catalogue() for dx in range(-1, 2) for dy in range(-1, 2)}
    tags = [('highway', k) for k in SPEED] + GREEN + WATER
    reader = (osm.FileProcessor(path, osm.osm.NODE | osm.osm.WAY)
              .with_locations('sparse_file_array')
              .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
              .with_filter(osm.filter.TagFilter(*tags)))
    with path.with_suffix('.ndjson').open('w', encoding='utf8') as out:
        count = 0
        for way in reader:
            if len(way.nodes) < 2 or not way.nodes[0].location.valid():
                continue
            lon, lat = way.nodes[0].lon, way.nodes[0].lat
            if lat < 35.9 or lat > 44.1 or lon < -10 or lon > 4.35:
                continue
            region = next((name for name, a, b, c, d in ZOOM_AREAS if a < lon < c and b < lat < d), '')
            kind = way.tags.get('highway')
            direction = 0
            name = ''
            speed = SPEED.get(kind, 0)
            if speed:
                if speed < 40 and not kind.endswith('_link') and not region and (int(lon * 40), int(lat * 40)) not in cells:
                    continue
                if way.tags.get('area') == 'yes' or any(
                    way.tags.get(k) in ('no', 'private') for k in ('motor_vehicle', 'vehicle', 'access')
                ):
                    continue
                oneway = way.tags.get('oneway')
                if oneway == '-1':
                    direction = -1
                elif oneway in ('yes', 'true', '1') or (not oneway and (
                    way.tags.get('junction') == 'roundabout' or kind == 'motorway'
                )):
                    direction = 1
                limit = way.tags.get('maxspeed', '')
                if limit.isdecimal() and int(limit) > 0:
                    speed = min(speed, int(limit))
                if region:
                    name = way.tags.get('name', '')
                elif kind == 'motorway':
                    name = way.tags.get('ref', '')
            elif region:
                kind = 'green' if any(way.tags.get(k) == v for k, v in GREEN) else (
                    'coast' if way.tags.get('natural') == 'coastline' else
                    'river' if way.tags.get('waterway') == 'river' else 'water'
                )
            else:
                continue
            points = [[n.ref, round(n.location.x / 100), round(n.location.y / 100)]
                      for n in way.nodes if n.location.valid()]
            if len(points) == len(way.nodes):
                out.write(json.dumps([way.id, region, kind, name, direction, speed, points],
                                     ensure_ascii=False, separators=(',', ':')) + '\n')
                count += 1
                if count % 100000 == 0:
                    print(path.name, count, flush=True)
        print(path.name, count, flush=True)


if __name__ == '__main__':
    for name in sys.argv[1:]:
        extract(Path(name))
