#!/usr/bin/env python3
"""Splash v4 = Figma 11988:15053 "Splash screen v2" (user 2026-12-11: "use this splash again").

Three temple gates with their art panels already drawn in (gate_left / gate_center / gate_right
raw fills are exactly 2x their nodes), the max-win medallion, a tilted Key and a cascade of three
board symbols. Everything ships @2x.

- Since 2026-12-22 the backdrop is the living base-game terrace (scenes/base*.webp under a lighter
  night veil) and the cascade is live board icons at the design's spots (SPLASH_CASCADE in
  src/game/welcome.ts), so the design's 'bg' fill and the composed cascade are no longer built.
- illus-key: tg_sym_bonus_key_scatter 155x127 rotated 15 degrees clockwise, centred in its
  rotated bounding box (789.1,233.0 182.6x162.8).

usage: python3 tools/restyle/build-splash-v4.py
"""
import hashlib
import json
import os

from PIL import Image

APP = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(APP, 'tools/restyle/source/splash-v4')
ICONS = os.path.join(APP, 'tools/restyle/source/icons-v6')
OUT = os.path.join(APP, 'static/assets/the-gates/splash-v4')
S = 2
WEBP = dict(quality=90, alpha_quality=95, method=6)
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
	for name, size in (
		('gate-left', (730, 810)),
		('gate-center', (776, 860)),
		('gate-right', (730, 810)),
		('illus-maxwin', (562, 554)),
		('continue-plate', (576, 140)),
	):
		copy(name, size)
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
