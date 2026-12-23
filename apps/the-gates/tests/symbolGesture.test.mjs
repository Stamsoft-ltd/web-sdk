import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SYMBOLS } from '../src/game/contract.ts';
import { CLUSTER_GESTURE_MS } from '../src/game/symbolClusterMotion.ts';
import { speedFactor } from '../src/game/uiPolicy.ts';
import { tumbleFlightTiming } from '../src/game/tumbleFlight.ts';
import { TIMING, winHold } from '../src/game/presentation.ts';
import { ICON, IDLE_STRENGTH, bend, idleGestures, symbolGesture } from '../src/game/symbolGesture.ts';

const shape = (name, p, k = 1) => {
	const g = symbolGesture(name, p, k);
	return JSON.stringify([g, bend(name, g, 60, 150), bend(name, g, 220, 60)].map((v) => ({ ...v, phase: 0, flash: 0 })));
};
test('every symbol has its own win act that starts and ends on the resting picture', () => {
	const acts = new Set();
	for (const name of SYMBOLS) {
		const rest = symbolGesture(name, 0);
		assert.deepEqual(symbolGesture(name, 1), rest, name);
		assert.notEqual(shape(name, 0.3), shape(name, 0), `${name} moves`);
		acts.add(shape(name, 0.3) + shape(name, 0.55));
		// No jump on the way in or out: a full sun turn is the same picture as none.
		for (const p of [0.001, 0.999]) {
			const g = symbolGesture(name, p);
			assert.ok(Math.abs(g.scaleX - 1) < 0.03 && Math.abs(g.scaleY - 1) < 0.03, `${name} ${p}`);
			assert.ok(Math.abs(Math.sin(g.rotation)) < 0.02 && Math.abs(Math.sin(g.rays / 2)) < 0.02, `${name} ${p}`);
			assert.ok(Math.abs(g.x) < 2 && Math.abs(g.y) < 2 && g.flash < 0.05, `${name} ${p}`);
		}
	}
	assert.equal(acts.size, SYMBOLS.length);
});
test('no gesture throws a symbol out of its cell', () => {
	for (const name of SYMBOLS)
		for (let p = 0; p <= 1; p += 0.02) {
			const g = symbolGesture(name, p);
			assert.ok(Math.abs(g.x) <= 50 && Math.abs(g.y) <= 40, name);
			assert.ok(Math.abs(g.scaleX) <= 1.4 && g.scaleY <= 1.4 && g.scaleY >= 0.7, name);
			for (const [x, y] of [[70, 110], [370, 110], [220, 20], [110, 160], [330, 160]]) {
				const [bx, by] = bend(name, g, x, y);
				assert.ok(bx > 0 && bx < ICON.width && by > -40 && by < ICON.height, `${name} ${p}`);
			}
		}
});
test('WILD plaque stays still while its petals open', () => {
	const g = symbolGesture('WILD', 0.4);
	assert.deepEqual(bend('WILD', g, 150, 300), [150, 300]);
	assert.notDeepEqual(bend('WILD', g, 220, 60), [220, 60]);
});
test('a win stays up long enough for the act at every speed', () => {
	for (const speed of ['normal', 'fast', 'turbo']) {
		const { flight, arrival } = tumbleFlightTiming(speed);
		assert.ok(winHold(speed, false, false) + flight + arrival >= CLUSTER_GESTURE_MS / speedFactor(speed), speed);
	}
	assert.ok(winHold('normal', false, true) <= 200);
	assert.equal(winHold('normal', true, false), 150);
	assert.equal(TIMING.winHighlight, undefined);
});
test('a resting board always has a few symbols stirring, and spreads them over all cells', () => {
	const seen = new Set();
	for (let t = 1e6; t < 1e6 + 60000; t += 100) {
		const active = idleGestures(t);
		assert.ok(active.size >= 1 && active.size <= 3);
		for (const [cell, p] of active) {
			assert.ok(cell >= 0 && cell < 30 && p > 0 && p < 1);
			seen.add(cell);
		}
	}
	assert.equal(seen.size, 30);
	assert.ok(IDLE_STRENGTH < 1);
	const board = readFileSync(new URL('../src/game/gpuBoard.ts', import.meta.url), 'utf8');
	assert.match(board, /!state\.reduced && !state\.paused/);
});
