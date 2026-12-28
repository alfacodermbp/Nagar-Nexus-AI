"""Run with rasterio and numpy from repository root."""

import gzip
import json
from pathlib import Path

import numpy as np
import rasterio as r
from rasterio.windows import from_bounds

tile = "Copernicus_DSM_COG_10_N26_00_E080_00_DEM"
url = f"https://copernicus-dem-30m.s3.amazonaws.com/{tile}/{tile}.tif"
with (
    r.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT=40),
    r.open(url) as d,
):
    assert d.crs.to_epsg() == 4326
    window = from_bounds(80.26, 26.425, 80.40, 26.535, d.transform)
    a = d.read(1, window=window, masked=True)
    assert a.shape == (396, 504) and not a.mask.any() and np.isfinite(a).all()
    z = np.asarray(a).reshape(132, 3, 168, 3).mean((1, 3))
    slope = np.hypot(*np.gradient(z, 110800 * 0.11 / 132, 99600 * 0.14 / 168)) * 100
    raw = json.dumps(
        np.stack([z * 10, slope * 10], axis=-1).round().astype(int).tolist(),
        separators=(",", ":"),
    ).encode()
    Path("services/api/terrain.json.gz").write_bytes(gzip.compress(raw, mtime=0))
    print(z.shape, z.min(), z.max())
