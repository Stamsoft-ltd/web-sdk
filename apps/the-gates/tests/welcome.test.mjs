import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
	fitWelcome,
	welcomeSlide,
	welcomeSwipe,
	startWelcomeRotation,
	WELCOME_CARDS,
	WELCOME_ROTATION_MS,
} from '../src/game/welcome.ts';

test('landing fits portrait, landscape and desktop without changing the card aspect ratio', () => {
	for (const [width, height] of [
		[320, 568],
		[390, 844],
		[667, 375],
		[844, 390],
		[1200, 680],
		[1440, 900],
		[1920, 1080],
	]) {
		const frame = fitWelcome(width, height);
		assert.ok(frame.width * frame.scale <= width + 1e-9);
		assert.ok(frame.height * frame.scale <= height + 1e-9);
		assert.equal(frame.portrait, width < height);
		assert.equal(frame.compact, width >= height && height < 540);
	}
	// Landscape shows the whole Figma splash stage (11803:23629); portrait its own column.
	assert.deepEqual([fitWelcome(1440, 900).width, fitWelcome(1440, 900).height], [1200, 670]);
	assert.deepEqual([fitWelcome(844, 390).width, fitWelcome(844, 390).height], [1200, 670]);
	assert.deepEqual([fitWelcome(390, 844).width, fitWelcome(390, 844).height], [360, 600]);
});

test('carousel wraps all three cards and accepts only deliberate horizontal swipes', () => {
	assert.equal(WELCOME_CARDS.length, 3);
	assert.equal(welcomeSlide(2, 1), 0);
	assert.equal(welcomeSlide(0, -1), 2);
	assert.equal(welcomeSlide(1, 1), 2);
	assert.equal(welcomeSwipe(-80, 10), 1);
	assert.equal(welcomeSwipe(80, -10), -1);
	for (const [x, y] of [
		[39, 0],
		[10, 90],
		[80, 80],
		[0, 0],
	])
		assert.equal(welcomeSwipe(x, y), 0);
});

test('rotation schedules exactly every three seconds and releases its timer on cleanup', () => {
	let scheduled,
		interval,
		removed,
		count = 0;
	const stop = startWelcomeRotation(
		() => {
			count++;
		},
		{
			setInterval(fn, ms) {
				scheduled = fn;
				interval = ms;
				return 17;
			},
			clearInterval(id) {
				removed = id;
			},
		},
	);
	assert.equal(WELCOME_ROTATION_MS, 3000);
	assert.equal(interval, 3000);
	scheduled();
	scheduled();
	assert.equal(count, 2);
	stop();
	assert.equal(removed, 17);
});

