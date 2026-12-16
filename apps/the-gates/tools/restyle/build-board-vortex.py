"""Board removal swirl in the v6 portal style (user 2026-12-09: "use the old one just restyle it
in the new style").

Takes the old base-tier portal swirl (gates-base/base-portal-layers-v1.png, atlas region
portal-vortex) and keeps its shapes and shading, but remaps its colours onto the v6 multiplier
palette (multiplier-v6/ring.webp gold, disc.webp steel blue): every pixel is classed as gold arm,
blue arm/background, highlight or outline, and its luminance, stretched over that class's range,
picks a colour off the matching v6 ramp. Output is the disc's 477 px box.

usage: python3 tools/restyle/build-board-vortex.py
"""
import json
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'static', 'assets', 'the-gates')
SRC = os.path.join(ROOT, 'gates-base', 'base-portal-layers-v1.png')
BOX = (937, 60, 937 + 771, 60 + 757)  # gate-base.atlas / symbols-base.atlas portal-vortex bounds
OUT_DIR = os.path.join(ROOT, 'board-portal')
SIZE = 477  # multiplier-v6/disc.webp

# v6 ramps (dark -> light), sampled from multiplier-v6 ring.webp and disc.webp.
GOLD = [(110, 60, 16), (176, 108, 34), (218, 152, 58), (238, 182, 82), (252, 214, 128)]
BLUE = [(4, 10, 38), (10, 28, 84), (28, 62, 140), (52, 100, 182), (120, 160, 220)]


def ramp(stops, t):
    stops = np.array(stops, float)
    x = t * (len(stops) - 1)
    i = np.clip(np.floor(x).astype(int), 0, len(stops) - 2)
    f = (x - i)[..., None]
    return stops[i] * (1 - f) + stops[i + 1] * f


def rank(values):
    """Luminance stretched linearly over the class's 2-98% range, so flat cel bands stay flat."""
    if values.size == 0:
        return values
    lo, hi = np.percentile(values, [2, 98])
    return np.clip((values - lo) / max(1e-6, hi - lo), 0, 1)


def main():
    img = np.asarray(Image.open(SRC).convert('RGBA').crop(BOX), float)
    rgb, alpha = img[..., :3], img[..., 3]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    out = rgb.copy()
    gold = (r > b + 40) & (g > b + 20)
    white = (~gold) & (r > 200) & (g > 200) & (b > 200)
    outline = (~gold) & (~white) & (lum < 8)
    blue = ~(gold | white | outline)
    for mask, stops in ((gold, GOLD), (blue, BLUE)):
        out[mask] = ramp(stops, rank(lum[mask]))
    out[white] = (255, 240, 205)  # glossy highlights go warm cream, like the ring's shine
    out[outline] = (8, 6, 22)  # the v6 dark outline
    res = np.dstack([out, alpha]).round().clip(0, 255).astype(np.uint8)
    os.makedirs(OUT_DIR, exist_ok=True)
    Image.fromarray(res, 'RGBA').resize((SIZE, SIZE), Image.LANCZOS).save(
        os.path.join(OUT_DIR, 'vortex.webp'), 'WEBP', quality=90, alpha_quality=95, method=6
    )
    # The v6 ring carries a flat 55% black centre shade (for the multiplier plaque); on the board
    # it would dull the swirl, so the board copy drops it. Opaque outline pixels are kept.
    ring = np.asarray(Image.open(os.path.join(ROOT, 'multiplier-v6', 'ring.webp')).convert('RGBA')).copy()
    shade = (ring[..., 3] < 200) & (ring[..., :3].max(axis=2) < 16)
    ring[shade, 3] = 0
    Image.fromarray(ring, 'RGBA').save(
        os.path.join(OUT_DIR, 'ring.webp'), 'WEBP', quality=90, alpha_quality=95, method=6
    )
    with open(os.path.join(OUT_DIR, 'provenance.json'), 'w') as f:
        json.dump(
            {
                'vortex.webp': {
                    'source': 'gates-base/base-portal-layers-v1.png region portal-vortex',
                    'restyle': 'luminance remap onto multiplier-v6 gold/blue ramps (Figma 11901:24243)',
                    'tool': 'tools/restyle/build-board-vortex.py',
                },
                'ring.webp': {
                    'source': 'multiplier-v6/ring.webp (Figma 11901:24245)',
                    'restyle': 'centre shade (dark, alpha < 200) removed so the swirl shows at full colour',
                    'tool': 'tools/restyle/build-board-vortex.py',
                },
            },
            f,
            indent=2,
        )
        f.write('\n')
    print('board-portal/vortex.webp', SIZE)


if __name__ == '__main__':
    main()
