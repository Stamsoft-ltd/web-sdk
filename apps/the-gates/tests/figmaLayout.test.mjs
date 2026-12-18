import test from 'node:test';
import assert from 'node:assert/strict';
import { fitFigmaLayout, DESKTOP_MIN_SCALE, BOARD_WINDOW, BOARD_FRAME_BOX } from '../src/game/figmaLayout.ts';

test('desktop adds caption clearance and keeps the authored width', () => {
	const l = fitFigmaLayout(1200, 840);
	assert.equal(l.width, 1200);
	assert.equal(l.height, 680);
	assert.equal(l.scale, 1);
	assert.equal(l.portrait, false);
	assert.equal(l.compact, false);
});
test('portrait adaptation contains the complete board and control stage', () => {
	const l = fitFigmaLayout(390, 844, true);
	assert.equal(l.portrait, true);
	assert.equal(l.width, 360);
	assert.equal(l.height, 628);
	assert.ok(l.width * l.scale <= 390);
	assert.ok(l.height * l.scale <= 830 + 1e-9);
	assert.ok(44 * l.scale >= 44, 'portrait bet controls remain 44px+');
});
test('compact landscape keeps tappable controls instead of tiny desktop buttons', () => {
	const l = fitFigmaLayout(844, 390, true);
	assert.equal(l.compact, true);
	assert.equal(l.width, 800);
	assert.equal(l.height, 360);
	assert.ok(48 * l.scale >= 44);
	assert.ok(l.height * l.scale <= 376);
});
test('empty or short viewport never gets a negative fit', () => {
	for (const [w, h] of [
		[0, 0],
		[1, 1],
		[300, 20],
	])
		assert.ok(fitFigmaLayout(w, h).scale >= 0);
});

test('portrait intro has independent clearance after shortening the game stage', () => {
	for (const [w, h] of [[320, 568]]) {
		const l = fitFigmaLayout(w, h, true);
		assert.ok(740 * l.introScale <= h - 14 + 1e-9);
		assert.ok(360 * l.introScale <= w + 1e-9);
	}
});

test('board v2 (Figma 11869:52608): bed 689.26x475.33 at (257.70, 56.50), frame 771x595 at (217, -9)', () => {
	const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
	near(BOARD_WINDOW.left * 777, 257.702 - 209);
	near(BOARD_WINDOW.top * 574, 56.499 - 9);
	near((BOARD_WINDOW.left + BOARD_WINDOW.width) * 777, 257.702 + 689.26 - 209);
	near((BOARD_WINDOW.top + BOARD_WINDOW.height) * 574, 56.499 + 475.334 - 9);
	near(BOARD_FRAME_BOX.left * 777, 217 - 209);
	near(BOARD_FRAME_BOX.top * 574, -9 - 9);
	near(BOARD_FRAME_BOX.width * 777, 771);
	near(BOARD_FRAME_BOX.height * 574, 595);
});

// Review 2026-12-17: popouts must not just scale the desktop stage (R-10/R-13).
test('desktop windows too small for the desktop stage use the compact stage', () => {
	for (const [w, h] of [
		[400, 225],
		[760, 520],
		[844, 390],
		[667, 375],
	]) {
		const fit = fitFigmaLayout(w, h, false);
		assert.equal(fit.compact, true, `${w}x${h}`);
		assert.equal(fit.width, 800);
		assert.ok(fit.width * fit.scale <= w + 1e-9);
		assert.ok(fit.height * fit.scale <= h - 14 + 1e-9);
	}
	for (const [w, h] of [
		[1200, 500],
		[1440, 900],
		[1920, 1080],
	]) {
		const fit = fitFigmaLayout(w, h, false);
		assert.equal(fit.compact, false, `${w}x${h}`);
		assert.equal(fit.width, 1200);
		assert.ok(fit.scale >= DESKTOP_MIN_SCALE);
	}
});

test('portrait layout stays orientation-based regardless of device signal', () => {
	for (const mobile of [false, true]) {
		const fit = fitFigmaLayout(390, 844, mobile);
		assert.equal(fit.portrait, true);
		assert.equal(fit.width, 360);
		assert.equal(fit.compact, false);
	}
});

test('modal chrome is responsive and short viewport rules copy shrinks', async () => {
	const { readFileSync } = await import('node:fs');
	const css = readFileSync(new URL('../src/figma.css', import.meta.url), 'utf8');
	assert.match(css, /--close-size: clamp\(26px/);
	const rules = readFileSync(new URL('../src/components/Rules.svelte', import.meta.url), 'utf8');
	assert.match(rules, /grid-auto-rows: minmax\(0, 1fr\)/);
	assert.match(rules, /clamp\(10px, 3.2vh, 13px\)/);
});
