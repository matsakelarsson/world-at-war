"""Generate site/relief.webp from Natural Earth's public-domain shaded relief.

Download https://naturalearth.s3.amazonaws.com/50m_raster/SR_50M.zip and run
python3 tools/build-relief.py /path/to/SR_50M.zip with NumPy and Pillow installed.

The output is a plain longitude/latitude grid over the whole world from
NORTH to SOUTH (tools/build.mjs passes the bounds to the site, and
site/globe.js samples it for each pixel of the globe).
"""

import io
from pathlib import Path
import sys
from zipfile import ZipFile

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
# Pixels per degree. The source has 30; 15 is about 7.4 km north to south,
# close to the atlas scale the site fades the relief in at.
PER_DEGREE = 15
# Latitudes covered: the Arctic islands to Cape Horn. Antarctica stays flat.
NORTH, SOUTH = 84, -56

with ZipFile(sys.argv[1]) as archive:
    dx, _, _, dy, west, north = map(float, archive.read("SR_50M.tfw").split())
    with Image.open(io.BytesIO(archive.read("SR_50M.tif"))) as source:
        raster = np.asarray(source, dtype=np.float32)

# The world file gives pixel centres; the source grid starts at 180°W, 90°N.
per_source = round(1 / dx)
assert round(-1 / dy) == per_source and round(west + dx / 2) == -180 and round(north - dy / 2) == 90
row0 = round((90 - NORTH) * per_source)
row1 = round((90 - SOUTH) * per_source)
block = per_source // PER_DEGREE
assert block * PER_DEGREE == per_source
crop = raster[row0:row1]
# Average each block of source pixels into one output pixel.
shade = crop.reshape(crop.shape[0] // block, block, crop.shape[1] // block, block).mean(axis=(1, 3))

# Water is flat grey (206) in the source. Keep that tone and nearby
# lowland values transparent so the map colours carry through.
shadow = np.clip((199 - shade) * 0.69, 0, 77)
highlight = np.clip((shade - 213) * 1.12, 0, 46)

# A small set of opacity levels keeps the transparent WebP compact.
step = 14
shadow_alpha = (np.rint(shadow / step) * step).astype(np.uint8)
highlight_alpha = (np.rint(highlight / step) * step).astype(np.uint8)
tones = np.where((shadow_alpha > 0)[..., None], [24, 34, 47], [252, 248, 232]).astype(np.uint8)
rgba = np.dstack((tones, shadow_alpha + highlight_alpha))
Image.fromarray(rgba).save(ROOT / "site" / "relief.webp", lossless=True, quality=95, method=6)
print(f"site/relief.webp {rgba.shape[1]}x{rgba.shape[0]}, {NORTH}°N to {-SOUTH}°S")
