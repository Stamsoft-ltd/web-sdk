#!/usr/bin/env python3
"""Splash v4 = Figma 11988:15053 "Splash screen v2" (user 2026-12-11: "use this splash again").

Three temple gates with their art panels already drawn in (gate_left / gate_center / gate_right
raw fills are exactly 2x their nodes), the max-win medallion, a tilted Key and a cascade of three
board symbols. Everything ships @2x except the backdrop (1200x670 source, @1x like v3).

- bg: the 'bg' fill object-covered into its node (-10,-6 1220x682), blurred 1.5 units, cropped to
  the 1200x670 frame, with the 'bg dim' gradient (#080a1a 35% -> #05050d 60%) baked in.
- illus-cascade: tg_sym_heart (112,246 98x80), tg_sym_drop (210,250 92x75) and tg_sym_emerald
  (62x66 at 175,309, its image drawn 170.75% x 131.94% at -36.85%, -15.28%, clipped to the node),
  composed from the same Symbols v6 sources the board uses (tools/restyle/source/icons-v6), in
  their union box 112,246 190x129.
- illus-key: tg_sym_bonus_key_scatter 155x127 rotated 15 degrees clockwise, centred in its
  rotated bounding box (789.1,233.0 182.6x162.8).

usage: python3 tools/restyle/build-splash-v4.py
"""
import hashlib
import json
import os

from PIL import Image, ImageDraw, ImageFilter

APP = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(APP, 'tools/restyle/source/splash-v4')
ICONS = os.path.join(APP, 'tools/restyle/source/icons-v6')
OUT = os.path.join(APP, 'static/assets/the-gates/splash-v4')
S = 2
WEBP = dict(quality=90, alpha_quality=95, method=6)
CASCADE = (112, 246, 190, 129)
KEY_BOX = (789.1, 232.99, 182.589, 162.79)


def save(img, name, **kw):
	os.makedirs(OUT, exist_ok=True)
	img.save(os.path.join(OUT, f'{name}.webp'), 'WEBP', **{**WEBP, **kw})


def cover(img, w, h):
	k = max(w / img.width, h / img.height)
	rw, rh = round(img.width * k), round(img.height * k)
	big = img.resize((rw, rh), Image.LANCZOS)
	x, y = (rw - w) // 2, (rh - h) // 2
	return big.crop((x, y, x + w, y + h))


def backdrop():
	src = Image.open(os.path.join(SRC, 'bg.png')).convert('RGB')
	node = cover(src, 1220, 682).filter(ImageFilter.GaussianBlur(1.5))
	frame = node.crop((10, 6, 1210, 676)).convert('RGBA')
	dim = Image.new('RGBA', frame.size)
	d = ImageDraw.Draw(dim)
	top, bottom = (0x08, 0x0A, 0x1A, 0x59), (0x05, 0x05, 0x0D, 0x99)
	for y in range(frame.height):
		t = y / (frame.height - 1)
		d.line([(0, y), (frame.width, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
	save(Image.alpha_composite(frame, dim).convert('RGB'), 'bg', quality=88)


def cascade():
	x0, y0, w, h = CASCADE
	out = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
	icon = lambda n: Image.open(os.path.join(ICONS, f'{n}.png')).convert('RGBA')
	for name, (x, y, nw, nh) in (('ruby', (112, 246, 98, 80)), ('lapis', (210, 250, 92, 75))):
		out.alpha_composite(cover(icon(name), round(nw * S), round(nh * S)), (round((x - x0) * S), round((y - y0) * S)))
	# Emerald: image 170.75% x 131.94% of the 62x66 node at (-36.85%, -15.28%), clipped to the node.
	ex, ey, ew, eh = 175, 309, 62, 66
	iw, ih = ew * 1.7075, eh * 1.3194
	ix, iy = ex - ew * 0.3685, ey - eh * 0.1528
	big = icon('emerald').resize((round(iw * S), round(ih * S)), Image.LANCZOS)
	clip = big.crop((round((ex - ix) * S), round((ey - iy) * S), round((ex - ix + ew) * S), round((ey - iy + eh) * S)))
	out.alpha_composite(clip, (round((ex - x0) * S), round((ey - y0) * S)))
	save(out, 'illus-cascade')


def key():
	bx, by, bw, bh = KEY_BOX
	art = cover(Image.open(os.path.join(ICONS, 'key.png')).convert('RGBA'), 155 * S, 127 * S)
	turned = art.rotate(-15, resample=Image.BICUBIC, expand=True)
	out = Image.new('RGBA', (round(bw * S), round(bh * S)), (0, 0, 0, 0))
	out.alpha_composite(turned, ((out.width - turned.width) // 2, (out.height - turned.height) // 2))
	save(out, 'illus-key')


def copy(name, size):
	img = Image.open(os.path.join(SRC, f'{name}.png')).convert('RGBA')
	assert img.size == size, (name, img.size)
	save(img, name)


def sha(path):
	with open(path, 'rb') as f:
		return hashlib.sha256(f.read()).hexdigest()


def main():
	backdrop()
	for name, size in (
		('gate-left', (730, 810)),
		('gate-center', (776, 860)),
		('gate-right', (730, 810)),
		('illus-maxwin', (562, 554)),
		('continue-plate', (576, 140)),
	):
		copy(name, size)
	cascade()
	key()
	files = {}
	for name in sorted(os.listdir(OUT)):
		if name.endswith('.webp'):
			p = os.path.join(OUT, name)
			files[name] = {'sha256': sha(p), 'bytes': os.path.getsize(p)}
	sources = {n: sha(os.path.join(SRC, n)) for n in sorted(os.listdir(SRC)) if n.endswith('.png')}
	with open(os.path.join(OUT, 'provenance.json'), 'w') as f:
		json.dump(
			{
				'fileKey': 'XnhcL9KfnIfkShPq3yF1EK',
				'node': '11988:15053',
				'date': '2026-12-11',
				'note': 'Splash v4 from Figma "Splash screen v2" raw image fills (tools/restyle/source/splash-v4) and the Symbols v6 icons; built by tools/restyle/build-splash-v4.py.',
				'sources': sources,
				'files': files,
			},
			f,
			indent='\t',
		)
		f.write('\n')
	for k, v in files.items():
		print(k, v['bytes'])


if __name__ == '__main__':
	main()
