"""Pack Sefi's rig parts (Figma 12030:6133, "Sefi · parts for code animation") into one texture.

Writes static/assets/the-gates/mascot/sefi-rig.webp and src/game/mascotRigAtlas.ts. Added:
her eyes and brows cut from the head, her legs from the body, the front of her fist (cut from the arm, drawn over the key so she holds it), a soft ground shadow, the 4-petal
sparkle of the designer's clips, a glow, sun rays, and a wing of the MAX WIN screen.

usage: python3 tools/build-mascot-rig.py
"""
import glob
import hashlib
import json
import os

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

SRC = 'tools/mascot-rig-parts/'
OUT = 'static/assets/the-gates/mascot/'
SIZE = (2048, 1024)  # powers of two: WebGL 1 needs that for mipmaps (the portrait cat is drawn at ~1/8)
PAD = 10


def bleed(im):
    """Spread edge colour into the transparent pixels, so filtering never picks up black or white fringes."""
    a = np.asarray(im.convert('RGBA')).astype(np.float32)
    rgb, alpha = a[..., :3], a[..., 3:]
    known = (alpha > 200).astype(np.float32)
    colour, weight = rgb * known, known
    for _ in range(12):
        pad = lambda x: np.pad(x, ((1, 1), (1, 1), (0, 0)))
        c, w = pad(colour), pad(weight)
        near = lambda x: sum(np.roll(x, (dy, dx), (0, 1)) for dy in (-1, 0, 1) for dx in (-1, 0, 1))[1:-1, 1:-1]
        c, w = near(c), near(w)
        fresh = (weight == 0) & (w > 0)
        colour = np.where(fresh, c / np.maximum(w, 1e-6), colour)
        weight = np.where(fresh, 1, weight)
    # Faint edge pixels take the colour of the solid art beside them, their own alpha stays.
    out = np.where(weight > 0, colour, rgb)
    return Image.fromarray(np.concatenate([out, alpha], 2).clip(0, 255).astype(np.uint8))


def fist(arm):
    """The arm without the thumb: the key lies on the thumb and passes behind the fingers."""
    k = 4
    mask = Image.new('L', (140 * k, 200 * k), 255)
    # Everything above the crease between thumb and fingers (pixels of arm.png).
    thumb = [(-9, -9), (74, -9), (74, 40), (66, 53), (59, 58), (48, 66), (38, 77), (28, 92), (-9, 96)]
    ImageDraw.Draw(mask).polygon([(x * k, y * k) for x, y in thumb], fill=0)
    out = arm.convert('RGBA').crop((0, 0, 140, 200))
    out.putalpha(ImageChops.multiply(out.getchannel('A'), mask.resize(out.size, Image.LANCZOS)))
    return out


def lengthen_cloth(head):
    """The dark cloth behind the neck was cut along the collar: run it on under the collar, or the pale
    chest shows between the two when her head lifts."""
    a = np.asarray(head).copy()
    for x in (*range(88, 147), *range(250, 291)):
        for y in range(372, 426):
            if a[y, x, 3] < 250:
                a[y, x] = [*a[y - 1, x, :3], 255]
    return Image.fromarray(a)


# Outlines of the legs in body.png, just outside their ink.
LEGS = {
    'leg': [(225, 130), (200, 163), (187, 200), (177, 235), (164, 267), (149, 309), (134, 344), (117, 381), (102, 391),
            (91, 407), (89, 430), (97, 449), (117, 461), (180, 461), (199, 449), (205, 426), (202, 396), (206, 376),
            (216, 355), (241, 316), (256, 286), (271, 263), (278, 226), (285, 190), (290, 165), (280, 140)],
    'paw_L': [(0, 405), (6, 380), (24, 364), (45, 357), (70, 358), (96, 365), (114, 372), (107, 385), (97, 393),
              (88, 406), (86, 434), (60, 436), (30, 435), (6, 424)],
    'paw_R': [(262, 440), (263, 405), (273, 389), (294, 376), (320, 374), (341, 377), (366, 384), (391, 396), (412, 411),
              (430, 418), (428, 433), (401, 441), (371, 449), (336, 455), (298, 456), (272, 448)],
}
LEG_INK = (62, 26, 12)


