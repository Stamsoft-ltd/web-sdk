#!/usr/bin/env python3
"""Board/menu symbols from Figma 11856:23628 "Symbols v6 · new (transparent)" (user 2026-12-11).

Every node is a 220x180 slot whose raw image fill is an 880x720 transparent PNG, already framed by
the designer at one common scale (originals in tools/restyle/source/icons-v6). So unlike the
2026-12-08 set (11845:46078, cropped at differing sizes) no trim/rescale is needed: each file is a
straight 4x -> 2x downscale onto the game's 440x360 icon canvas.

Writes restyle/icons/*.webp (SYMBOL_ICONS), recomposes the two shipped full tiles
(restyle/symbols/amber.webp + wild.webp = unchanged card + new icon) and updates provenance.json.
Cards (restyle/cards) are left as they are.
"""
import hashlib
import json
import os

from PIL import Image

APP = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(APP, 'tools/restyle/source/icons-v6')
ROOT = os.path.join(APP, 'static/assets/the-gates/restyle')
SIZE = (440, 360)
WEBP = dict(quality=90, alpha_quality=95, method=6)
# Game file name -> Figma node (name in Figma).
NODES = {
	'amber': ('11856:23629', 'tg_sym_amber'),
	'emerald': ('11856:23630', 'tg_sym_emerald'),
	'amethyst': ('11856:23631', 'tg_sym_amethyst'),
	'ruby': ('11856:23632', 'tg_sym_heart'),
	'lapis': ('11856:23633', 'tg_sym_drop'),
	'eye': ('11856:23634', 'tg_sym_eye'),
	'ankh': ('11856:23635', 'tg_sym_ankh'),
	'sun': ('11856:23636', 'tg_sym_sun'),
	'scarab': ('11856:23637', 'tg_sym_scarab'),
	'fireorb': ('11856:23638', 'tg_sym_fireorb'),
	'key': ('11856:23639', 'tg_sym_bonus_key_scatter'),
	'wild': ('11856:23640', 'tg_sym_wild'),
}


def sha(path):
	with open(path, 'rb') as f:
		return hashlib.sha256(f.read()).hexdigest()


def main():
	prov_path = os.path.join(ROOT, 'provenance.json')
	with open(prov_path) as f:
		prov = json.load(f)
	icons = {}
	for name, (node, figma) in NODES.items():
		src = os.path.join(SRC, f'{name}.png')
		art = Image.open(src).convert('RGBA')
		assert art.size == (880, 720), (name, art.size)
		out = os.path.join(ROOT, 'icons', f'{name}.webp')
		art.resize(SIZE, Image.LANCZOS).save(out, 'WEBP', **WEBP)
		icons[f'icons/{name}.webp'] = {
			'node': node,
			'figmaName': figma,
			'sha256': sha(out),
			'bytes': os.path.getsize(out),
			'source': f'tools/restyle/source/icons-v6/{name}.png (raw image fill, sha256 {sha(src)})',
		}
	prov['icons'] = {
		'method': "Figma 11856:23628 'Symbols v6 · new (transparent)', 2026-12-11 (user): each 220x180 "
		'node\'s 880x720 transparent raw image fill, designer-framed at one common scale, downscaled '
		'(Lanczos) to 440x360; WebP q90 alpha q95. Built by tools/restyle/build-icons-v6.py. Replaces '
		'the 11845:46078 set.',
		'files': icons,
	}
	for name, symbol in (('amber', 'AMBER_GEM'), ('wild', 'WILD')):
		card = Image.open(os.path.join(ROOT, 'cards', f'{name}.webp')).convert('RGBA')
		icon = Image.open(os.path.join(ROOT, 'icons', f'{name}.webp')).convert('RGBA')
		out = os.path.join(ROOT, 'symbols', f'{name}.webp')
		Image.alpha_composite(card, icon).save(out, 'WEBP', **WEBP)
		entry = prov['files'][f'symbols/{name}.webp']
		entry.update(
			symbol=symbol,
			sha256=sha(out),
			bytes=os.path.getsize(out),
			source=f'cards/{name}.webp with icons/{name}.webp composited on top',
		)
	with open(prov_path, 'w') as f:
		json.dump(prov, f, indent='\t', ensure_ascii=False)
		f.write('\n')
	for k, v in icons.items():
		print(k, v['bytes'])


if __name__ == '__main__':
	main()
