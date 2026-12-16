"""Bonus screens v7 → v8 (2026-12-09: Figma 11948:6133 "Bonus popups · win-screen style").

v8 swaps in the new tightly-cropped YOU WON, tier word and BONUS art (source/bonus-v8/), each
contained in its node box as Figma draws it (checked against the node exports: mean RGB error
2-4 vs 17-43 stretched). Wings, banner and plate are unchanged from v7 (Figma 11891:72863 normal,
11891:73106 super, 11891:70289 hidden; 2026-12-08).

Each Figma layer's raw fill is stretched to exactly its node box (measured against the node
exports), so every layer ships at its box size @2x. Right wings are the left wing mirrored (the
design flips the same image). The spins plate is the frame_1 300x90 instance: the shared gold
frame_1 rim (dialog/frame-1-gold.webp, 80-px slices) over the dialog blue fill, built here so the
count can be drawn on it live.

usage: python3 tools/restyle/build-bonus-v7.py
"""
import hashlib
import json
import os
from PIL import Image, ImageDraw, ImageOps

SRC = 'tools/restyle/source/bonus-v7/'
OUT = 'static/assets/the-gates/bonus-v7/'
S = 2  # @2x
WINGS = {'hidden': (237.23, 260), 'super': (267, 276), 'normal': (279, 288)}
SRC_V8 = 'tools/restyle/source/bonus-v8/'
TIER = {'hidden': (550, 155), 'super': (545, 153), 'normal': (599, 168)}
SHARED = {'banner': (600, 233.82)}
SHARED_V8 = {'text-you-won': (330, 68), 'text-bonus': (420, 150)}
PLATE = (420, 90)
PLATE_RIM = 34.286  # frame_1 rim at this panel height, as in gpuPanels.ts PANEL_RIM


def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'WEBP', quality=90, alpha_quality=95, method=6)


def boxed(path, size):
    return Image.open(path).convert('RGBA').resize((round(size[0] * S), round(size[1] * S)), Image.LANCZOS)


def contain(path, size):
    """A fill as Figma draws it here: contained and centred in the node box, @2x."""
    im = Image.open(path).convert('RGBA')
    w, h = round(size[0] * S), round(size[1] * S)
    k = min(w / im.width, h / im.height)
    iw, ih = round(im.width * k), round(im.height * k)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    out.alpha_composite(im.resize((iw, ih), Image.LANCZOS), ((w - iw) // 2, (h - ih) // 2))
    return out


def plate():
    w, h = round(PLATE[0] * S), round(PLATE[1] * S)
    rim = round(PLATE_RIM * S)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    # Blue fill: the dialog gradient #215cc7 -> #0a246b, inset a quarter rim, radius 0.55 rim.
    fill = Image.new('RGBA', (w, h))
    top, bot = (0x21, 0x5C, 0xC7), (0x0A, 0x24, 0x6B)
    d = ImageDraw.Draw(fill)
    for y in range(h):
        t = y / (h - 1)
        d.line([(0, y), (w, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bot)) + (255,))
    mask = Image.new('L', (w, h), 0)
    i = round(rim * 0.25)
    ImageDraw.Draw(mask).rounded_rectangle([i, i, w - 1 - i, h - 1 - i], radius=round(rim * 0.55), fill=255)
    out.paste(fill, (0, 0), mask)
    # Gold rim: nine-slice of the frame_1 art (80-px slices) at border `rim`.
    src = Image.open('static/assets/the-gates/dialog/frame-1-gold.webp').convert('RGBA')
    sw, sh, k = src.width, src.height, 80
    cols = [(0, k, 0, rim), (k, sw - k, rim, w - rim), (sw - k, sw, w - rim, w)]
    rows = [(0, k, 0, rim), (k, sh - k, rim, h - rim), (sh - k, sh, h - rim, h)]
    for sx0, sx1, dx0, dx1 in cols:
        for sy0, sy1, dy0, dy1 in rows:
            if (sx0, sy0) == (k, k):
                continue  # the frame's centre is open
            piece = src.crop((sx0, sy0, sx1, sy1)).resize((dx1 - dx0, dy1 - dy0), Image.LANCZOS)
            out.alpha_composite(piece, (dx0, dy0))
    return out


def main():
    files = {}
    for tier in WINGS:
        wing = boxed(f'{SRC}{tier}/wing-left.png', WINGS[tier])
        save(wing, f'{OUT}{tier}/wing-left.webp')
        save(ImageOps.mirror(wing), f'{OUT}{tier}/wing-right.webp')
        save(contain(f'{SRC_V8}{tier}/text-tier.png', TIER[tier]), f'{OUT}{tier}/text-tier.webp')
    for name, size in SHARED.items():
        save(boxed(f'{SRC}{name}.png', size), f'{OUT}{name}.webp')
    for name, size in SHARED_V8.items():
        save(contain(f'{SRC_V8}{name}.png', size), f'{OUT}{name}.webp')
    save(plate(), f'{OUT}spins-plate.webp')
    for root, _, names in os.walk(OUT):
        for n in sorted(names):
            if n.endswith('.webp'):
                p = os.path.join(root, n)
                files[os.path.relpath(p, OUT)] = hashlib.sha256(open(p, 'rb').read()).hexdigest()
    json.dump(
        {
            'source': 'Figma 11948:6133 "Bonus popups · win-screen style" (YOU WON / tier word / BONUS, v8) over the v7 wings, banner and plate (Figma 11891:72863, 11891:73106, 11891:70289)',
            'date': '2026-12-09',
            'builder': 'tools/restyle/build-bonus-v7.py',
            'method': 'Wings/banner: raw Figma fills stretched to their node boxes @2x; v8 words: raw fills contained in their boxes @2x (WebP q90); right wing = mirrored left; spins plate = frame_1 gold rim + dialog blue fill. The design\'s "10 FREE SPINS" text and the summary total are drawn live.',
            'sha256': dict(sorted(files.items())),
        },
        open(f'{OUT}provenance.json', 'w'),
        indent='\t',
    )
    print(len(files), 'files')


if __name__ == '__main__':
    main()
