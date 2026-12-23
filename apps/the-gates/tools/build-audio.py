"""Build The Gates audio from the composer's (Gorgo) delivery. Re-runnable; writes static/assets/the-gates/audio.

    python3 -I tools/build-audio.py "<path to 'The Gates Slot sounds_Gorgo'>"

The source folder must also hold the composer's 2026-12-21 replacements: The_Gates_*_Slower.mp3 (music) and
"Tumble Counter v2.mp3", "Scatter Key Landing v2.mp3".

- Re-encodes every file 48 kHz stereo MP3 128 kbps. Short cues lose the bled-in tail of the previous clip
  that precedes their hit (cut at the silent gap, < -55 dB). Levels are the composer's, except Big Win.
- Big Win: +3.7 dB under a -1 dBFS limiter (user 2026-12-18: it measured quieter than Small/Semi Big).
- mystery-tease: built only from the composer's own material (user 2026-12-18: "invent some sound for the
  mystery teaser based on current sounds"): a low "ba-dum" heartbeat cut from the Gates Closing slam, under the
  Winning Symbols Disappearing shimmer swell. The swell peaks at TEASE_LANDING; the game starts the cue so that
  moment hits the reel's landing (and pitches it up per reel in C-major steps; see audio.ts).
- mascot-spin / mascot-keys: Sefi's reactions (user 2026-12-22), also only from the composer's material, timed to
  the animator's cue sheet. `--mascot` after the folder writes just these two.
"""
import json, os, subprocess, sys
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view

SR = 48000
TEASE_LEVEL_DB = -17.0
TEASE_LANDING = 1.1  # seconds into mystery-tease where the swell peaks; mirrored in src/game/audio.ts
APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(APP, 'static', 'assets', 'the-gates', 'audio')
MAP = {
    'Button Click.mp3': ('sfx/button-click', True),
    'spin start.mp3': ('sfx/spin-start', False),
    'Symbols Falling.mp3': ('sfx/symbols-falling', False),
    'Winning Symbols Disappearing.mp3': ('sfx/symbols-disappearing', False),
    'Tumble Counter v2.mp3': ('sfx/tumble-counter', True),
    'Scatter Key Landing v2.mp3': ('sfx/key-landing', True),
    'Wild Symbol Landing.mp3': ('sfx/wild-landing', True),
    'Gates Closing.mp3': ('sfx/gates-closing', False),
    'Gates Opening.mp3': ('sfx/gates-opening', True),
    'Gate Reward Reveal.mp3': ('sfx/gate-reward-reveal', True),
    'Multiplier Addition (+X).mp3': ('sfx/multiplier-addition', True),
    'Multiplier Doubling (×2).mp3': ('sfx/multiplier-doubling', True),
    'Bonus Trigger.mp3': ('sfx/bonus-trigger', False),
    'Bonus Complete.mp3': ('sfx/bonus-complete', False),
    'Small Win.mp3': ('sfx/win-small', False),
    'Semi Big WIn.mp3': ('sfx/win-semi-big', False),
    'Big Win.mp3': ('sfx/win-big', False),
    'BIG BIG win.mp3': ('sfx/win-big-big', False),
    'The_Gates_Base_Game_Slower.mp3': ('music/base', False),
    'The_Gates_Bonus_Slower.mp3': ('music/normal', False),
    'The_Gates_Super_Bonus_Slower.mp3': ('music/super', False),
    'The_Gates_Hidden_Bonus_Slower.mp3': ('music/hidden', False),
}
# Big Win +3.7 dB (2026-12-18). Gate cues 15% quieter (user 2026-12-21): 20*log10(0.85) = -1.41 dB.
GAIN_DB = {'Big Win.mp3': 3.7, 'Gate Reward Reveal.mp3': -1.41, 'Gates Opening.mp3': -1.41, 'Gates Closing.mp3': -1.41}
# Long cues that open with the decaying tail of another clip before their own start (user 2026-12-21:
# "legendary win sound also has a delay"). Cut ~20 ms before the measured onset (10 ms RMS windows):
# BIG BIG -91 dB gap then jump at 3.10 s; Big's swell lifts off the -50 dB tail at 2.85 s; Semi 1.89 s;
# Small 3.58 s; Bonus Trigger 1.98 s; Bonus Complete 2.76 s.
LEAD_CUT = {'BIG BIG win.mp3': 3.08, 'Big Win.mp3': 2.83, 'Semi Big WIn.mp3': 1.87, 'Small Win.mp3': 3.56,
            'Bonus Trigger.mp3': 1.96, 'Bonus Complete.mp3': 2.74}


