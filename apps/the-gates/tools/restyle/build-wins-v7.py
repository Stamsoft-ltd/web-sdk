"""Win screens v7 (Figma section 11932:158358 "Win screens", 2026-12-09).

The bonus-won look applied to the six win tiers: tier-coloured wings either side of the shared
blue hexagon banner (bonus-v7/banner.webp), a shared WIN mark on the banner, the tier word above
it and the shared frame_1 plate below (bonus-v7/spins-plate.webp), with the amount drawn live.

Each Figma layer is an image fill with object-fit: contain inside its node box, so every layer
ships at its box size @2x with the raw image contained and centred (checked against the node
exports: mean RGB error 0.5-3.8 over the export background). Right wings are the left wing
mirrored (the design flips the same image). Sweet alone tints its banner: a #1E8FE0 hexagon in
colour blend mode (node 11932:158524), baked into wins-v7/sweet/banner.webp.

usage: python3 tools/restyle/build-wins-v7.py
"""
import hashlib
import json
import os

import numpy as np
from PIL import Image, ImageDraw, ImageOps

SRC = 'tools/restyle/source/wins-v7/'
OUT = 'static/assets/the-gates/wins-v7/'
S = 2  # @2x
TIERS = ('sweet', 'wild', 'epic', 'mythic', 'legendary', 'max')
# Figma node boxes (1200x670 stage).
WING = {t: (267, 276) for t in TIERS} | {'max': (398, 412)}
WING_RIGHT = {t: (267, 276) for t in TIERS} | {'max': (401, 414)}
TITLE = {
    'sweet': (564, 235),
    'wild': (527, 220),
    'epic': (509, 212),
    'mythic': (640, 250),
    'legendary': (798, 285),
    'max': (733, 327),
}
WIN = (420, 150)
BANNER = (302, 261.587890625, 600, 233.8235321044922)
SWEET_TINT = (350, 316, 500, 118, (0x1E, 0x8F, 0xE0))


def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'WEBP', quality=90, alpha_quality=95, method=6)


def contain(path, size):
    """The fill as Figma draws it: contained and centred in the node box, @2x."""
    im = Image.open(path).convert('RGBA')
    w, h = round(size[0] * S), round(size[1] * S)
    k = min(w / im.width, h / im.height)
    iw, ih = round(im.width * k), round(im.height * k)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    out.alpha_composite(im.resize((iw, ih), Image.LANCZOS), ((w - iw) // 2, (h - ih) // 2))
    return out


def colour_blend(base, colour, mask):
    """CSS/Figma `color` blend: the tint's hue and saturation at the base's luminosity."""
    rgb = base[..., :3] / 255.0
    lum = lambda c: 0.3 * c[..., 0] + 0.59 * c[..., 1] + 0.11 * c[..., 2]
    tint = np.broadcast_to(np.array(colour) / 255.0, rgb.shape)
    c = tint + (lum(rgb) - lum(tint))[..., None]
    l = lum(c)[..., None]
    n = c.min(axis=-1, keepdims=True)
    x = c.max(axis=-1, keepdims=True)
    c = np.where(n < 0, l + (c - l) * l / np.maximum(l - n, 1e-6), c)
    c = np.where(x > 1, l + (c - l) * (1 - l) / np.maximum(x - l, 1e-6), c)
    out = base.copy()
    m = mask[..., None]
    out[..., :3] = np.clip(rgb * (1 - m) + np.clip(c, 0, 1) * m, 0, 1) * 255
    return out


def sweet_banner():
    banner = Image.open('static/assets/the-gates/bonus-v7/banner.webp').convert('RGBA')
    bx, by, bw, bh = BANNER
    tx, ty, tw, th, colour = SWEET_TINT
    # Tint hexagon M0 59 L34 0 H466 L500 59 L466 118 H34 Z, in banner texture pixels.
    sx, sy = banner.width / bw, banner.height / bh
    pts = [(0, 59), (34, 0), (466, 0), (500, 59), (466, 118), (34, 118)]
    mask = Image.new('L', banner.size, 0)
    ImageDraw.Draw(mask).polygon([((tx - bx + px) * sx, (ty - by + py) * sy) for px, py in pts], fill=255)
    out = colour_blend(np.asarray(banner).astype(np.float64), colour, np.asarray(mask) / 255.0)
    return Image.fromarray(out.round().astype(np.uint8), 'RGBA')


def main():
    for tier in TIERS:
        wing_src = f'{SRC}{tier}/wing-left.png' if tier == 'sweet' else f'{SRC}raw/{tier}-wing-a.png'
        save(contain(wing_src, WING[tier]), f'{OUT}{tier}/wing-left.webp')
        save(ImageOps.mirror(contain(wing_src, WING_RIGHT[tier])), f'{OUT}{tier}/wing-right.webp')
        save(contain(f'{SRC}{tier}/text-tier.png', TITLE[tier]), f'{OUT}{tier}/text-tier.webp')
    save(contain(f'{SRC}sweet/text-win.png', WIN), f'{OUT}text-win.webp')
    save(sweet_banner(), f'{OUT}sweet/banner.webp')
    files = {}
    for root, _, names in os.walk(OUT):
        for n in sorted(names):
            if n.endswith('.webp'):
                p = os.path.join(root, n)
                files[os.path.relpath(p, OUT)] = hashlib.sha256(open(p, 'rb').read()).hexdigest()
    json.dump(
        {
            'source': 'Figma 11932:158358 "Win screens" (Sweet 11932:158359, Wild 158527, Epic 158693, Mythic 158859, Legendary 159025, Max 159191)',
            'date': '2026-12-09',
            'builder': 'tools/restyle/build-wins-v7.py',
            'method': 'Raw Figma fills contained in their node boxes @2x (WebP q90); right wing = mirrored left; Sweet banner = bonus-v7 banner with the #1E8FE0 colour-blend hexagon baked in. Banner and plate are shared with bonus-v7; the amount is drawn live.',
            'sha256': dict(sorted(files.items())),
        },
        open(f'{OUT}provenance.json', 'w'),
        indent='\t',
    )
    print(len(files), 'files')


if __name__ == '__main__':
    main()
