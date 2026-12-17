"""Find a small directed subgraph covering all origin/destination pairs in Tramo."""

import json
import sys
import unicodedata
from array import array
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

from catalogue import MAPS, SRC, catalogue, polyline, write_json


def normal(text):
    return unicodedata.normalize('NFKD', text.lower()).encode('ascii', 'ignore').decode()


def load(files):
    points = {}
    seen = set()
    xy = array('i')
    accessible = bytearray()
    starts = array('i')
    ends = array('i')
    speeds = bytearray()
    streets = defaultdict(set)
    for path in files:
        with path.open(encoding='utf8') as stream:
            for line in stream:
                way, area, kind, name, direction, speed, nodes = json.loads(line)
                if way in seen or not speed:
                    continue
                seen.add(way)
                if direction == -1:
                    nodes.reverse()
                prev = None
                for ref, lon, lat in nodes:
                    index = points.setdefault(ref, len(points))
                    if index == len(accessible):
                        xy.extend([lon, lat])
                        accessible.append(0)
                    if kind not in ('motorway', 'trunk') and not kind.endswith('_link'):
                        accessible[index] = 1
                        if area == 'barcelona' and name:
                            streets[normal(name)].add(index)
                    if prev is not None and prev != index:
                        starts.append(prev)
                        ends.append(index)
                        speeds.append(speed)
                        if not direction:
                            starts.append(index)
                            ends.append(prev)
                            speeds.append(speed)
                    prev = index
    print(len(points), 'nodos,', len(starts), 'arcos')
    coords = np.frombuffer(xy, dtype=np.int32).reshape(-1, 2) / 100000
    return (coords, np.frombuffer(starts, dtype=np.int32), np.frombuffer(ends, dtype=np.int32),
            np.frombuffer(speeds, dtype=np.uint8), np.frombuffer(accessible, dtype=np.uint8), streets)


def lengths(xy, a, b):
    """Equirectangular approximation on individual short edges, in metres."""
    cos = np.cos(np.deg2rad(0.5 * (xy[a, 1] + xy[b, 1])))
    return np.hypot((xy[a, 0] - xy[b, 0]) * cos, xy[a, 1] - xy[b, 1]) * 111195


def graph(xy, a, b, speeds):
    costs = np.maximum(0.001, 3.6 * lengths(xy, a, b) / speeds)
    # Parallel edges count once. Preserve the fastest.
    order = np.lexsort((costs, b, a))
    order = order[np.r_[True, (np.diff(a[order]) != 0) | (np.diff(b[order]) != 0)]]
    return csr_matrix((costs[order], (a[order], b[order])), shape=(len(xy), len(xy)))


def entrances(g, xy, accessible, streets, folder):
    _, groups = connected_components(g, directed=True, connection='strong')
    permitted = (groups == np.bincount(groups).argmax()) & (accessible > 0)
    indices = np.flatnonzero(permitted)
    factors = np.array([84000, 111195])
    tree = cKDTree(xy[indices] * factors)
    snapped = []
    report = []
    for p in catalogue():
        target = np.array([p['lng'], p['lat']])
        match = [i for i in streets.get(normal(p.get('street', '')), ()) if permitted[i]]
        if match:
            candidates = np.array(sorted(match))
            idx = np.linalg.norm((xy[candidates] - target) * factors, axis=1).argmin()
            node = int(candidates[idx])
        else:
            node = int(indices[tree.query(target * factors)[1]])
        delta = np.linalg.norm((xy[node] - target) * factors)
        place = p.get('street', p['city'])
        report.append([place, float(xy[node, 1]), float(xy[node, 0]), round(delta)])
        if delta > 100 or ('street' in p and not match):
            print(place, f'{delta:.0f} m', xy[node], 'street match:', bool(match))
        if node in snapped:
            raise ValueError(f'Se repite el acceso para {p}')
        snapped.append(node)
    write_json(folder / 'entrances.json', report)
    return snapped


def collect(g, anchors):
    out = defaultdict(set)
    incoming = defaultdict(set)
    for i, origin in enumerate(anchors):
        _, prev = dijkstra(g, indices=origin, directed=True, return_predecessors=True)
        visited = {origin}
        for target in anchors:
            end = target
            while end not in visited:
                visited.add(end)
                start = int(prev[end])
                if start < 0:
                    raise RuntimeError(f'No existe ruta entre {origin} y {target}')
                out[start].add(end)
                incoming[end].add(start)
                end = start
        if (i + 1) % 10 == 0:
            print(i + 1, 'orígenes calculados')
    return out, incoming


def compact(g, xy, anchors, out, incoming):
    # Keep every dock and every fork. Collapse linear one- and two-way chains.
    forks = dict.fromkeys(anchors)
    for node in sorted(out):
        bidirectional = len(out[node]) == 2 and out[node] == incoming[node]
        linear = len(out[node]) == len(incoming[node]) == 1
        if not (bidirectional or linear):
            forks[node] = None
    ids = {node: i for i, node in enumerate(forks)}
    full, coarse = [], []
    for node in ids:
        for first in sorted(out[node]):
            route = [node, first]
            while route[-1] not in ids:
                options = out[route[-1]] - {route[-2]}
                if not options:
                    raise RuntimeError('Cadena sin salida')
                route.append(next(iter(options)))
            source = np.asarray(route[:-1])
            target = np.asarray(route[1:])
            metres = round(float(lengths(xy, source, target).sum()))
            ms = round(float(g[source, target].sum()) * 1000)
            edge = [ids[node], ids[route[-1]], metres, ms]
            line = xy[route]
            fine = 0.000035 if metres < 5000 else 0.00024
            full.append([*edge, polyline(line, fine)])
            coarse.append([*edge, polyline(line, 0.005)])
    print(len(out), 'nodos con tráfico,', len(ids), 'nodos retenidos,', len(full), 'tramos')
    write_json(MAPS / 'red.json', full)
    write_json(SRC / 'roadbook.json', coarse)


if __name__ == '__main__':
    folder = Path(sys.argv[1])
    paths = [folder / f'{region}.osm.ndjson' for region in ('spain', 'languedoc')]
    xy, a, b, speeds, accessible, streets = load(paths)
    network = graph(xy, a, b, speeds)
    del a, b, speeds
    anchors = entrances(network, xy, accessible, streets, folder)
    del accessible, streets
    out, incoming = collect(network, anchors)
    compact(network, xy, anchors, out, incoming)