def decode(path):
    pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(pcm, dtype=np.float32).reshape(-1, 2).copy()


def levels(a, w=480):
    mono = a.mean(1)
    n = len(mono) // w
    return np.array([20 * np.log10(np.sqrt(np.mean(mono[i * w:(i + 1) * w] ** 2)) + 1e-9) for i in range(n)])


def limit(a, ceiling_db=-1.0, release=0.05):
    """Peak limiter with 5 ms look-ahead: smooth gain, never above the ceiling."""
    ceiling = 10 ** (ceiling_db / 20)
    peak = np.abs(a).max(1)
    need = np.minimum(1.0, ceiling / np.maximum(peak, 1e-9))
    # Running minimum over a 5 ms look-ahead window, so the gain is down before each peak arrives.
    look = int(SR * 0.005)
    padded = np.concatenate([np.ones(look), need, np.ones(look)])
    need = sliding_window_view(padded, 2 * look + 1).min(1)
    gain = np.empty_like(need)
    g, k = 1.0, np.exp(-1 / (SR * release))
    for i, target in enumerate(need):
        g = target if target < g else target + (g - target) * k
        gain[i] = g
    return a * gain[:, None]


def encode(a, dest):
    dst = os.path.join(OUT, dest + '.mp3')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', '128k', dst], input=a.astype(np.float32).tobytes(), check=True)
    return dst


def fade(a, fin=0.0, fout=0.0):
    a = a.copy()
    if fin:
        n = int(SR * fin)
        a[:n] *= np.linspace(0, 1, n)[:, None]
    if fout:
        n = int(SR * fout)
        a[-n:] *= np.linspace(1, 0, n)[:, None]
    return a


def build_tease(src):
    closing = decode(os.path.join(src, 'Gates Closing.mp3'))
    shimmer = decode(os.path.join(src, 'Winning Symbols Disappearing.mp3'))
    # Slam body only (the hit starts ~0.82 s in), short and soft: a low thump, not a door.
    thump = fade(closing[int(0.80 * SR):int(1.10 * SR)], 0.004, 0.18) * 10 ** (-12 / 20)
    # Swell rises from ~0.3 s and peaks ~0.8 s in the source.
    swell = fade(shimmer[int(0.30 * SR):], 0.05, 0.12)
    peak_in_swell = 0.50
    total = TEASE_LANDING + (len(swell) / SR - peak_in_swell) + 0.02
    out = np.zeros((int(total * SR), 2), dtype=np.float32)

    def put(clip, at, gain=1.0):
        i = int(at * SR)
        j = min(len(out), i + len(clip))
        out[i:j] += clip[:j - i] * gain

    # ba-dum, ba-dum: the second pair a touch stronger, leading into the landing.
    for at, g in [(0.0, 0.8), (0.2, 0.55), (0.55, 1.0), (0.75, 0.7)]:
        put(thump, at, g)
    # Swell +6 dB over the heartbeat: the rise into the landing is the point of the cue.
    put(swell, TEASE_LANDING - peak_in_swell, 2.0)
    # The sources are soft (Disappearing is ~-29 LUFS): bring the loudest 400 ms to TEASE_LEVEL_DB RMS,
    # level with the music, so the tease reads over it.
    w = int(0.4 * SR)
    mono = out.mean(1)
    power = np.convolve(mono ** 2, np.ones(w) / w, mode='valid')
    loudest = 10 * np.log10(power.max() + 1e-12)
    return limit(out * 10 ** ((TEASE_LEVEL_DB - loudest) / 20), -1.0)


def highpass(a, hz):
    """Gentle zero-phase high-pass: leaves the glint of a clip without its body."""
    f = np.fft.rfftfreq(len(a), 1 / SR)[:, None]
    return np.fft.irfft(np.fft.rfft(a, axis=0) * (f ** 4 / (f ** 4 + hz ** 4)), len(a), axis=0).astype(np.float32)


