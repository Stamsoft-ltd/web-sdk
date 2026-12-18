import test from 'node:test';
import assert from 'node:assert/strict';
import { isMysteryEntry } from '../src/game/mysteryTease.ts';
import { cellMotion, mysteryTeaseReel, mysteryCardVisible, MYSTERY_REEL_DELAYS } from '../src/game/motion.ts';
import { initialState, reduceEvent, restorePrefix } from '../src/game/reducer.ts';
const board = (keys) =>
	Array.from({ length: 6 }, (_, c) =>
		Array.from({ length: 5 }, (_, r) => ({
			name: r === 2 && keys.includes(c) ? 'KEY' : 'AMBER_GEM',
		})),
	);
const reveal = (keys) => ({
	type: 'reveal',
	index: 1,
	spinId: 0,
	cascadeIndex: 0,
	gameType: 'basegame',
	board: board(keys),
	movements: [],
	mysteryEntry: true,
	anticipation: [0, 0, 1, 1, 1, 1],
});
// Each tease reel waits at least a second (user 2026-12-16: slower tease).
test('tease reels wait >= 1s each', () => {
	for (let r = 3; r < 6; r++) assert.ok(MYSTERY_REEL_DELAYS[r] - MYSTERY_REEL_DELAYS[r - 1] >= 1000);
});
const wave = (speed = 'normal') => ({
	speed,
	kind: 'spin',
	cut: null,
	tail: 130,
	mysteryTease: true,
});
const offsets = Array.from({ length: 6 }, () => Array(5).fill(500));
test('only explicit valid Mystery entry boards opt into suspense', () => {
	for (const keys of [
		[0, 1],
		[0, 1, 5],
		[0, 1, 3, 5],
		[0, 1, 2, 4, 5],
	])
		assert.equal(isMysteryEntry(reveal(keys)), true);
	for (const e of [
		{ ...reveal([0, 1]), mysteryEntry: false },
		{ ...reveal([0, 1]), spinId: 1 },
		{ ...reveal([0, 1]), anticipation: [0, 0, 0, 0, 0, 0] },
		reveal([0, 1, 2]),
	])
		assert.equal(isMysteryEntry(e), false);
});
test('reels1/2 land first, then every reel3..6 teases even on fast/turbo', () => {
	for (const speed of ['normal', 'fast', 'turbo']) {
		const w = wave(speed);
		let last = -1;
		for (let reel = 0; reel < 6; reel++) {
			const m = cellMotion(w, reel, 2, 500);
			assert.ok(m.delay > last);
			last = m.delay;
		}
		for (const [ms, reel] of [
			[700, 2],
			[1900, 3],
			[3000, 4],
			[4100, 5],
		])
			assert.equal(mysteryTeaseReel(w, ms, offsets), reel);
		assert.equal(mysteryTeaseReel(w, 5000, offsets), null);
	}
});
test('skip removes pending anticipation and old normal/turbo waves stay unchanged', () => {
	const w = { ...wave(), cut: 400 };
	assert.equal(mysteryTeaseReel(w, 450, offsets), null);
	assert.ok(cellMotion(w, 5, 0, 500).delay + cellMotion(w, 5, 0, 500).duration <= 530);
	assert.equal(
		cellMotion({ speed: 'turbo', kind: 'spin', cut: null, tail: 130 }, 5, 0, 500).delay,
		0,
	);
});

test('future card colours stay hidden until contact; reduced motion/ordinary waves are not hidden', () => {
	const w = wave(),
		c = cellMotion(w, 5, 0, 500);
	assert.equal(mysteryCardVisible(w, c.delay + c.duration - 1, c, false, 'dropping'), false);
	assert.equal(mysteryCardVisible(w, c.delay + c.duration, c, false, 'dropping'), true);
	assert.equal(mysteryCardVisible(w, 0, c, true, 'dropping'), true);
	assert.equal(mysteryCardVisible({ ...w, mysteryTease: false }, 0, c, false, 'dropping'), true);
	assert.equal(mysteryCardVisible(w, 0, c, false, 'idle'), true);
});
// User 2026-12-18: a preview Mystery buy showed no suspense (entry lacked the flags + valid Key shape).
test('preview Mystery/Extreme entry spins opt into the reel-by-reel tease', async () => {
	const { previewEvents } = await import('../src/game/preview.ts');
	for (const mode of ['MYSTERY', 'MYSTERY_EXTREME']) {
		const events = previewEvents(mode);
		const entry = events.find((e) => e.type === 'reveal');
		assert.equal(isMysteryEntry(entry), true, mode);
		const keys = entry.board.flatMap((col, reel) =>
			col.flatMap((cell, row) => (cell?.name === 'KEY' ? [`${reel}:${row}`] : [])),
		);
		const select = events.find((e) => e.type === 'mysterySelect');
		assert.deepEqual(select.positions.map((p) => `${p.reel}:${p.row}`), keys);
		assert.equal(events.filter((e) => e.type === 'reveal' && isMysteryEntry(e)).length, 1);
	}
	assert.equal(isMysteryEntry(previewEvents('SUPER').find((e) => e.type === 'reveal')), false);
});
