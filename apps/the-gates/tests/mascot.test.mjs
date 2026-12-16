import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { mascotSource, mascotClip, mascotBox, mascotOnce, mascotStill, MASCOT_CLIPS, MASCOT_FILES, MASCOT_PORTRAIT_BOX } from '../src/game/mascot.ts';
import { runtimeAssets } from '../tools/package-assets.mjs';

const UA = {
	safariMac:
		'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
	safariIos:
		'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
	chromeMac:
		'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
	chromeIos:
		'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0 Mobile/15E148 Safari/604.1',
	edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0',
	firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.4; rv:125.0) Gecko/20100101 Firefox/125.0',
	android:
		'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36',
};

test('Safari gets the stacked-alpha H.264, every other engine VP9 alpha (Chrome on Mac claims mp4 too)', () => {
	for (const [clip, name] of [['base', 'sefi-v3'], ['water', 'sefi-water'], ['bigwin', 'sefi-bigwin'], ['godloop', 'sefi-godloop'], ['evilloop', 'sefi-evilloop'], ['waterloop', 'sefi-waterloop'], ['evil', 'sefi-evil'], ['god', 'sefi-god']]) {
		assert.match(mascotSource(UA.safariMac, clip), new RegExp(`/${name}-stacked\\.mp4$`));
		assert.match(mascotSource(UA.safariIos, clip), new RegExp(`/${name}-stacked\\.mp4$`));
		for (const ua of [UA.chromeMac, UA.chromeIos, UA.edge, UA.firefox, UA.android])
			assert.match(mascotSource(ua, clip), new RegExp(`/${name}\\.webm$`), ua);
	}
});

test('desktop shows the base Sefi in the base game and a tier transformation during a bonus', () => {
	assert.equal(mascotClip({ layoutWidth: 1200, bonus: false, entered: true }), 'base');
	assert.equal(mascotClip({ layoutWidth: 1200, bonus: true, entered: true }), 'water');
	assert.equal(mascotClip({ layoutWidth: 1200, bonus: true, tier: 'super', entered: true }), 'water');
	assert.equal(mascotClip({ layoutWidth: 1200, bonus: true, tier: 'hidden', entered: true }), 'god');
	assert.equal(mascotClip({ layoutWidth: 1200, bonus: true, tier: 'normal', entered: true }), 'evil');
	assert.equal(mascotClip({ layoutWidth: 360, bonus: true, tier: 'normal', entered: true }), 'evil');
	assert.equal(mascotClip({ layoutWidth: 1200, bonus: false, entered: false }), null);
	assert.equal(mascotClip({ layoutWidth: 360, bonus: false, entered: true }), 'base');
	assert.equal(mascotClip({ layoutWidth: 360, bonus: true, entered: true }), 'water');
	assert.equal(mascotClip({ layoutWidth: 360, bonus: false, entered: false }), null);
	for (const bonus of [false, true])
		assert.equal(mascotClip({ layoutWidth: 800, bonus, entered: true }), null);
});

test('mascot boxes keep the video aspect, clear the board and stay inside the stage above the HUD', () => {
	for (const [name, { box, video }] of Object.entries(MASCOT_CLIPS)) {
		// One-shots and the god loop are placed by their own handoffs (wings overhang the board).
		if (mascotOnce(name) || 'seamless' in MASCOT_CLIPS[name]) continue;
		assert.ok(Math.abs(box.width / box.height - video.width / video.height) < 0.005, name);
		assert.ok(box.left >= 980, `${name}: right of the board frame`);
		assert.ok(box.left + box.width <= 1200, `${name}: inside the 1200px stage`);
		assert.ok(box.top + box.height <= 580, `${name}: authored feet above the HUD bar`);
	}
	const p = MASCOT_PORTRAIT_BOX,
		video = MASCOT_CLIPS.base.video;
	assert.equal(mascotBox('base', 360), p);
	// Drawn 20% bigger about the feet (user 2026-12-10), sitting on the bar's top edge at its right
	// end (user 2026-12-11): the key (left of the box) still clears the board frame.
	const drawn = mascotBox('base', 1200);
	assert.ok(Math.abs(drawn.width - MASCOT_CLIPS.base.box.width * 1.2) < 1e-9);
	assert.ok(drawn.left >= 950 && drawn.left + drawn.width <= 1200, JSON.stringify(drawn));
	assert.ok(drawn.top + drawn.height > 575 && drawn.top + drawn.height <= 600, 'feet on the bar top (y 580)');
	// Every clip shares the transform, so handoff frames stay aligned.
	for (const name of Object.keys(MASCOT_CLIPS)) {
		const a = MASCOT_CLIPS[name].box, d = mascotBox(name, 1200);
		assert.ok(Math.abs((d.left - drawn.left) - (a.left - MASCOT_CLIPS.base.box.left) * 1.2) < 1e-9, name);
		assert.ok(Math.abs((d.top - drawn.top) - (a.top - MASCOT_CLIPS.base.box.top) * 1.2) < 1e-9, name);
	}
	assert.ok(Math.abs(p.width / p.height - video.width / video.height) < 0.005, 'portrait aspect');
	assert.ok(p.left >= 250 && p.left + p.width <= 360, 'portrait: right of the logo, inside the stage');
});

