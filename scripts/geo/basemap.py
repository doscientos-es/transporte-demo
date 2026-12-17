"""Build small-scale layers from public-domain Natural Earth vector data."""

import sys
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

import shapefile
from shapely import box, make_valid
from shapely.geometry import shape

from catalogue import MAPS, SRC, polyline, write_json

EXTENT = box(-18, 30, 11, 51)


def records(folder, name):
    with ZipFile(folder / (name + '.zip')) as z:
        files = {f[-3:]: BytesIO(z.read(f)) for f in z.namelist() if f[-3:] in ('dbf', 'shp', 'shx')}
    with shapefile.Reader(**files) as reader:
        for record in reader.iterShapeRecords(bbox=EXTENT.bounds):
            if not record.shape.points:
                continue
            geom = shape(record.shape.__geo_interface__)
            if not geom.is_valid:
                geom = make_valid(geom)
            clipped = geom.intersection(EXTENT)
            if not clipped.is_empty:
                yield record.record, clipped


def parts(geom):
    if hasattr(geom, 'geoms'):
        for geometry in geom.geoms:
            yield from parts(geometry)
    elif geom.geom_type == 'Polygon':
        yield geom.exterior
    elif geom.geom_type == 'LineString':
        yield geom


def build(folder):
    layers = {}
    fallback = {}
    for layer, source, tolerance in (
        ('land', 'land', 0.0015),
        ('borders', 'admin_0_boundary_lines_land', 0.0045),
        ('regions', 'admin_1_states_provinces_lines', 0.007),
        ('urban', 'urban_areas', 0.002),
        ('rivers', 'rivers_lake_centerlines', 0.0035),
        ('lakes', 'lakes', 0.0025),
        ('roads', 'roads', 0.002),
    ):
        shapes = []
        for record, geom in records(folder, source):
            if layer == 'urban' and record.area_sqkm < 9:
                continue
            if layer == 'roads' and record.type not in ('Major Highway', 'Secondary Highway'):
                continue
            for line in parts(geom):
                if line.length > 0.008:
                    shapes.append(polyline(line.coords, tolerance))
                if layer in ('land', 'borders') and line.length > 0.2:
                    fallback.setdefault(layer, []).append(polyline(line.coords, 0.018))
        print(layer, len(shapes))
        layers[layer] = shapes
    cities = []
    for record, geom in records(folder, 'populated_places'):
        name = record.NAME_ES or record.NAME
        cities.append([name, round(geom.x, 4), round(geom.y, 4), record.POP_MAX])
    layers['cities'] = sorted(cities, key=lambda city: -city[3])
    write_json(MAPS / 'iberia.json', layers)
    write_json(SRC / 'land.json', fallback)


if __name__ == '__main__':
    build(Path(sys.argv[1]))
