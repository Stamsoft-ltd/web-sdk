"""Give every board card the same shape and rim (user 2026-12-08: "round of different cells should
be the same").

The 12 cards (restyle/cards/*.webp, 440x360 @2x) came from three Figma tile styles with different
corner radii and rim widths. This keeps each card's own interior (everything 14 px in from the
edge, extended outward to the new edge) and redraws one common outline: a rounded rectangle
1.5 px in from the canvas edge, radius 22 px, with the same dark-gold-dark rim profile on all.

usage: python3 tools/restyle/normalize-card-rims.py static/assets/the-gates/restyle/cards
"""
import glob
import os
import sys
import numpy as np
from PIL import Image

W, H = 440, 360
INSET, RADIUS, KEEP = 1.5, 22.0, 14
SS = 4  # supersampling for the anti-aliased edge
# Rim profile by depth (px from the outer edge): dark line, gold band (lit in the middle), dark line.
DARK = np.array([24, 14, 4], float)
GOLD_EDGE = np.array([150, 118, 66], float)
GOLD_MID = np.array([214, 176, 104], float)


# Corner pixels sample from a rounded interior box (radius CORNER) so the old, rounder rims never
# leak in. Key and Wild had near-square corners (and the Key a gem in its corner): plain clamp.
CORNER = 44.0
TIGHT = {'key': (9, 0.0), 'wild': (9, 0.0)}


def interior_lookup(xs, ys, keep, corner):
    """Source pixel for every output pixel: the nearest point inside the kept interior box."""
    px = np.clip(xs, keep + 0.5, W - keep - 0.5)
    py = np.clip(ys, keep + 0.5, H - keep - 0.5)
    if corner:
        cx = np.clip(px, keep + corner, W - keep - corner)
        cy = np.clip(py, keep + corner, H - keep - corner)
        dx, dy = px - cx, py - cy
        r = np.hypot(dx, dy)
        k = np.where(r > corner - 1, (corner - 1) / np.maximum(r, 1e-6), 1)
        px, py = cx + dx * k, cy + dy * k
    return py.astype(int), px.astype(int)


def depth(xs, ys):
    """Distance inside the rounded rectangle (negative outside)."""
    cx, cy = W / 2, H / 2
    hx, hy = W / 2 - INSET - RADIUS, H / 2 - INSET - RADIUS
    qx, qy = np.abs(xs - cx) - hx, np.abs(ys - cy) - hy
    outside = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0)
    return RADIUS - outside


def rim_colour(d):
    """RGB and blend weight of the rim at depth d (weight 0 = card interior)."""
    rgb = np.zeros(d.shape + (3,))
    w = np.zeros(d.shape)
    dark1 = d < 1.6
    gold = (d >= 1.6) & (d < 5.4)
    dark2 = (d >= 5.4) & (d < 6.6)
    fade = (d >= 6.6) & (d < 7.6)
    rgb[dark1] = DARK
    w[dark1] = 1
    t = np.clip(1 - np.abs((d - 3.5) / 1.9), 0, 1)[..., None]
    rgb[gold] = (GOLD_EDGE + (GOLD_MID - GOLD_EDGE) * t)[gold]
    w[gold] = 1
    rgb[dark2] = DARK
    w[dark2] = 1
    rgb[fade] = DARK
    w[fade] = (7.6 - d[fade])
    return rgb, w


def main(folder):
    ys, xs = np.mgrid[0:H, 0:W] + 0.5
    d = depth(xs, ys)
    # Coverage of the shape, supersampled.
    sy, sx = (np.mgrid[0:H * SS, 0:W * SS] + 0.5) / SS
    cover = (depth(sx, sy) > 0).reshape(H, SS, W, SS).mean((1, 3))
    rim, weight = rim_colour(d)
    for path in sorted(glob.glob(os.path.join(folder, '*.webp'))):
        name = os.path.basename(path)[:-5]
        keep, corner = TIGHT.get(name, (KEEP, CORNER))
        iy, ix = interior_lookup(xs, ys, keep, corner)
        src = np.asarray(Image.open(path).convert('RGBA'), float)
        base = src[iy, ix, :3]
        rgb = base * (1 - weight[..., None]) + rim * weight[..., None]
        out = np.dstack([rgb, cover * 255]).round().clip(0, 255).astype(np.uint8)
        Image.fromarray(out, 'RGBA').save(path, 'WEBP', quality=90, alpha_quality=95, method=6)
        print(os.path.basename(path))


if __name__ == '__main__':
    main(sys.argv[1])
