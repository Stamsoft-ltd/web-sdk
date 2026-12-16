import test from 'node:test';
import assert from 'node:assert/strict';
import { teaseWindows, teaseGlow, mysteryTeaseReel } from '../src/game/motion.ts';

// The gold column glow rides the Mystery entry's own timing (mysteryTease.test.mjs covers that).
const offsets = Array.from({ length: 6 }, () => Array(5).fill(500));
const wave = { speed: 'normal', kind: 'spin', cut: null, tail: 130, mysteryTease: true };

test('glow windows chain reels 3-6 and match the pending tease reel', () => {
	const windows = teaseWindows(wave, offsets);
	assert.deepEqual(windows.map((w) => w.reel), [2, 3, 4, 5]);
	for (let i = 1; i < windows.length; i++) assert.equal(windows[i].from, windows[i - 1].to);
	for (const w of windows) {
		const mid = (w.from + w.to) / 2;
		assert.equal(mysteryTeaseReel(wave, mid, offsets), w.reel);
		assert.ok(teaseGlow(mid, w) > 0.3);
		assert.equal(teaseGlow(w.to + 400, w), 0);
	}
});

test('no glow on ordinary waves, tumbles or after a skip', () => {
	assert.deepEqual(teaseWindows({ ...wave, mysteryTease: false }, offsets), []);
	assert.deepEqual(teaseWindows({ ...wave, kind: 'tumble' }, offsets), []);
	assert.deepEqual(teaseWindows({ ...wave, cut: 300 }, offsets), []);
});
