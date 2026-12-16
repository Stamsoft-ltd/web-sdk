"""Splash v3 (Figma 11932:147953 "Splash screen v3 · new symbols", 2026-12-09).

Three gold-framed cards replace the v2 temple gates. Each layer is the designer's raw image fill
fitted to its node box (object-cover) and shipped @2x, except the backdrop: the "Egyptian Sunset
Temple Terrace" fill (1024 px wide, drawn 2041 units wide at -365,-104) is cropped to the 1200x670
frame with the design's rgba(13,34,63,.4) wash baked in, @1x like v2 (the source has no more
detail). The continue plate is drawn from the frame_1 gold rim + dialog blue fill.

usage: python3 tools/restyle/build-splash-v3.py
"""
import hashlib
import json
import os
from PIL import Image

SRC = 'tools/restyle/source/splash-v3/'
OUT = 'static/assets/the-gates/splash-v3/'
S = 2
LAYERS = {
    'card-frame': ('frame', 352, 388),
    'panel': ('panel', 249, 163),
    'panel-sunray': ('sunray', 249, 163),
    'illus-cascade': ('cascade', 172, 130),
    'illus-key': ('key', 130, 142),
}


def cover(img, w, h):
    k = max(w / img.width, h / img.height)
    rw, rh = round(img.width * k), round(img.height * k)
    big = img.resize((rw, rh), Image.LANCZOS)
    x, y = (rw - w) // 2, (rh - h) // 2
    return big.crop((x, y, x + w, y + h))


def save(img, name, **kw):
    os.makedirs(OUT, exist_ok=True)
    img.save(f'{OUT}{name}.webp', 'WEBP', method=6, **kw)


def plate(w, h):
    """frame_1 300x90 instance: dialog blue fill + the gold frame_1 rim (same as bonus-v7's plate)."""
    from PIL import ImageDraw

    W, H, rim = w * S, h * S, round(min(34.286, h * 0.38) * S)
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    fill = Image.new('RGBA', (W, H))
    d = ImageDraw.Draw(fill)
    for y in range(H):
        t = y / (H - 1)
        d.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip((0x21, 0x5C, 0xC7), (0x0A, 0x24, 0x6B))) + (255,))
    mask = Image.new('L', (W, H), 0)
    i = round(rim * 0.25)
    ImageDraw.Draw(mask).rounded_rectangle([i, i, W - 1 - i, H - 1 - i], radius=round(rim * 0.55), fill=255)
    out.paste(fill, (0, 0), mask)
    src = Image.open('static/assets/the-gates/dialog/frame-1-gold.webp').convert('RGBA')
    sw, sh, k = src.width, src.height, 80
    for sx0, sx1, dx0, dx1 in [(0, k, 0, rim), (k, sw - k, rim, W - rim), (sw - k, sw, W - rim, W)]:
        for sy0, sy1, dy0, dy1 in [(0, k, 0, rim), (k, sh - k, rim, H - rim), (sh - k, sh, H - rim, H)]:
            if (sx0, sy0) != (k, k):
                out.alpha_composite(src.crop((sx0, sy0, sx1, sy1)).resize((dx1 - dx0, dy1 - dy0), Image.LANCZOS), (dx0, dy0))
    return out


def main():
    for name, (src, w, h) in LAYERS.items():
        save(cover(Image.open(f'{SRC}{src}.png').convert('RGBA'), w * S, h * S), name, quality=90, alpha_quality=95)
    # Backdrop: terrace node 2041x1148 at (-365,-104), object-cover; frame = 1200x670 at (0,0).
    t = Image.open(f'{SRC}terrace.png').convert('RGB')
    k = max(2041 / t.width, 1148 / t.height)
    ox, oy = (t.width * k - 2041) / 2, (t.height * k - 1148) / 2
    box = ((365 + ox) / k, (104 + oy) / k, (365 + ox + 1200) / k, (104 + oy + 670) / k)
    bg = t.resize((1200, 670), Image.LANCZOS, box=box)
    wash = Image.new('RGB', bg.size, (13, 34, 63))
    save(Image.blend(bg, wash, 0.4), 'bg', quality=88)
    save(plate(300, 73), 'continue-plate', quality=90, alpha_quality=95)
    files = {
        n: hashlib.sha256(open(f'{OUT}{n}', 'rb').read()).hexdigest()
        for n in sorted(os.listdir(OUT))
        if n.endswith('.webp')
    }
    json.dump(
        {
            'source': "Figma XnhcL9KfnIfkShPq3yF1EK node 11932:147953 'Splash screen v3 · new symbols' (2026-12-09), raw image fills via get_design_context",
            'builder': 'tools/restyle/build-splash-v3.py',
            'method': 'Layers object-cover fitted to their node boxes @2x (WebP q90); bg = terrace fill cropped to the frame with the 40% #0d223f wash, @1x q88; continue-plate = frame_1 300x73: frame-1-gold rim + dialog blue fill. Logo is the shared logo-v2 art; Sefi is the live base-game video.',
            'sha256': files,
        },
        open(f'{OUT}provenance.json', 'w'),
        indent='\t',
    )
    print(len(files), 'files')


if __name__ == '__main__':
    main()
