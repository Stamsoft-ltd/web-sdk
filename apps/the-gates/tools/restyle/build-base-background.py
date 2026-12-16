"""Base-game background v2 (user 2026-12-10: "can we use this one for base game background").

Source: the user's "Base game_background2.png" (4800x2680, the 1200x670 stage aspect @4x), kept in
tools/restyle/source/base-bg-v2/. Landscape ships @2x (2400x1340, JPEG q88; the old one was 1200x670).
Portrait (360x684 stage) is a full-height crop of the same art centred right of middle so the
setting sun, the water and the mountains stay in view, @2x (720x1368, WebP q88).

usage: python3 tools/restyle/build-base-background.py
"""
from PIL import Image

SRC = 'tools/restyle/source/base-bg-v2/base-game-background2.png'
LANDSCAPE = 'static/assets/the-gates/restyle/base-background-v2.jpg'
PORTRAIT = 'static/assets/the-gates/portrait/base-background-v2.webp'
PORTRAIT_CENTRE_X = 0.6  # fraction of the source width


def main():
    im = Image.open(SRC).convert('RGB')
    im.resize((2400, 1340), Image.LANCZOS).save(LANDSCAPE, 'JPEG', quality=88, optimize=True, progressive=True)
    w = round(im.height * 360 / 684)
    left = min(im.width - w, max(0, round(im.width * PORTRAIT_CENTRE_X - w / 2)))
    im.crop((left, 0, left + w, im.height)).resize((720, 1368), Image.LANCZOS).save(PORTRAIT, 'WEBP', quality=88, method=6)
    print('ok', left, w)


if __name__ == '__main__':
    main()
