"""Living backgrounds (user 2026-12-22, review: "Low quality assets", "The background is too static").

Every scene picture was an enlargement of ~1672 px art with soft edges (even the 4800 px base file). The art is
flat colour, so a warp-sharp (samples pulled away from edges, no halos) gives crisp contours at @2x/@3x.
Also measures the open sky between the columns, so live clouds and birds pass behind the architecture.

usage: python3 tools/restyle/build-scenes.py   -> static/assets/the-gates/scenes/*, src/game/sceneOutlines.json
"""
import json, os
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageFilter

A = 'static/assets/the-gates/'
OUT = A + 'scenes/'
SRC = {
    'base': 'tools/restyle/source/base-bg-v2/base-game-background2.png',
    'normal': 'tools/restyle/source/scenes/normal-original.png',
    'super': 'tools/restyle/source/scenes/super-original.png',
    'hidden': 'tools/restyle/source/scenes/hidden-original.png',
}
PORTRAIT_SRC = {'super': 'tools/restyle/source/scenes/super-portrait.png', 'hidden': 'tools/restyle/source/scenes/hidden-portrait.png'}
W = 2400
# Portrait base/normal are full-height crops of the landscape, centred here (sun, water, mountains in view).
PORTRAIT_CENTRE = {'base': 0.6, 'normal': 0.512}
# The normal picture has a lintel along its top edge and was delivered dimmed; its phone crop drops both.
PORTRAIT_TOP = {'base': 0, 'normal': 0.02}
PORTRAIT_GAIN = {'base': 1, 'normal': 1.22}


def blur(a, r):
    """Box blur, radius r, float, edges repeated."""
    n = 2 * r + 1
    for ax in (0, 1):
        pad = [(0, 0)] * a.ndim; pad[ax] = (r, r)
        p = np.pad(a, pad, 'edge')
        a = sum(np.take(p, range(k, k + a.shape[ax]), ax) for k in range(n)) / n
    return a


def sample(a, x, y):
    h, w = a.shape[:2]
    x = np.clip(x, 0, w - 1.001); y = np.clip(y, 0, h - 1.001)
    x0 = x.astype(np.int32); y0 = y.astype(np.int32)
    fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
    return (a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy) + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy


def warpsharp(a, rounds, depth, radius):
    """Pull each pixel's sample away from the edge crest, so a soft ramp narrows to a crisp step."""
    h, w = a.shape[:2]
    gy, gx = np.mgrid[0:h, 0:w].astype(np.float32)
    for _ in range(rounds):
        soft = blur(a, 1)
        dx = np.zeros((h, w), np.float32); dy = np.zeros((h, w), np.float32)
        dx[:, 1:-1] = np.abs(soft[:, 2:] - soft[:, :-2]).max(-1)
        dy[1:-1] = np.abs(soft[2:] - soft[:-2]).max(-1)
        edge = np.minimum(np.hypot(dx, dy), 40) / 40
        edge = blur(blur(edge, radius), radius)
        ex = np.zeros_like(edge); ey = np.zeros_like(edge)
        ex[:, 1:-1] = edge[:, 2:] - edge[:, :-2]
        ey[1:-1] = edge[2:] - edge[:-2]
        a = sample(a, gx - np.clip(ex * depth, -2.5, 2.5), gy - np.clip(ey * depth, -2.5, 2.5))
    return a


def load(path, size):
    im = Image.open(path).convert('RGB').resize(size, Image.LANCZOS)
    return np.asarray(im, np.float32)


def save(a, name, q=88):
    Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8)).save(OUT + name, 'WEBP', quality=q, method=6)


def walk(row, start, step, colour, tol):
    x = start; bad = 0
    while 0 < x < len(row) - 1:
        bad = bad + 1 if np.abs(row[x] - colour).max() > tol else 0
        if bad >= 3: return x - step * 3
        x += step
    return x


def outline(a, y0, y1, centre, tol):
    """Left/right limits of the open area around `centre`, every 10 px, as a closed polygon in fractions."""
    h, w = a.shape[:2]; L = []; R = []
    for y in list(range(y0, y1, 10)) + [y1]:
        row = a[y]; c = np.median(row[int(centre * w) - 40:int(centre * w) + 40], 0)
        L.append((walk(row, int(centre * w), -1, c, tol) / w, y / h)); R.append((walk(row, int(centre * w), 1, c, tol) / w, y / h))
    return [[round(v, 4) for v in p] for p in L + R[::-1]]


def build(scene):
    path = SRC[scene]
    im = Image.open(path); h = round(W * im.height / im.width / 2) * 2
    save(warpsharp(load(path, (W, h)), *SHARP), f'{scene}.webp')
    if scene in PORTRAIT_CENTRE:
        ph = round(2052 / (1 - PORTRAIT_TOP[scene])); pw = round(ph * im.width / im.height)
        p = warpsharp(load(path, (pw, ph)), *SHARP_PORTRAIT)[-2052:] * PORTRAIT_GAIN[scene]
        left = min(pw - 1080, max(0, round(pw * PORTRAIT_CENTRE[scene] - 540)))
        save(p[:, left:left + 1080], f'{scene}-portrait.webp')
    else:
        q = Image.open(PORTRAIT_SRC[scene]); ph = round(1080 * q.height / q.width)
        save(warpsharp(load(PORTRAIT_SRC[scene], (1080, ph)), *SHARP), f'{scene}-portrait.webp')
    a = np.asarray(Image.open(f'{OUT}{scene}.webp').convert('RGB'), np.float32)
    return scene, {'aspect': round(W / h, 4), 'sky': outline(a, *SKY[scene])}


# rounds, depth, radius
SHARP = (2, 5, 1)
SHARP_PORTRAIT = (3, 6, 1)
# Open sky above the towns, between the columns: first row, last row, centre, tolerance.
SKY = {'base': (0, 600, .5, 34), 'normal': (24, 520, .5, 40), 'super': (6, 850, .4, 40), 'hidden': (0, 560, .5, 40)}


def main():
    os.makedirs(OUT, exist_ok=True)
    with Pool(4) as pool:
        data = dict(pool.map(build, SRC))
    json.dump(data, open('src/game/sceneOutlines.json', 'w'), separators=(',', ':'))
    for f in sorted(os.listdir(OUT)):
        print(f, Image.open(OUT + f).size, os.path.getsize(OUT + f) // 1024, 'KB')


if __name__ == '__main__':
    main()