def build_mascot(clips):
    """Under the reel and Key cues in level (peaks below): colour for the cat, not game information."""
    key = clips['Scatter Key Landing v2.mp3']
    shimmer = clips['Winning Symbols Disappearing.mp3']
    unit = lambda a: a / np.abs(a).max()
    # Loudest 0.28 s of the shimmer: a short glitter burst. The Key's first 0.22 s, thinned: a small metal clink.
    peak = int(np.argmax(np.convolve(shimmer.mean(1) ** 2, np.ones(4800), 'same')))
    burst = unit(fade(highpass(shimmer[max(0, peak - int(.10 * SR)):peak + int(.18 * SR)], 1500), 0.03, 0.14))
    clink = unit(fade(highpass(key[:int(.22 * SR)], 900), 0.002, 0.16))

    def lay(seconds, events, peak_db):
        out = np.zeros((int(seconds * SR), 2), dtype=np.float32)
        for clip, at, gain in events:
            i = int(at * SR)
            out[i:i + len(clip)] += clip[:len(out) - i] * gain
        return unit(out) * 10 ** (peak_db / 20)

    return {
        # Catch at 967 ms, sparkle bursts at the reels at 1200 / 1367 / 1533 ms.
        'sfx/mascot-spin': lay(1.9, [(clink, .967, .8), (burst, 1.17, .6), (burst, 1.337, .8), (burst, 1.503, 1)], -21),
        # Key sparkle at 533 ms, shakes at 1033 / 1133 / 1233 ms. The Key's own landing cue covers the first beat.
        'sfx/mascot-keys': lay(1.6, [(burst, .5, 1), (clink, 1.033, .8), (clink, 1.133, .9), (clink, 1.233, 1)], -18),
    }


def main():
    src = sys.argv[1]
    only_mascot = '--mascot' in sys.argv
    clips = {}
    report = []
    for name, (dest, trim) in MAP.items():
        if only_mascot and name not in ('Scatter Key Landing v2.mp3', 'Winning Symbols Disappearing.mp3'):
            continue
        a = decode(os.path.join(src, name))
        start = 0
        if trim:
            r = levels(a)
            on = next(i for i in range(5, len(r)) if r[i] > -28 and r[i] - r[max(0, i - 10):i].min() > 15)
            # quietest window of the silent run right before the hit (last one if tied): a v2 file can open
            # in digital silence (Tumble) or with a quieter blip at 0 ms than its gap (Key), so not argmin of all.
            end = max(j for j in range(on) if r[j] < -55) + 1
            run = end
            while run > 0 and r[run - 1] < -55:
                run -= 1
            # a lead that is silent from 0 ms (no bled-in clip) is cut right before the hit
            gap = end - 1 if run == 0 else end - 1 - int(np.argmin(r[run:end][::-1]))
            assert r[gap] < -55, (name, r[gap])
            start = gap * 480
        if name in LEAD_CUT:
            start = int(round(LEAD_CUT[name] * SR))
        a = a[start:]
        if not dest.startswith('music/'):
            a = fade(a, 0.005 if trim else 0.010)
        if name in GAIN_DB:
            a = limit(a * 10 ** (GAIN_DB[name] / 20), -1.0)
        clips[name] = a
        if only_mascot:
            continue
        dst = encode(a, dest)
        report.append({'file': dest + '.mp3', 'source': name, 'trimmedLeadSeconds': round(start / SR, 3),
                       **({'gainDb': GAIN_DB[name], 'limiterCeilingDb': -1.0} if name in GAIN_DB else {})})
    for dest, a in build_mascot(clips).items():
        encode(a, dest)
        report.append({'file': dest + '.mp3', 'source': 'built: Scatter Key Landing v2 (clink) + Winning Symbols '
                       'Disappearing (sparkle); tools/build-audio.py', 'trimmedLeadSeconds': 0})
    if only_mascot:
        print(json.dumps(report, indent=1, ensure_ascii=False))
        return
    tease = build_tease(src)
    encode(tease, 'sfx/mystery-tease')
    report.append({'file': 'sfx/mystery-tease.mp3', 'source': 'built: Gates Closing slam (heartbeat) + Winning Symbols '
                   'Disappearing swell; tools/build-audio.py', 'trimmedLeadSeconds': 0, 'landingSeconds': TEASE_LANDING})
    print(json.dumps(report, indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
