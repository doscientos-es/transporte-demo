"""Helpers for rebuilding the static cartographic assets. Run from repository root."""

import json
import subprocess
from pathlib import Path

from shapely import LineString

ROOT = Path(__file__).resolve().parents[2]
MAPS = ROOT / 'public/maps'
SRC = ROOT / 'src/geo'
MAPS.mkdir(parents=True, exist_ok=True)

def catalogue():
    code = ("import { places, barcelonaRound } from './src/geo/places.ts';"
            "console.log(JSON.stringify([...places,...barcelonaRound]))")
    return json.loads(subprocess.check_output(
        ['node', '--experimental-strip-types', '--input-type=module', '-e', code],
        cwd=ROOT, encoding='utf8',
    ))


def write_json(path, data):
    text = json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    path.write_text(text + '\n', encoding='utf8')
    print(f'{path.name}: {len(text)/1024:.1f} KiB')


def polyline(points, tolerance=0):
    """Delta pairs in longitude/latitude order. Precision 1e-5 degrees."""
    if tolerance > 0 and len(points) > 2:
        points = LineString(points).simplify(tolerance, preserve_topology=False).coords
    parts, last = [], [0, 0]
    for pair in points:
        for i, value in enumerate(pair):
            current = round(value * 100000)
            d = current - last[i]
            last[i] = current
            v = d * 2 if d >= 0 else -d * 2 - 1
            while v >= 32:
                parts.append(chr(95 + (v & 31)))
                v >>= 5
            parts.append(chr(v + 63))
    return ''.join(parts)