test('mascot files ship and are kept by the packager', async () => {
	const { keep } = await runtimeAssets();
	for (const file of MASCOT_FILES) {
		assert.ok(keep.has(`assets/the-gates/mascot/${file}`), file);
		assert.ok(statSync(new URL(`../static/assets/the-gates/mascot/${file}`, import.meta.url)).size > 0);
	}
	const provenance = JSON.parse(
		readFileSync(new URL('../static/assets/the-gates/mascot/provenance.json', import.meta.url), 'utf8'),
	);
	assert.deepEqual(Object.keys(provenance.assets).sort(), MASCOT_FILES.filter((f) => f !== 'provenance.json').sort());
	assert.equal(MASCOT_FILES.length, 25);
	assert.ok(!MASCOT_FILES.some((f) => f.startsWith('sefi-bonus')), 'dance loop retired');
	// v3 idle: the handoff's own placement (frame (960,336) @1x, crop offset (23,10)).
	assert.deepEqual(MASCOT_CLIPS.base.box, { left: 983, top: 346, width: 187, height: 211 });
});

test('Normal bonus evil clip: full-canvas one-shot from the idle pose, held, started after the intro card', () => {
	const evil = MASCOT_CLIPS.evil;
	assert.deepEqual(MASCOT_CLIPS.god.box, evil.box);
	assert.ok(mascotOnce('god'));
	assert.ok(mascotOnce('evil') && !mascotOnce('base') && mascotOnce('water'));
	assert.deepEqual(evil.box, { left: 0, top: 0, width: 1200, height: 670 });
	assert.ok(Math.abs(evil.box.width / evil.box.height - evil.video.width / evil.video.height) < 0.005);
	const component = readFileSync(new URL('../src/components/Mascot.svelte', import.meta.url), 'utf8');
	assert.match(component, /loop=\{!once\}/);
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	assert.match(game, /clip="evil"[\s\S]*?visible=\{sefi === 'evil' && layoutWidth === 1200 && runtime.overlay\?.kind !== 'bonus'\}/);
	assert.match(game, /tier: visualTier/);
	assert.match(game, /clip="water"[\s\S]*?visible=\{sefi === 'water' && layoutWidth === 1200 && runtime.overlay\?.kind !== 'bonus'\}/);
	assert.match(game, /clip="god"[\s\S]*?visible=\{sefi === 'god' && layoutWidth === 1200 && runtime.overlay\?.kind !== 'bonus'\}/);
});

