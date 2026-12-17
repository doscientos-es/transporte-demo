"""Download and verify the dated inputs for rebuilding the Tramo map, on demand only."""

import hashlib
import shutil
import sys
import urllib.request
from pathlib import Path
from tempfile import NamedTemporaryFile

GEOFABRIK = 'https://download.geofabrik.de/europe/'
ETOPO = 'https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_surface_elev_gtif/'
EARTH = 'https://naturalearth.s3.amazonaws.com/10m_'
FILES = {
    'spain.osm.pbf': (GEOFABRIK + 'spain/spain-261216.osm.pbf',
                       'a9f0ab1277f1e56b116f09bee840d8e77f89ee2f42691887014b3bffc04b0ad1'),
    'languedoc.osm.pbf': (GEOFABRIK + 'france/languedoc-roussillon/languedoc-roussillon-261216.osm.pbf',
                           '2ad68f33e227bfa91e132e2ac60823f1a7c4ebd8bebfb7708fae0a683f0e7a80'),
    'N45W015.tif': (ETOPO + 'ETOPO_2022_v1_15s_N45W015_surface.tif',
                     '4accf0190b62f20c2adc1bf29bd4ee98ddd1be885745276f2476b0d941e0d195'),
    'N45E000.tif': (ETOPO + 'ETOPO_2022_v1_15s_N45E000_surface.tif',
                     '86f7ba59e904807fee7e035ada1ad8e761fd89d658574e91efa9e0e727f8d5d0'),
}
for kind, inputs in {
    'physical': {
        'land': 'e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc',
        'rivers_lake_centerlines': 'ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38',
        'lakes': '0803a06f9c3cb4671d89b68c48b142aad9366ba40f665245e12a913fbc61722a',
    },
    'cultural': {
        'admin_0_boundary_lines_land': '16ead035f539c8b6c23650c5845d86ad3556553e7456bdf9b4730210f26aacbe',
        'admin_1_states_provinces_lines': '86acd56ce6c0e47f5fa79725591533b5766f26d6ed1437b086f2b8d4028fe456',
        'populated_places': 'cd149186f03d2603e0410da399b980a4357d0ac32d3a2305a49ed3dffcc41d7b',
        'urban_areas': '2c593114e954ce1adb297ddee5465f05d9e81fa0a26deb13f8500d58a00d7051',
        'roads': '880b235383a1e1ccf33f4ea6f82b6755a2ffbce07e3974e412b43e88fe954ae9',
    },
}.items():
    for layer, digest in inputs.items():
        FILES[layer + '.zip'] = (f'{EARTH}{kind}/ne_10m_{layer}.zip', digest)


def check(path, expected):
    with path.open('rb') as stream:
        actual = hashlib.file_digest(stream, 'sha256').hexdigest()
    if actual != expected:
        raise ValueError(f'La fuente ha cambiado. SHA-256 de {path.name}: {actual}')


def download(folder):
    folder.mkdir(parents=True, exist_ok=True)
    for name, (url, digest) in FILES.items():
        path = folder / name
        if path.exists():
            check(path, digest)
        else:
            print('Descargando', url, flush=True)
            with NamedTemporaryFile(dir=folder, delete_on_close=False) as temp:
                with urllib.request.urlopen(url, timeout=120) as response:
                    shutil.copyfileobj(response, temp, length=1024 * 1024)
                temp.close()
                temp_path = Path(temp.name)
                check(temp_path, digest)
                temp_path.rename(path)
        print(name, 'verificado', flush=True)


if __name__ == '__main__':
    download(Path(sys.argv[1]))
