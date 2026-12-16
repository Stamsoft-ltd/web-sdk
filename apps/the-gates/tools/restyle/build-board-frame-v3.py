#!/usr/bin/env python3
"""Board frame v3 (user 2026-12-11): Figma 11992:6133 "Reel frame (transparent)", its raw image fill
(1966x1393 RGBA) saved as tools/restyle/source/board-v3/reel-frame-figma.png. It replaced the
user's earlier frame.png (same art, 3108x2296, kept beside it) the same day.

Fitted onto the v2 frame's canvas (1542x1190 = Figma 771x595 at 2x, BOARD_FRAME_BOX) so its inner
opening lands exactly on v2's: the reel bed, grid and every layout constant stay as they are.
Openings measured on the alpha (>=128) along straight sections: v2 x 105..1437, y 154..1047;
Figma v3 x 102..1863, y 141..1312 (aspect 1.504 vs 1.492, so x/y scale differ by 0.8%).
"""
import hashlib
import json
import os

from PIL import Image

APP = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(APP, 'tools/restyle/source/board-v3/reel-frame-figma.png')
ROOT = os.path.join(APP, 'static/assets/the-gates/restyle')
OUT = os.path.join(ROOT, 'board-frame-v3.webp')
CANVAS = (1542, 1190)
V2 = (105, 154, 1437, 1047)
V3 = (102, 141, 1863, 1312)


def main():
	art = Image.open(SRC).convert('RGBA')
	sx = (V2[2] - V2[0]) / (V3[2] - V3[0])
	sy = (V2[3] - V2[1]) / (V3[3] - V3[1])
	size = (round(art.width * sx), round(art.height * sy))
	at = (round(V2[0] - V3[0] * sx), round(V2[1] - V3[1] * sy))
	assert at[0] >= 0 and at[1] >= 0 and at[0] + size[0] <= CANVAS[0] and at[1] + size[1] <= CANVAS[1], (at, size)
	canvas = Image.new('RGBA', CANVAS, (0, 0, 0, 0))
	canvas.alpha_composite(art.resize(size, Image.LANCZOS), at)
	canvas.save(OUT, 'WEBP', quality=92, alpha_quality=100, method=6)
	with open(SRC, 'rb') as f:
		src_sha = hashlib.sha256(f.read()).hexdigest()
	with open(OUT, 'rb') as f:
		out_sha = hashlib.sha256(f.read()).hexdigest()
	prov_path = os.path.join(ROOT, 'provenance.json')
	with open(prov_path) as f:
		prov = json.load(f)
	prov['files'].pop('board-frame-v2.webp', None)
	prov['files']['board-frame-v3.webp'] = {
		'source': f'tools/restyle/source/board-v3/reel-frame-figma.png (Figma 11992:6133 raw image fill, 2026-12-11, sha256 {src_sha})',
		'sha256': out_sha,
		'bytes': os.path.getsize(OUT),
		'method': f'Lanczos x{sx:.4f} y{sy:.4f} to {size[0]}x{size[1]} at {at} on the {CANVAS[0]}x{CANVAS[1]} v2 canvas so the inner opening matches v2 (tools/restyle/build-board-frame-v3.py); WebP q92 alpha 100.',
	}
	with open(prov_path, 'w') as f:
		json.dump(prov, f, indent='\t', ensure_ascii=False)
		f.write('\n')
	print(OUT, size, at, os.path.getsize(OUT))


if __name__ == '__main__':
	main()
