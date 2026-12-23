import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { mascotSource, mascotClip, mascotBox, mascotOnce, mascotStill, MASCOT_CLIPS, MASCOT_FILES, MASCOT_PORTRAIT_BOX } from '../src/game/mascot.ts';
import { createMascotReactions } from '../src/game/mascotReactions.ts';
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
	for (const [clip, name] of [['water', 'sefi-water']]) {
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
	assert.equal(mascotClip({ layoutWidth: 1200, bonus: true, tier: 'normal', entered: true }), 'dance');
	assert.equal(mascotClip({ layoutWidth: 360, bonus: true, tier: 'normal', entered: true }), 'dance');
	assert.equal(mascotClip({ layoutWidth: 1200, bonus: false, entered: false }), null);
	assert.equal(mascotClip({ layoutWidth: 360, bonus: false, entered: true }), 'base');
	assert.equal(mascotClip({ layoutWidth: 360, bonus: true, entered: true }), 'water');
	assert.equal(mascotClip({ layoutWidth: 360, bonus: false, entered: false }), null);
	for (const bonus of [false, true])
		assert.equal(mascotClip({ layoutWidth: 800, bonus, entered: true }), null);
});

test('mascot boxes keep the video aspect, clear the board and stay inside the stage above the HUD', () => {
	for (const [name, { box, video }] of Object.entries(MASCOT_CLIPS)) {
		// The one-shot spreads over the whole stage.
		if (mascotOnce(name)) continue;
		assert.ok(Math.abs(box.width / box.height - video.width / video.height) < 0.005, name);
		assert.ok(box.left >= 980, `${name}: right of the board frame`);
		assert.ok(box.left + box.width <= 1200, `${name}: inside the 1200px stage`);
		assert.ok(box.top + box.height <= 580, `${name}: authored feet above the HUD bar`);
	}
	const p = MASCOT_PORTRAIT_BOX,
		video = MASCOT_CLIPS.base.video;
	assert.equal(mascotBox('base', 360), p);
	// Base game: 1.6x (user 2026-12-22: the handoffs' 2x is too big), paws on the floor below the wall,
	// the idle's key over the board frame but clear of the symbols (they end at x ~925).
	const idle = mascotBox('base', 1200);
	assert.ok(Math.abs(idle.width - MASCOT_CLIPS.base.box.width * 1.6) < 1e-9);
	assert.ok(idle.left >= 925 && idle.left + idle.width <= 1230, JSON.stringify(idle));
	assert.ok(idle.top + idle.height > 590 && idle.top + idle.height < 600, 'paws on the floor, just over the bar edge (y 580)');
	// The intro is drawn like the live bonus cat that takes over from it.
	const intro = mascotBox('water', 1200);
	assert.ok(Math.abs(intro.width - 1200 * 1.2) < 1e-9 && Math.abs(intro.height - 670 * 1.2) < 1e-9);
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
	for (const file of MASCOT_FILES) assert.ok(file === 'provenance.json' || provenance.assets[file], file);
	// Live cat: one texture and one still replaced the base-game clips; only the Super intro is a video.
	assert.equal(MASCOT_FILES.length, 6);
	for (const clip of ['idle', 'spin', 'keys', 'loss', 'bigwin', 'waterloop', 'evil', 'evilloop', 'god', 'godloop']) {
		assert.ok(!keep.has(`assets/the-gates/mascot/sefi-${clip}.webm`), clip);
		assert.ok(!keep.has(`assets/the-gates/mascot/sefi-${clip}-stacked.mp4`), clip);
	}
	assert.ok(!MASCOT_FILES.some((f) => f.startsWith('sefi-bonus')), 'dance loop retired');
});