def cut_legs(body):
    """The front leg and hind paws as parts of their own, and the body with fur painted in behind them."""
    a = np.asarray(body.convert('RGBA')).astype(np.float32)
    h, w = a.shape[:2]
    masks = {}
    for name, points in LEGS.items():
        big = Image.new('L', (w * 4, h * 4))
        ImageDraw.Draw(big).polygon([(x * 4, y * 4) for x, y in points], fill=255)
        masks[name] = np.asarray(big.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
    # The leg grows out of the shoulder: no edge there.
    masks['leg'] *= np.clip((np.arange(h) - 145) / 50, 0, 1)[:, None]
    parts = {}
    for name, m in masks.items():
        xs, ys = (np.nonzero(m.max(axis))[0] for axis in (0, 1))
        box = (int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1)
        part = Image.fromarray(np.dstack([a[..., :3], a[..., 3] * m]).clip(0, 255).astype(np.uint8))
        if name == 'paw_L':
            # Its ankle goes on behind the front leg.
            box = (box[0], box[1], 130, box[3])
            under = Image.new('RGBA', (w * 4, h * 4))
            for inset, colour in ((0, LEG_INK), (4, (226, 152, 72))):
                ImageDraw.Draw(under).ellipse(
                    [v * 4 for v in (72 + inset, 377 + inset, 127 - inset, 433 - inset)], fill=(*colour, 255))
            part = Image.alpha_composite(under.resize((w, h), Image.LANCZOS), part)
        out = np.asarray(bleed(part.crop(box))).copy()
        # Bleeding is for the outside: where the leg fades into the shoulder it keeps its own colours.
        own = a[box[1]:box[3], box[0]:box[2]]
        keep = (own[..., 3] > 250) & (m[box[1]:box[3], box[0]:box[2]] > 0.01) & (name == 'leg')
        out[keep, :3] = own[keep, :3]
        parts[name] = Image.fromarray(out), box[:2]
    out = a.copy()
    front = np.maximum(masks['leg'] * (np.arange(h) >= 196)[:, None], masks['paw_L']) > 0.02
    out[front] = 0
    # Behind the front leg: thigh on the left, belly on the right, ending in the belly's own line.
    floor = np.interp(np.arange(w), [86, 96, 125, 165, 206], [356, 374, 396, 412, 422])
    ink = np.array([*LEG_INK, 255], np.float32)
    for y in range(196, 424):
        row = np.nonzero(front[y] & (np.arange(w) >= 86) & (np.arange(w) <= 285) & (y <= floor))[0]
        if not len(row):
            continue
        x0, x1 = row[0], row[-1]
        left, right = a[y, max(0, x0 - 5), :3], a[y, min(w - 1, x1 + 6), :3]
        if y > 355:
            left = np.array([168, 92, 34], np.float32)
        t = np.clip(((row - x0) / max(1, x1 - x0) - 0.2) / 0.4, 0, 1)[:, None]
        t = t * t * (3 - 2 * t)
        out[y, row] = np.concatenate([(left * (1 - t) + right * t) * 0.93, np.full((len(row), 1), 255)], 1)
    # Row by row leaves streaks: soften, then draw the line.
    painted = front & (out[..., 3] > 0)
    share = np.dstack([out[..., :3] * painted[..., None], painted * 255.0])
    for _ in range(3):
        wide = np.pad(share, ((9, 9), (9, 9), (0, 0)))
        share = sum(np.roll(wide, (dy, dx), (0, 1)) for dy in range(-9, 10, 3) for dx in range(-9, 10, 3))[9:-9, 9:-9] / 49
        share[~painted] = 0
    soft = share[..., :3] / np.maximum(share[..., 3:] / 255, 1e-3)
    out[painted, :3] = soft[painted]
    out[painted & (floor[None, :] - np.arange(h)[:, None] < 4)] = ink
    # Under the thigh: its own colour down to a rounded edge the paw covers at rest.
    hind = masks['paw_R'] > 0.02
    out[hind] = 0
    solid = np.asarray(Image.fromarray(((a[..., 3] > 250) & hind).astype(np.uint8) * 255).filter(ImageFilter.MinFilter(5))) > 0
    belly, thigh = a[362, 284, :3] * 0.95, a[366, 372, :3] * 0.97
    for x in np.nonzero(hind.max(0))[0]:
        top = np.nonzero(hind[:, x])[0][0]
        end = np.interp(x, [262, 300, 345, 400, 430], [424, 424, 429, 430, 420])
        for y in range(top, int(end)):
            if solid[y, x] or y - top < 4:
                past = x - (319 + (y - 375) * 0.55)  # the thigh's front line runs on down
                out[y, x] = ink if end - y < 5 or abs(past) < 2.5 else [*(belly if past < 0 else thigh), 255]
    return Image.fromarray(out.clip(0, 255).astype(np.uint8)), parts


# The ears' hidden bases end in raw cuts that show when an ear droops. Their outline goes on along `line`;
# what lies outside it (`off`) goes. Pixels of ear_L.png / ear_R.png.
EAR_ENDS = {
    'ear_L': [{'line': [(133.5, 122), (138, 130), (142, 139), (145, 149), (146, 158), (145, 175)],
               'off': [(139.5, 130), (143.5, 139), (146.5, 149), (147.5, 158), (146.5, 180), (175, 180), (175, 120), (140, 122)]}],
    'ear_R': [{'line': [(29, 140.5), (20, 147), (11, 155), (4, 163), (-2, 172)],
               'off': [(26, 140), (18, 145.5), (9, 153.5), (1, 162), (-5, 170), (-5, 100), (20, 120)]},
              {'line': [(166.5, 176), (164, 190), (160, 206), (153, 224), (144, 242), (131, 261)],
               'off': [(168.5, 176), (166, 190), (162, 206), (155, 224), (146, 243), (133, 263), (125, 300), (190, 300), (190, 172)]}],
}

# Scraps of ear left on head.png, and the headdress outline they hid.
HEAD_ENDS = [
    {'line': [(62.5, 124.5), (70, 117), (79, 108.5), (88, 101), (97, 95), (108, 89), (122, 82), (132, 76), (141, 69.5),
              (152, 61.5), (162, 54.5), (172, 49.5), (182, 45.5)],
     'off': [(50, 100), (62, 124), (69, 116), (78, 107.5), (87, 100), (96, 94), (92, 85), (60, 90)]},
    {'line': [], 'off': [(135, -5), (212, -5), (206, 21), (201, 24), (195, 26), (189, 30), (185, 34.5), (182, 40), (179.5, 45), (172, 48.5),
                         (162, 53.5), (152, 60.5), (141, 68), (135, 66)]},
    {'line': [(360, 72), (369, 89), (379, 103.5), (387, 117.5), (395.5, 134), (404, 152), (411, 170), (418, 188), (425, 209),
              (431.5, 231)],
     'off': [(362, 70), (371, 88), (381, 102.5), (389, 116.5), (397.5, 133), (406, 151), (413, 169), (420, 187), (427, 208),
             (434, 231), (434, 236), (470, 232), (470, 55), (370, 55)]},
]


def spline(points, closed=True, steps=8):
    p = np.array(points, np.float32)
    n, out = len(p), []
    for i in range(n if closed else n - 1):
        a, b, c, d = (p[(i + k) % n] if closed else p[min(max(i + k, 0), n - 1)] for k in (-1, 0, 1, 2))
        for t in np.arange(steps) / steps:
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out if closed else out + [tuple(p[-1])]


def without_crumbs(im, drop):
    """Remove the separate bits of `im` for which drop(area, mean colour, is it the largest) says so."""
    a = np.asarray(im.convert('RGBA')).copy()
    left, found = a[..., 3] > 0, []
    while left.any():
        stack, bit = [tuple(np.argwhere(left)[0])], []
        left[stack[0]] = False
        while stack:
            y, x = stack.pop()
            bit.append((y, x))
            for v, u in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= v < left.shape[0] and 0 <= u < left.shape[1] and left[v, u]:
                    left[v, u] = False
                    stack.append((v, u))
        found.append(np.array(bit).T)
    most = max(b.shape[1] for b in found)
    for ys, xs in found:
        if drop(len(ys), a[ys, xs, :3].mean(0), len(ys) == most):
            a[ys, xs, 3] = 0
    return Image.fromarray(a)


def finish_ear(im, ends):
    w, h = im.size
    out = im
    for end in ends:
        off = Image.new('L', (w * 4, h * 4))
        ImageDraw.Draw(off).polygon([(x * 4, y * 4) for x, y in end['off']], fill=255)
        a = np.asarray(out).copy()
        a[..., 3] = a[..., 3] * (1 - np.asarray(off.resize((w, h), Image.LANCZOS)) / 255)
        ink = Image.new('RGBA', (w * 4, h * 4), (*LEG_INK, 0))
        d = ImageDraw.Draw(ink)
        if end['line']:
            d.line([(x * 4, y * 4) for x, y in end['line']], fill=(*LEG_INK, 255), width=14, joint='curve')
        for x, y in end['line']:
            d.ellipse((x * 4 - 7, y * 4 - 7, x * 4 + 7, y * 4 + 7), fill=(*LEG_INK, 255))
        out = Image.alpha_composite(Image.fromarray(a), ink.resize((w, h), Image.LANCZOS))
    return bleed(out)


# Pixels of head.png. Openings between the lids; iris and pupil as (x, y, half width, half height).
EYES = {
    'L': {
        'opening': [(124, 159.5), (112, 161.5), (105, 167), (100, 177), (97, 188), (96.7, 200), (99, 212), (104, 223),
                    (112, 233), (122, 240), (133, 244), (145, 246), (158, 246.5), (166, 245.5), (168.5, 238), (170, 225),
                    (170, 212), (168, 200), (165, 190), (158, 175), (150, 167), (143, 163), (134, 160)],
        'iris': (149, 206.5, 28.5, 40), 'pupil': (155, 207, 14.5, 25), 'shine': (146.5, 188.3, 7.2, 8.4),
    },
    'R': {
        'opening': [(228.5, 261), (233, 250), (240, 238), (250, 225), (262, 216), (275, 210.5), (284, 208.5), (295, 207.5),
                    (305, 207.5), (315, 210), (325, 216), (333, 224), (339, 234), (339, 243), (335, 254), (327, 266),
                    (316, 276), (305, 282), (295, 283.5), (280, 283), (265, 279), (250, 273), (240, 269), (230, 265)],
        'iris': (303, 245.5, 36.5, 38.5), 'pupil': (306, 242, 18.5, 25.5), 'shine': (294.5, 225, 8, 8.3),
    },
}
# Middle line of each brow, tail to nose and nose to tail; mascotRig.ts bends the same lines.
BROWS = {
    'L': [(111, 127.5), (120, 121), (131, 113), (143, 107.5), (155, 106), (163, 109), (169, 117), (174, 127), (179, 138),
          (184, 148), (186, 158)],
    'R': [(243, 176), (255, 176), (268, 173), (281, 169), (294, 166), (306, 165), (318, 167), (329, 172), (339, 179),
          (347, 186), (352, 192)],
}
BROW_HALF = 15


def polygon(size, points, grow=0):
    big = Image.new('L', (size[0] * 4, size[1] * 4))
    ImageDraw.Draw(big).polygon([(x * 4, y * 4) for x, y in spline(points)], fill=255)
    for _ in range(abs(grow)):  # small steps: one wide filter is slow
        big = big.filter((ImageFilter.MaxFilter if grow > 0 else ImageFilter.MinFilter)(9))
    return np.asarray(big.resize(size, Image.LANCZOS)).astype(np.float32) / 255


def oval(shape, spot, k=1.0):
    yy, xx = np.mgrid[0:shape[0], 0:shape[1]] + 0.5
    x, y, rx, ry = spot
    far = np.hypot((xx - x) / (rx * k), (yy - y) / (ry * k))
    return np.clip((1 - far) * min(rx, ry) * k + 0.5, 0, 1)


def heal(rgb, hole, rounds=400):
    """Fill `hole` from what surrounds it, smoothly."""
    out = rgb.copy()
    ys, xs = np.nonzero(hole)
    y0, y1, x0, x1 = ys.min() - 3, ys.max() + 4, xs.min() - 3, xs.max() + 4
    a, m = out[y0:y1, x0:x1], hole[y0:y1, x0:x1]
    a[m] = a[~m].mean(0)
    for _ in range(rounds):
        near = (np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 4
        a[m] = near[m]
    return out


def cut_face(head):
    """Eyes and brows as moving parts. The head keeps holes between the lids; whites, irises and pupils lie
    behind it, so the lids cover them the way they do in the drawing."""
    a = np.asarray(head.convert('RGBA')).astype(np.float32)
    h, w = a.shape[:2]
    rgb, parts, at = a[..., :3].copy(), {}, {}

    def keep(name, colour, alpha, box):
        x0, y0, x1, y1 = (int(v) for v in box)
        parts[name] = Image.fromarray(np.dstack([colour, alpha * 255])[y0:y1, x0:x1].clip(0, 255).astype(np.uint8))
        at[name] = (x0, y0)

    yy, xx = np.mgrid[0:h, 0:w]
    for side, eye in EYES.items():
        # Everything is redrawn with one smooth line: cutting the painted pixels left ragged lids, and scraps
        # of the old pupil in the iris (user 2026-12-23: "artifacts over the normal eyes").
        hole, tight = polygon((w, h), eye['opening']), polygon((w, h), eye['opening'], -3)
        rim = polygon((w, h), eye['opening'], 3)
        # Whites, with the shade the upper lid throws on them.
        lit = np.zeros_like(hole)
        lit[13:] = hole[:-13]
        white = np.array([245, 238, 230]) * lit[..., None] + np.array([187, 167, 159]) * (1 - lit[..., None])
        reach = polygon((w, h), eye['opening'], 5)
        xs, ys = np.nonzero(reach.max(0))[0], np.nonzero(reach.max(1))[0]
        keep(f'white_{side}', white, reach, (xs[0], ys[0], xs[-1] + 1, ys[-1] + 1))
        # Iris: the drawn one's colours from top to bottom, in a clean oval with a dark rim and fine rays.
        cx, cy, rx, ry = eye['iris']
        seen = (oval((h, w), eye['iris'], 0.86) > 0.5) & (tight > 0.95)
        seen &= (oval((h, w), eye['pupil'], 1.15) == 0) & (oval((h, w), eye['shine'], 1.35) == 0)
        rows = [y for y in range(h) if seen[y].sum() >= 3]
        tone = np.array([np.median(rgb[y, seen[y]], 0) for y in rows])
        wide = np.pad(tone, ((6, 6), (0, 0)), mode='edge')
        tone = np.stack([np.convolve(wide[:, c], np.ones(13) / 13, 'valid') for c in range(3)], 1)
        iris = np.stack([np.interp(yy, rows, tone[:, c]) for c in range(3)], -1)
        far = np.hypot((xx + 0.5 - cx) / rx, (yy + 0.5 - cy) / ry)
        angle = np.arctan2((yy + 0.5 - cy) / ry, (xx + 0.5 - cx) / rx)
        rays = 0.05 * np.cos(angle * 26) + 0.04 * np.cos(angle * 17 + 1)
        iris *= (1 + rays * np.clip((far - 0.45) * 4, 0, 1) * np.clip((yy - cy) / ry + 0.5, 0, 1))[..., None]
        iris *= (1 - 0.42 * np.clip((far - 0.86) / 0.1, 0, 1))[..., None]
        keep(f'iris_{side}', iris, oval((h, w), eye['iris']), (cx - rx - 2, cy - ry - 2, cx + rx + 3, cy + ry + 3))
        # Normal bonus: the same iris burning red, dark at the top like the drawn one.
        heat = np.clip((yy + 0.5 - cy + ry) / (2 * ry), 0, 1)
        burn = np.stack([np.interp(heat, [0, 0.35, 0.75, 1], c) for c in ([120, 226, 255, 255], [0, 14, 66, 150], [16, 18, 26, 60])], -1)
        burn *= (1 + 1.6 * rays * np.clip((far - 0.35) * 4, 0, 1))[..., None] * (1 - 0.5 * np.clip((far - 0.84) / 0.12, 0, 1))[..., None]
        keep(f'ember_{side}', burn, oval((h, w), eye['iris']), (cx - rx - 2, cy - ry - 2, cx + rx + 3, cy + ry + 3))
        # The lid's edge: dark all round, and nothing left of the old eye beside it.
        rgb = rgb * (1 - rim[..., None]) + np.array([12, 12, 16]) * rim[..., None]
        a[..., 3] *= 1 - hole
    # One pupil and one light for both eyes, stretched to size by the drawing code.
    spot = lambda colour: Image.fromarray(np.dstack(
        [np.full((64, 64), c, np.uint8) for c in colour] + [(oval((64, 64), (32, 32, 29, 29)) * 255).astype(np.uint8)]))
    parts['pupil'], parts['shine'] = spot((20, 10, 7)), spot((255, 255, 255))

    for side, line in BROWS.items():
        trace = Image.new('L', (w, h))
        d = ImageDraw.Draw(trace)
        # Narrow at the left tail, where the headband's dark edge runs close by.
        for i in range(len(line) - 1):
            half = 6 if side == 'L' and i < 3 else 8 if side == 'L' and i < 5 else 13
            d.line([line[i], line[i + 1]], fill=255, width=half * 2)
            for x, y in line[i:i + 2]:
                r = min(half, 9)
                d.ellipse((x - r, y - r, x + r, y + r), fill=255)
        if side == 'R':
            d.rectangle((243, 157, 254, 176), fill=255)
        else:
            d.polygon([(182, 135), (196, 135), (194, 162), (180, 162)], fill=255)
        dark = np.clip((150 - rgb[..., 0]) / 60, 0, 1) * (np.asarray(trace) > 0)
        dark[yy > (150 if side == 'L' else 185) + (xx > (178 if side == 'L' else 330)) * 14] = 0
        if side == 'L':
            dark[(yy > 140) & (xx < 172)] = 0
            dark[yy < 102] = 0
        # Straightened along its middle line, so it can be bent again.
        px, length = np.array(line, np.float32), 110
        steps = np.linspace(0, len(line) - 1, length)
        i = np.minimum(steps.astype(int), len(line) - 2)
        mid = px[i] + (px[i + 1] - px[i]) * (steps - i)[:, None]
        way = np.gradient(px, axis=0)
        way /= np.linalg.norm(way, axis=1, keepdims=True)
        across = way[i] + (way[i + 1] - way[i]) * (steps - i)[:, None]
        across = np.stack([-across[:, 1], across[:, 0]], 1)
        v = np.arange(2 * BROW_HALF) + 0.5 - BROW_HALF
        gx = mid[:, 0][None] + across[:, 0][None] * v[:, None]
        gy = mid[:, 1][None] + across[:, 1][None] * v[:, None]
        x0, y0 = np.floor(gx).astype(int), np.floor(gy).astype(int)
        fx, fy = gx - x0, gy - y0
        strip = sum(dark[np.clip(y0 + dy, 0, h - 1), np.clip(x0 + dx, 0, w - 1)] * (fx if dx else 1 - fx) * (fy if dy else 1 - fy)
                    for dx in (0, 1) for dy in (0, 1))
        # Same shape with smooth edges: the brow's width and middle along its length.
        thick = strip.sum(0)
        middle = (strip * np.arange(2 * BROW_HALF)[:, None]).sum(0) / np.maximum(thick, 0.3) + 0.5
        middle[thick < 0.8] = BROW_HALF
        ease = lambda f, n: np.convolve(np.pad(f, n, mode='edge'), np.hanning(2 * n + 3)[1:-1] / np.hanning(2 * n + 3).sum(), 'valid')
        thick, middle = ease(thick, 5), ease(middle, 6)
        ends = np.arange(length) + 0.5
        thick *= np.clip(np.minimum(ends / 6, (length - ends) / 5), 0, 1) ** 0.5
        big = Image.new('L', (length * 4, 2 * BROW_HALF * 4))
        edge = [(x * 4, (m + t / 2) * 4) for x, m, t in zip(ends, middle, thick)]
        ImageDraw.Draw(big).polygon([(x * 4, (m - t / 2) * 4) for x, m, t in zip(ends, middle, thick)] + edge[::-1], fill=255)
        strip = np.asarray(big.resize((length, 2 * BROW_HALF), Image.LANCZOS))
        parts[f'brow_{side}'] = Image.fromarray(np.dstack([np.full(strip.shape, c, np.uint8) for c in (58, 27, 18)] + [strip]))
        hole = np.asarray(Image.fromarray((dark > 0.02).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 0
        rgb = heal(rgb, hole)
    a[..., :3] = rgb
    return Image.fromarray(a.clip(0, 255).astype(np.uint8)), parts, at


def pack(sizes):
    """Biggest first, each at the lowest free spot; by height, or whichever other order fits."""
    orders = [lambda w, h: (-h, -w), lambda w, h: -max(w, h), lambda w, h: -w * h, lambda w, h: -(w + h), lambda w, h: (-w, -h)]
    for order in orders:
        done = {}
        for name, (w, h) in sorted(sizes.items(), key=lambda p: (order(*p[1]), p[0])):
            taken = list(done.values())
            xs = sorted({PAD} | {x + tw + PAD for x, _, tw, _ in taken})
            ys = sorted({PAD} | {y + th + PAD for _, y, _, th in taken})
            spot = next(
                ([x, y, w, h] for y in ys for x in xs
                 if x + w + PAD <= SIZE[0] and y + h + PAD <= SIZE[1]
                 and all(x + w + PAD <= tx or tx + tw + PAD <= x or y + h + PAD <= ty or ty + th + PAD <= y
                         for tx, ty, tw, th in taken)), None)
            if not spot:
                break
            done[name] = spot
        else:
            return done
    raise SystemExit(f'the parts do not fit {SIZE}')


def effects():
    k = 4
    star = Image.new('RGBA', (128 * k, 128 * k), (255, 250, 222, 0))
    d = ImageDraw.Draw(star)
    for box in ((54, 2, 74, 126), (2, 54, 126, 74)):
        d.ellipse([v * k for v in box], fill=(255, 250, 222, 255))
    yy, xx = np.mgrid[0:128, 0:128]
    r = np.hypot(xx - 63.5, yy - 63.5) / 63.5
    soft = np.clip(1 - r, 0, 1) ** 2
    layer = lambda rgb, a: Image.fromarray(
        np.dstack([np.full((128, 128), c, np.uint8) for c in rgb] + [(a * 255).astype(np.uint8)]))
    # Sixteen soft rays, long and short, fading out from the middle.
    yy, xx = np.mgrid[0:256, 0:256] - 127.5
    far, angle = np.hypot(xx, yy) / 127.5, np.arctan2(yy, xx)
    beam = np.clip(np.cos(angle * 8), 0, 1) ** 3 + 0.55 * np.clip(-np.cos(angle * 8), 0, 1) ** 5
    rays = beam * np.clip(1 - far, 0, 1) ** 1.3 * np.clip(far * 5, 0, 1)
    wing = Image.open('static/assets/the-gates/wins-v7/max/wing-left.webp').convert('RGBA')
    wing = wing.crop(wing.getbbox())
    wing.thumbnail((376, 376), Image.LANCZOS)
    # The Nile (Super bonus): a slow ring of glyph ticks, ripples, droplets and mist.
    yy, xx = np.mgrid[0:384, 0:384] - 191.5
    far, angle = np.hypot(xx, yy), np.arctan2(yy, xx)
    band = lambda r, w: np.clip(w / 2 + 0.6 - np.abs(far - r), 0, 1)
    tick = (np.cos(angle * 24) > 0.93) * np.clip(5 - np.abs(far - 171), 0, 1) + (np.cos(angle * 8) > 0.985) * np.clip(14 - np.abs(far - 171), 0, 1)
    ring = np.clip(band(186, 3) + band(156, 1.6) + 0.8 * np.clip(tick, 0, 1) + 0.2 * np.exp(-((far - 186) / 7) ** 2), 0, 1) * (far < 191)
    size = lambda rgb, alpha: Image.fromarray(np.dstack([np.full(alpha.shape, c, np.uint8) for c in rgb] + [(alpha * 255).clip(0, 255).astype(np.uint8)]))
    yy, xx = np.mgrid[0:80, 0:320]
    out = np.hypot((xx - 159.5) / 158, (yy - 39.5) / 39)
    ripple = np.exp(-((out - 0.9) / 0.045) ** 2) + 0.35 * np.exp(-((out - 0.72) / 0.05) ** 2)
    drop = Image.new('RGBA', (192, 192), (190, 246, 255, 0))
    d = ImageDraw.Draw(drop)
    d.ellipse((16, 16, 176, 176), fill=(120, 226, 250, 235))
    d.ellipse((32, 32, 160, 160), fill=(38, 140, 205, 205))
    d.ellipse((52, 46, 92, 84), fill=(255, 255, 255, 255))
    d.arc((44, 44, 150, 150), 20, 80, fill=(170, 240, 255, 255), width=9)
    # Normal bonus: orbs with a burning eye, and lightning.
    orb = Image.new('RGBA', (384, 384), (40, 8, 62, 0))
    d = ImageDraw.Draw(orb)
    for i in range(60):
        q = 180 - i * 3
        d.ellipse((192 - q - i * 0.6, 192 - q - i * 0.9, 192 + q - i * 0.6, 192 + q - i * 0.9),
                  fill=(int(38 + 62 * (i / 60) ** 2), int(6 + 12 * i / 60), int(62 + 76 * (i / 60) ** 2), 255))
    d.ellipse((12, 12, 372, 372), outline=(196, 70, 255, 255), width=12)
    red = (255, 74, 48, 255)
    d.line(spline([(84, 190), (130, 146), (196, 132), (262, 150), (312, 196)], closed=False), fill=red, width=17, joint='curve')
    d.line(spline([(84, 190), (140, 222), (200, 230), (262, 218), (312, 196)], closed=False), fill=red, width=13, joint='curve')
    d.line(spline([(90, 128), (160, 92), (240, 94), (312, 130)], closed=False), fill=red, width=15, joint='curve')
    d.line(spline([(192, 230), (188, 268), (176, 306)], closed=False), fill=red, width=14, joint='curve')
    d.line(spline([(224, 228), (256, 272), (300, 286), (306, 258), (284, 256)], closed=False), fill=red, width=12, joint='curve')
    d.ellipse((168, 146, 230, 212), fill=(255, 150, 90, 255))
    d.ellipse((96, 54, 160, 96), fill=(255, 255, 255, 120))
    path = [(60, 6), (38, 50), (70, 78), (34, 128), (74, 152), (46, 206), (66, 250)]
    bolt = Image.new('RGBA', (108 * 3, 256 * 3), (214, 110, 255, 0))
    d = ImageDraw.Draw(bolt)
    for width, colour in ((34, (190, 60, 255, 70)), (20, (214, 110, 255, 150)), (9, (255, 236, 255, 255))):
        d.line([(x * 3, y * 3) for x, y in path], fill=colour, width=width, joint='curve')
    # Hidden bonus: the sun disc behind her head and a gold ring of signs (ankh, eye, water).
    disc = Image.new('RGBA', (512, 512), (120, 52, 24, 0))
    d = ImageDraw.Draw(disc)
    d.ellipse((4, 4, 508, 508), fill=(104, 48, 28, 255))
    d.ellipse((14, 14, 498, 498), fill=(255, 214, 104, 255))
    d.ellipse((34, 34, 478, 478), fill=(176, 84, 34, 255))
    for i in range(72):
        q, k1 = 216 - i * 3, i / 71
        d.ellipse((256 - q, 256 - q, 256 + q, 256 + q), fill=(int(236 + 19 * k1), int(120 + 102 * k1), int(52 + 118 * k1), 255))
    signs = Image.new('L', (1024, 1024))
    for i in range(12):
        one = Image.new('L', (1024, 1024))
        d = ImageDraw.Draw(one)
        if i % 3 == 0:
            d.ellipse((498, 28, 526, 62), outline=255, width=7)
            d.line((512, 60, 512, 104), fill=255, width=8)
            d.line((492, 72, 532, 72), fill=255, width=8)
        elif i % 3 == 1:
            d.line(spline([(484, 66), (512, 46), (540, 66), (512, 82)]), fill=255, width=7, joint='curve')
            d.ellipse((504, 56, 520, 72), fill=255)
            d.line((512, 80, 506, 102), fill=255, width=7)
        else:
            for y in (52, 70, 88):
                d.line((486, y + 5, 499, y - 5, 512, y + 5, 525, y - 5, 538, y + 5), fill=255, width=7, joint='curve')
        signs = ImageChops.lighter(signs, one.rotate(-30 * i, Image.BICUBIC, center=(512, 512)))
    d = ImageDraw.Draw(signs)
    d.ellipse((6, 6, 1018, 1018), outline=255, width=9)
    d.ellipse((118, 118, 906, 906), outline=255, width=7)
    halo = Image.new('RGBA', signs.size, (255, 224, 112, 0))
    halo.putalpha(signs)
    return {
        'disc': disc.resize((112, 112), Image.LANCZOS),
        'halo': halo.resize((224, 224), Image.LANCZOS),
        'god_wing': bleed(Image.open('tools/mascot-rig-effects/god-wing.png')),
        'orb': orb.resize((88, 88), Image.LANCZOS),
        'bolt': bolt.resize((72, 170), Image.LANCZOS),
        'fire': layer((255, 40, 24), soft).resize((64, 64), Image.LANCZOS),
        'smoke': layer((172, 44, 240), soft).resize((64, 64), Image.LANCZOS),
        'gloom': layer((226, 140, 255), np.clip(1.9 * (1 - r), 0, 1)).resize((64, 64), Image.LANCZOS),
        'ring': size((28, 132, 232), ring).resize((224, 224), Image.LANCZOS),
        'ripple': size((58, 160, 240), ripple * (out < 1)).resize((208, 52), Image.LANCZOS),
        'drop': drop.resize((48, 48), Image.LANCZOS),
        'mist': layer((60, 176, 255), soft).resize((64, 64), Image.LANCZOS),
        'foam': layer((226, 250, 255), np.clip(1.9 * (1 - r), 0, 1)).resize((64, 64), Image.LANCZOS),
        'lotus': bleed(Image.open('tools/mascot-rig-effects/lotus.png')),
        'rays': Image.fromarray(np.dstack([np.full((256, 256), c, np.uint8) for c in (255, 214, 110)] + [
            (rays * 255).clip(0, 255).astype(np.uint8)])).resize((176, 176), Image.LANCZOS),
        'wing': bleed(wing),
        'star': star.resize((128, 128), Image.LANCZOS),
        'glow': layer((255, 226, 140), soft).resize((96, 96), Image.LANCZOS),
        'shadow': layer((24, 32, 70), np.clip(1.25 * (1 - r), 0, 1)).resize((64, 64), Image.LANCZOS),
    }


def main():
    parts = {os.path.basename(f)[:-4]: bleed(Image.open(f)) for f in sorted(glob.glob(SRC + '*.png'))}
    for name, ends in EAR_ENDS.items():
        ear = Image.open(SRC + name + '.png').convert('RGBA')
        if name == 'ear_L':
            # The filled-in base has a darker band across the fur: carry the clean row above it down.
            fur = np.asarray(ear).copy()
            a, b = fur[118:125, 100:106, :3].mean((0, 1)), fur[118:125, 122:128, :3].mean((0, 1))
            fur[126:175, 98:, :3] = a + (b - a) * np.clip((np.arange(fur.shape[1] - 98) - 5) / 22, 0, 1)[:, None]
            fur[140:186, 100:147] = np.dstack([np.broadcast_to(fur[140:141, 100:147, :3], (46, 47, 3)), np.full((46, 47), 255, np.uint8)])  # a notch the sky shows through
            ear = Image.fromarray(fur)
        parts[name] = finish_ear(ear, ends)
    face, eyes, eyes_at = cut_face(finish_ear(Image.open(SRC + 'head.png').convert('RGBA'), HEAD_ENDS))
    parts['head'] = lengthen_cloth(bleed(face))
    parts |= eyes
    parts['sad'] = bleed(without_crumbs(Image.open(SRC + 'sad.png'), lambda area, tone, main: not main))
    parts['blink_closed'] = bleed(without_crumbs(Image.open(SRC + 'blink_closed.png'), lambda area, tone, main: area < 200 and tone.min() > 120))
    parts['wink'] = parts['blink_closed'].crop((150, 0, *parts['blink_closed'].size))
    print({name: (x + 306, y + 129) for name, (x, y) in eyes_at.items()})
    body, legs = cut_legs(Image.open(SRC + 'body.png'))
    parts['body'] = bleed(body)
    parts |= {name: im for name, (im, _) in legs.items()}
    print({name: at for name, (_, at) in legs.items()})
    del parts['tongue']  # the same picture as t3
    parts |= effects() | {'fist': fist(parts['arm'])}
    sheet = Image.new('RGBA', SIZE)
    frames = pack({name: im.size for name, im in parts.items()})
    for name, im in parts.items():
        sheet.paste(im, tuple(frames[name][:2]))
    path = OUT + 'sefi-rig.webp'
    sheet.save(path, quality=92, alpha_quality=100, method=6, exact=True)
    with open('src/game/mascotRigAtlas.ts', 'w') as f:
        f.write('// Generated by tools/build-mascot-rig.py. [x, y, width, height] in sefi-rig.webp.\n')
        f.write(f'export const RIG_ATLAS_SIZE = {{ width: {SIZE[0]}, height: {SIZE[1]} }} as const;\n')
        f.write('export const RIG_FRAMES = {\n')
        for name in sorted(frames):
            f.write(f'\t{name}: {frames[name]},\n')
        f.write('} as const;\n')
    prov = json.load(open(OUT + 'provenance.json'))
    prov['assets']['sefi-rig.webp'] = hashlib.sha256(open(path, 'rb').read()).hexdigest()
    prov['rig'] = ('sefi-rig.webp (2026-12-23): Figma XnhcL9KfnIfkShPq3yF1EK 12030:6133, 24 parts from tools/mascot-rig-parts '
                   'plus drawn star / glow / shadow / rays and wins-v7/max/wing-left.webp. Built by tools/build-mascot-rig.py, animated by '
                   'src/game/mascotRig.ts.')
    with open(OUT + 'provenance.json', 'w') as f:
        f.write(json.dumps(prov, indent='\t', ensure_ascii=False) + '\n')
    print(len(frames), 'frames', os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