test('every clip has a transparent still fallback with the video frame size; failures swap to it', () => {
	for (const [name, clip] of Object.entries(MASCOT_CLIPS)) {
		const webp = readFileSync(new URL(`../static/${mascotStill(name).slice(2)}`, import.meta.url));
		assert.equal(webp.toString('ascii', 0, 4), 'RIFF', name);
		assert.equal(webp.toString('ascii', 12, 16), 'VP8X', `${name}: extended WebP`);
		assert.ok(webp[20] & 0x10, `${name}: has alpha`);
		const width = 1 + webp.readUIntLE(24, 3),
			height = 1 + webp.readUIntLE(27, 3);
		assert.deepEqual([width, height], [clip.video.width, clip.video.height], name);
	}
	const component = readFileSync(new URL('../src/components/Mascot.svelte', import.meta.url), 'utf8');
	assert.match(component, /onerror=\{\(\) => \(failed = 'error'\)\}/);
	assert.match(component, /\.catch\(\(\) => \(failed = 'error'\)\)/);
	assert.match(component, /failed = 'slow'/);
	assert.match(component, /\{#if still\}<img/);
});

test('base-game win plays the Big Win reaction once per spin over a paused idle, then hands back', () => {
	const big = MASCOT_CLIPS.bigwin;
	assert.ok(mascotOnce('bigwin'));
	// Handoff: 480x560 frame at (720, 96) @1x; crop (20,46)@2x = (10,23) @1x, 0.5 units per px.
	assert.deepEqual(big.box, { left: 730, top: 119, width: 470, height: 537 });
	assert.ok(Math.abs(big.box.width / big.box.height - big.video.width / big.video.height) < 0.005);
	assert.ok(big.box.left + big.box.width <= 1200 && big.box.top + big.box.height <= 670);
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	assert.match(game, /phase === 'spinning'\) sefiWinArmed = true/);
	assert.match(game, /phase === 'winning' && sefiWinArmed/);
	assert.match(game, /clip="base"[\s\S]*?suppressed=\{sefiBigWin\}/);
	assert.match(game, /clip="bigwin"[\s\S]*?visible=\{sefiBigWin\}[\s\S]*?onend=\{\(\) => \(sefiBigWin = false\)\}/);
	const component = readFileSync(new URL('../src/components/Mascot.svelte', import.meta.url), 'utf8');
	assert.match(component, /onended=\{\(\) => onend\?\.\(\)\}/);
	assert.match(component, /if \(onend && arrived && \(reduced \|\| still\)\) onend\(\)/);
});

test('Hidden bonus: god intro hands over to its seamless loop under the held last frame', () => {
	const loop = MASCOT_CLIPS.godloop;
	assert.ok(!mascotOnce('godloop'));
	// Full-canvas @2x frames cropped at (1888, 632): 0.5 units per px.
	assert.deepEqual(loop.box, { left: 944, top: 316, width: 256, height: 287 });
	assert.equal(loop.box.width * 2, loop.video.width);
	assert.ok(loop.box.left + loop.box.width <= 1200 && loop.box.top + loop.box.height <= 670);
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	// Loop comes first in the DOM, so the held god frame covers it until it shows.
	assert.ok(game.indexOf('clip="godloop"') < game.indexOf('clip="god"'));
	assert.match(game, /clip="godloop"[\s\S]*?visible=\{sefi === 'god' &&\s+\(bonusIntroDone \|\| layoutWidth === 360\)[\s\S]*?onarrive=\{\(\) => \(bonusLooping = true\)\}/);
	assert.match(game, /clip="god"[\s\S]*?suppressed=\{bonusLooping\}[\s\S]*?onend=\{\(\) => \(bonusIntroDone = true\)\}/);
	assert.match(game, /untrack\(\(\) => \(bonusIntroDone = bonusLooping = false\)\)/);
	// Normal bonus: same hand-over from the evil intro to its loop.
	const evil = MASCOT_CLIPS.evilloop;
	assert.deepEqual(evil.box, { left: 942, top: 338, width: 258, height: 235 });
	assert.equal(evil.box.width * 2, evil.video.width);
	assert.ok(game.indexOf('clip="evilloop"') < game.indexOf('clip="evil"'));
	assert.match(game, /clip="evilloop"[\s\S]*?visible=\{sefi === 'evil' &&\s+\(bonusIntroDone \|\| layoutWidth === 360\)/);
	assert.match(game, /clip="evil"[\s\S]*?suppressed=\{bonusLooping\}[\s\S]*?onend=\{\(\) => \(bonusIntroDone = true\)\}/);
});

test('Super bonus: water intro hands over to its seamless loop the same way', () => {
	const loop = MASCOT_CLIPS.waterloop;
	assert.deepEqual(loop.box, { left: 954, top: 223, width: 244, height: 348 });
	assert.equal(loop.box.width * 2, loop.video.width);
	assert.ok(loop.box.left + loop.box.width <= 1200 && loop.box.top + loop.box.height <= 670);
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	assert.ok(game.indexOf('clip="waterloop"') < game.indexOf('clip="water"'));
	assert.match(game, /clip="waterloop"[\s\S]*?visible=\{sefi === 'water' &&\s+\(bonusIntroDone \|\| layoutWidth === 360\)[\s\S]*?onarrive=\{\(\) => \(bonusLooping = true\)\}/);
	assert.match(game, /clip="water"[\s\S]*?suppressed=\{bonusLooping\}[\s\S]*?onend=\{\(\) => \(bonusIntroDone = true\)\}/);
});
test('every cat <video> draws the Safari stacked feed through WebGL, never raw', () => {
	const dir = new URL('../src/components/', import.meta.url);
	for (const name of ['Mascot.svelte', 'Welcome.svelte']) {
		const text = readFileSync(new URL(name, dir), 'utf8');
		assert.match(text, /mascotSource\(/, name);
		assert.match(text, /playStacked\(/, name);
		assert.match(text, /<canvas/, name);
	}
});
test('Pixi layout measures the DOM through visualRect (Safari reports un-zoomed rects inside CSS zoom)', () => {
	const dir = new URL('../src/', import.meta.url);
	for (const name of ['game/gpuPanels.ts', 'game/gpuBoard.ts', 'game/gpuRenderer.ts', 'game/gpuScene.ts', 'components/GpuBonusArt.svelte', 'components/GpuWinArt.svelte', 'components/WinCoins.svelte', 'components/Welcome.svelte']) {
		const text = readFileSync(new URL(name, dir), 'utf8');
		assert.doesNotMatch(text, /getBoundingClientRect/, name);
		assert.match(text, /visualRect\(/, name);
	}
});