test('landing carousel is isolated and cleaned up without a pause button; tagline is not rendered', () => {
	const source = readFileSync(new URL('../src/components/Welcome.svelte', import.meta.url), 'utf8');
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	assert.match(source, /!layout.portrait \|\| reduced \|\| hovered \|\| !visible/);
	assert.match(source, /return startWelcomeRotation/);
	assert.match(source, /removeEventListener\('visibilitychange'/);
	assert.match(source, /onpointerup/);
	assert.match(source, /welcomeSwipe\(/);
	assert.match(source, /event.key === 'ArrowRight'/);
	assert.match(source, /aria-hidden=\{layout.portrait && slide !== index\}/);
	// No pause-button state (the splash cat's `video.paused` read is fine).
	assert.doesNotMatch(source, /PAUSE CARDS|let paused|paused = |paused\b(?!\s*&&)(?<!\.paused)/);
	assert.doesNotMatch(source + game, /t\('INTRO'\)|Beyond every gate/);
	// Before entry, Space only continues (never spins): see the Space-on-splash test.
	assert.match(game, /if \(!entered\) \{[\s\S]*?enterGame\(\);[\s\S]*?return;\s*\}/);
});

test('updated landing cards retain approved order and copy keys', () => {
	assert.deepEqual(WELCOME_CARDS, [
		{ value: 'CASCADING WINS', text: 'INTRO CASCADING COPY' },
		{ value: 'INTRO MAX WIN TITLE', text: 'INTRO MAX WIN COPY' },
		{ value: 'THREE BONUS MODES', text: 'INTRO BONUS MODES COPY' },
	]);
	const gpu = readFileSync(new URL('../src/game/gpuScene.ts', import.meta.url), 'utf8');
	assert.match(gpu, /labelFit\(\s*card.title,\s*translate\(WELCOME_CARDS\[i\]\.value\)\.toUpperCase\(\)/);
});

test('landing continue target covers the full screen in every layout without swallowing swipes', () => {
	const source = readFileSync(new URL('../src/components/Welcome.svelte', import.meta.url), 'utf8');
	assert.match(
		source,
		/onclick=\{\(event\) => \{\s*if \(active && \(!swiped \|\| event.detail === 0\)\) enter\(\);/,
	);
	assert.match(source, /onpointerdown=\{\(\) => \{\s*swiped = false;/);
	assert.match(source, /swiped = true;\s*move\(direction\)/);
	assert.match(
		source,
		/\.landing-enter \{\s*position: absolute;\s*inset: 0;\s*width: 100%;\s*height: 100%;/,
	);
	assert.doesNotMatch(source, /\.(?:compact|portrait) \.landing-enter/);
});

test('splash v4 ships every Figma layer, gold centred labels and the live Sefi handover', async () => {
	const { SPLASH_FILES, SPLASH_GATES } = await import('../src/game/welcome.ts');
	const { existsSync } = await import('node:fs');
	// Plate, three gates (panels drawn in), medallion and Key (Figma 11988:15053); the backdrop is the
	// living terrace and the cascade is live board icons.
	assert.equal(SPLASH_FILES.length, 6);
	for (const src of SPLASH_FILES) assert.ok(existsSync(new URL(`../static/${src.slice(2)}`, import.meta.url)), src);
	assert.deepEqual(SPLASH_GATES.map((g) => g.textX), [210, 545, 880]);
	assert.deepEqual(SPLASH_GATES.map((g) => g.box.x), [31, 354, 701]);
	const gpu = readFileSync(new URL('../src/game/gpuScene.ts', import.meta.url), 'utf8');
	assert.match(gpu, /node\.style\.padding = 0;\s*node\.pivot\.x = -SHADOW\.distance \/ 2;/);
	assert.match(gpu, /continueText\.style\.wordWrap = false;/);
	// Labels centre on their measured glyphs, not a hand-tuned offset ("text is not ok here", 2026-12-22).
	assert.match(gpu, /captionInk = inkOffset\(continueText\)/);
	assert.match(gpu, /continueText\.y = SPLASH_PLATE\.fillY - captionInk \* continueText\.scale\.y/);
	assert.doesNotMatch(gpu, /__ctaDebug/);
	const welcome = readFileSync(new URL('../src/components/Welcome.svelte', import.meta.url), 'utf8');
	assert.match(welcome, /mountSefi\(catCanvas\)/);
	assert.match(welcome, /\.mascot\[data-clip="base"\]/);
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	assert.match(game, /<SefiRig[\s\S]*?instant=\{sefiFromSplash \|\| sefiFromBonus\}\s*concealed=\{sefiFromSplash && !!entryLeavingAt\}/);
	// The title must not translate to a value that is itself a key (translate runs twice).
	const i18n = readFileSync(new URL('../src/i18n/index.ts', import.meta.url), 'utf8');
	assert.match(i18n, /'INTRO MAX WIN TITLE': 'Max Win'/);
});

test('Space on the splash continues, and holding it does not roll into held-turbo spins', () => {
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	assert.match(
		game,
		/if \(!entered\) \{[\s\S]*?e\.preventDefault\(\);\s*if \(!e\.repeat\) \{\s*spaceHoldSuppressed = true;\s*enterGame\(\);/,
	);
});
