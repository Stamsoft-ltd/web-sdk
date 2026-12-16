"""Safari mascot videos as stacked-alpha H.264 (user 2026-12-10: "we need to fix the cat on safari").

The HEVC-with-alpha .mp4s rendered washed out in Safari with a pale, ragged glow (measured via
AVFoundation: red/blue gain ~0.90 + 8 offset; faint-glow error 4.3 vs 0.7 for the VP9 webm), and
no encoder setting fixed it. These files carry no alpha channel: each frame is twice as tall,
the top half is the colour PREMULTIPLIED by alpha, the bottom half is alpha as grey. The game draws
them through a small WebGL shader (src/game/stackedVideo.ts), so the result does not depend on
Safari's alpha-video path.

Each clip keeps the crop / scale / frame selection of its VP9 twin (static/assets/the-gates/
mascot/provenance.json), from the handoff's frames@2x. RGB -> YUV uses the BT.709 matrix and the
stream is tagged BT.709 limited range, so the browser converts back with the same matrix.

usage: python3 tools/build-mascot-stacked.py [clip ...]   (sources in ~/Downloads, see SOURCES)
"""
import glob
import hashlib
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

OUT = 'static/assets/the-gates/mascot/'
DL = os.path.expanduser('~/Downloads/')
# clip: (source folder, frame glob, crop box (x, y, w, h) in source px or None, scale, frame indices or None, fps)
SOURCES = {
    'sefi-v3': ('HANDOFF_Sefi_Mascot_v3_Idle', (46, 20, 374, 422), 1, None, 30),
    'sefi-bigwin': ('ЗА_ПРОГРАМИСТА_Sefi_Mascot_v3_Big_Win', (20, 46, 940, 1074), 1, list(range(0, 209, 2)) + [209], 37.5),
    'sefi-evil': ('ЗА_ПРОГРАМИСТА_Sefi_Mascot_v3_Evil_Bonus', None, 0.8, None, 30),
    'sefi-god': ('_Sefi_Mascot_v3_God_Bonus', None, 0.8, None, 30),
    'sefi-water': ('ЗА_ПРОГРАМИСТА_Sefi_Mascot_v3_Water_Bonus', None, 0.8, None, 30),
    'sefi-evilloop': ('ЗА_ПРОГРАМИСТА_Sefi_Mascot_v3_Evil_Bonus_Loop', (1884, 676, 516, 470), 1, None, 30),
    'sefi-godloop': ('ЗА_ПРОГРАМИСТА_Sefi_Mascot_v3_God_Bonus_Loop', (1888, 632, 512, 574), 1, None, 30),
    'sefi-waterloop': ('ЗА_ПРОГРАМИСТА_Sefi_Mascot_v3_Water_Bonus_Loop', (1908, 446, 488, 696), 1, None, 30),
}


def frames(clip):
    folder, crop, scale, pick, _ = SOURCES[clip]
    files = sorted(glob.glob(os.path.join(DL, folder, 'frames@2x', '*.png')))
    if not files:
        raise SystemExit(f'{clip}: no frames in {folder}/frames@2x')
    for i in pick if pick is not None else range(len(files)):
        im = Image.open(files[i]).convert('RGBA')
        if crop:
            x, y, w, h = crop
            im = im.crop((x, y, x + w, y + h))
        if scale != 1:
            im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        yield im


def stacked(im):
    a = np.asarray(im).astype(np.float32)
    alpha = a[..., 3:4] / 255.0
    top = a[..., :3] * alpha
    bottom = np.repeat(a[..., 3:4], 3, axis=2)
    return np.clip(np.concatenate([top, bottom], axis=0) + 0.5, 0, 255).astype(np.uint8)


def encode(clip):
    fps = SOURCES[clip][4]
    out = f'{OUT}{clip}-stacked.mp4'
    proc = None
    count = 0
    for im in frames(clip):
        frame = stacked(im)
        if proc is None:
            h, w = frame.shape[:2]
            proc = subprocess.Popen(
                ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{h}',
                 '-r', str(fps), '-i', '-',
                 '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
                 '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-profile:v', 'high',
                 '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
                 '-movflags', '+faststart', '-an', out],
                stdin=subprocess.PIPE,
            )
        proc.stdin.write(frame.tobytes())
        count += 1
    proc.stdin.close()
    if proc.wait():
        raise SystemExit(f'{clip}: ffmpeg failed')
    print(clip, count, 'frames', os.path.getsize(out), 'bytes')
    return out


def main():
    clips = sys.argv[1:] or list(SOURCES)
    for clip in clips:
        encode(clip)
    path = f'{OUT}provenance.json'
    prov = json.load(open(path))
    prov.setdefault('stacked', {})
    prov['stacked']['method'] = (
        'Safari path (2026-12-10): H.264 High, CRF 20, 2x-tall frames: top = colour premultiplied by alpha, '
        'bottom = alpha as grey; BT.709 matrix, tagged BT.709 limited range. Same crop/scale/frame selection as '
        'the VP9 file of each clip. Built by tools/build-mascot-stacked.py; drawn by src/game/stackedVideo.ts.'
    )
    for clip in SOURCES:
        f = f'{clip}-stacked.mp4'
        if os.path.exists(OUT + f):
            prov['assets'][f] = hashlib.sha256(open(OUT + f, 'rb').read()).hexdigest()
    json.dump(prov, open(path, 'w'), indent='\t', ensure_ascii=False)
    open(path, 'a').write('\n')


if __name__ == '__main__':
    main()
