"""Aggregate NOAA ETOPO elevation samples into a compact, shaded Mercator DEM."""

import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from tifffile import imread

from catalogue import MAPS


def terrain(folder):
    source = np.hstack([imread(folder / f'N45{part}.tif') for part in ('W015', 'E000')])
    assert source.shape == (3600, 7200)
    width, height = 1152, 960
    lng = np.linspace(-10.5, 5.5, width)
    south, north = np.arcsinh(np.tan(np.deg2rad([34.5, 45])))
    lat = np.rad2deg(np.arctan(np.sinh(np.linspace(north, south, height))))
    y, x = np.meshgrid((45 - lat) * 240, (lng + 15) * 240, indexing='ij')
    samples = map_coordinates(gaussian_filter(source, sigma=1.2), [y, x], order=1)
    land = np.maximum(0, samples)
    dy, dx = np.gradient(land)
    prominence = land - gaussian_filter(land, 6)
    tilt = np.hypot(dy, dx)
    shade = (0.0025 * land + 0.025 * tilt + 0.013 * prominence + 0.016 * (dy - dx))
    # Fade out at the edges of the extract.
    mask = np.minimum.reduce([x - 4.5 * 240, 20.5 * 240 - x, y, 10.5 * 240 - y])
    relief = np.rint(np.clip(shade, 0, 15) * np.clip(mask / 170, 0, 1)).astype('uint8')
    packed = (relief[:, ::2] << 4) + relief[:, 1::2]
    packed.tofile(MAPS / 'relieve.bin')


if __name__ == '__main__':
    terrain(Path(sys.argv[1]))