test('Super bonus intro clip: full-canvas one-shot from the idle pose, held, started after the intro card', () => {
	const { water } = MASCOT_CLIPS;
	assert.ok(!mascotOnce('base') && mascotOnce('water'));
	assert.deepEqual(water.box, { left: 0, top: 0, width: 1200, height: 670 });
	assert.ok(Math.abs(water.box.width / water.box.height - water.video.width / water.video.height) < 0.005);
	const component = readFileSync(new URL('../src/components/Mascot.svelte', import.meta.url), 'utf8');
	assert.match(component, /loop=\{!once\}/);
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	assert.match(game, /tier: visualTier/);
	assert.match(game, /clip="water"[\s\S]*?visible=\{sefi === 'water' && layoutWidth === 1200\}\s+hold=\{sefiWaits\}/);
	assert.match(game, /sefiWaits = \$derived\(runtime\.overlay\?\.kind === 'bonus' \|\| runtime\.bonusTransition\?\.kind === 'entry'\)/);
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
	// A pause overtaking play() (AbortError) is not a failure: it used to freeze the idle on its still.
	assert.match(component, /\.catch\(refused\)/);
	assert.match(component, /name !== 'AbortError'\) failed = 'error'/);
	assert.match(component, /\{#if still\}<img[\s\S]*?class:suppressed/);
	assert.match(component, /failed = 'slow'/);
	assert.match(component, /\{#if still\}<img/);
});

test('Game drives the live cat: wins, reactions ending, bonus intros ending', () => {
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	assert.match(game, /phase === 'winning'\) react\(sefiReactions\.win\(\)\)/);
	// On phones as well as on desktop, looking down at the board there.
	assert.match(game, /base = sefi === 'base' \|\| bonus,\s+phone = layoutWidth === 360;/);
	assert.match(game, /liveSefi\.watch\(base && busy, performance\.now\(\) \/ 1000, phone\)/);
	assert.match(game, /<SefiRig[\s\S]*?visible=\{sefi === 'base' \|\| sefiInBonus\}[\s\S]*?onend=\{\(reaction\) => react\(sefiReactions\.ended\(reaction\)\)\}/);
	const component = readFileSync(new URL('../src/components/Mascot.svelte', import.meta.url), 'utf8');
	assert.match(component, /onended=\{\(\) => onend\?\.\(\)\}/);
	assert.match(component, /if \(onend && arrived && \(reduced \|\| still\)\) onend\(\)/);
});

test('her still is placed from its handoff frame, so it lines up with the live cat', () => {
	const { box, video } = MASCOT_CLIPS.base;
	assert.deepEqual(box, { left: 960 + 90 / 4, top: 336 + 38 / 4, width: video.width / 4, height: video.height / 4 });
});

test('reactions: Big Win > Keys > Spin > Loss, one at a time, once per spin', () => {
	const r = createMascotReactions();
	assert.equal(r.spin(false), 'spin');
	assert.equal(r.keys(), 'keys', 'takes over at once');
	assert.equal(r.win(), 'bigwin');
	assert.equal(r.spin(false), 'bigwin', 'the next spin does not cut Big Win short');
	assert.equal(r.ended('spin'), 'bigwin', 'only the reaction on stage can end');
	assert.equal(r.ended('bigwin'), null);
	assert.equal(r.keys(), 'keys');
	assert.equal(r.ended('keys'), null);
	assert.equal(r.keys(), null, 'once per spin');
	r.spin(false);
	assert.equal(r.keys(true), 'spin', 'no Keys reaction when a win is about to replace it');
	assert.equal(r.ended('spin'), null);
	assert.equal(r.reset(), null);
	assert.equal(r.win(), null, 'nothing is armed before a spin');
});

test('no win: sad every time, a long sulk every third; Keys first; a new spin ends it', () => {
	const r = createMascotReactions();
	const lose = (fast = false) => (r.spin(fast), r.lost(fast));
	assert.deepEqual([lose(), lose(), lose(), lose()], ['sad', 'sad', 'loss', 'sad']);
	assert.equal(r.lost(false), 'sad', 'one round counts once');
	assert.equal(r.spin(false), 'spin', 'a new spin takes over at once');
	assert.equal(r.win(), 'bigwin');
	assert.equal(r.lost(false), 'bigwin', 'a round that won is not a loss');
	const keyed = createMascotReactions();
	keyed.spin(false);
	assert.equal(keyed.keys(), 'keys');
	assert.equal(keyed.lost(false), 'keys', 'finishes being excited');
	assert.equal(keyed.ended('keys'), 'sad');
	assert.equal(keyed.ended('sad'), null);
	keyed.spin(false), keyed.keys(), keyed.lost(false), keyed.spin(false);
	assert.equal(keyed.ended('keys'), null, 'dropped when the player spins again');
	const fast = createMascotReactions();
	assert.deepEqual([fast.spin(true), fast.lost(true), fast.ended('spin')], ['spin', 'spin', null]);
	assert.deepEqual([fast.spin(true), fast.lost(true)], [null, 'sad']);
	assert.equal(fast.spin(true), null, 'fast rounds: eyes back on the board, not sad through the next spin');
});

test('fast and turbo rounds react to every third spin only', () => {
	const r = createMascotReactions();
	const played = [];
	for (let i = 0; i < 6; i++) played.push(r.spin(true)), r.ended('spin');
	assert.deepEqual(played, ['spin', null, null, 'spin', null, null]);
});

test('Hidden bonus: the live goddess flies out and back in step with her act', async () => {
	const { ACTS } = await import('../src/game/mascotRig.ts');
	const rig = readFileSync(new URL('../src/components/SefiRig.svelte', import.meta.url), 'utf8');
	const seconds = Number(rig.match(/sefi-flight (\d\.\d)s/)[1]);
	assert.equal(seconds, ACTS.god.seconds);
	// Paws leave the floor as the canvas starts to move and are planted once it is back.
	const [, up] = rig.match(/0%,\s+([\d.]+)% \{\s+transform: none;/), [, down] = rig.match(/([\d.]+)%,\s+100% \{\s+transform: none;/);
	assert.ok(ACTS.god.pose((up / 100) * seconds - 0.02).air < 0.05);
	assert.ok(ACTS.god.pose((down / 100) * seconds + 0.02).air < 0.05);
	assert.ok(ACTS.god.pose(1.5).air === 1);
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	assert.match(game, /untrack\(\(\) => \(bonusIntroDone = bonusLooping = false\)\)/);
});

test('Normal and Super bonus: the live cat dances, or takes over from the water intro, standing where the bonus cats stand', async () => {
	const { liveBonusBox } = await import('../src/game/mascot.ts');
	const base = MASCOT_CLIPS.base.box, water = mascotBox('water', 1200), live = liveBonusBox(1200);
	assert.ok(Math.abs(live.left - water.left - base.left * 1.2) < 1e-9 && Math.abs(live.top - water.top - base.top * 1.2) < 1e-9);
	assert.ok(Math.abs(live.width - base.width * 1.2) < 1e-9);
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	for (const loop of ['waterloop', 'evilloop', 'evil', 'godloop', 'god']) assert.ok(!game.includes(`clip="${loop}"`), 'the loop videos are not loaded any more');
	// The evil cat is DEGEN mode's; the Normal bonus has the dancing one (user 2026-12-23).
	assert.match(game, /if \(sefi === 'base'\) return mode === 'DEGEN' && !entryLeavingAt \? 'evil' : null;/);
	assert.match(game, /if \(sefi === 'dance' \|\| sefi === 'god'\) return sefiWaits \? null : sefi;/);
	assert.match(game, /sefi === 'water' && \(bonusIntroDone \|\| layoutWidth === 360\) \? 'nile' : null/);
	assert.match(game, /<SefiRig[\s\S]*?scene=\{sefiScene\}[\s\S]*?onarrive=\{\(\) => \(bonusLooping = true\)\}/);
	assert.match(game, /clip="water"[\s\S]*?suppressed=\{bonusLooping\}[\s\S]*?onend=\{\(\) => \(bonusIntroDone = true\)\}/);
});
test('the bonus cat <video> draws the Safari stacked feed through WebGL, never raw', () => {
	const dir = new URL('../src/components/', import.meta.url);
	for (const name of ['Mascot.svelte']) {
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
