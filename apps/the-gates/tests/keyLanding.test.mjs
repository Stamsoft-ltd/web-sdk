import test from 'node:test';
import assert from 'node:assert/strict';
import {
	KEY_LAND_MS,
	keyHeartbeat,
	keyLandFrame,
	keyLandRate,
} from '../src/game/scatterCelebration.ts';

test('every Key landing spins once, pops and bursts, then hands back to rest', () => {
	const start = keyLandFrame(0, 1);
	assert.equal(start.active, true);
	assert.ok(start.flash > 0.5, 'gold flash at contact');
	// Coin spin (eased): edge-on at the quarter turn (~222 ms), face-on again by the end;
	// never zero width.
	assert.ok(keyLandFrame(222, 1).flip < 0.2);
	assert.ok(keyLandFrame(560, 1).flip > 0.99);
	for (let t = 0; t < KEY_LAND_MS; t += 10) assert.ok(keyLandFrame(t, 1).flip >= 0.04);
	assert.ok(keyLandFrame(380, 1).scale > 1.1, 'pops at mid spin');
	const end = keyLandFrame(KEY_LAND_MS, 1);
	assert.equal(end.active, false);
	assert.equal(end.scale, 1);
	assert.equal(end.flip, 1);
	assert.equal(end.sparks.length, 0);
});

test('later Keys in the same spin land bigger and chime higher', () => {
	const first = keyLandFrame(380, 1),
		second = keyLandFrame(380, 2);
	assert.ok(second.scale > first.scale);
	assert.ok(second.sparks.length > first.sparks.length);
	assert.ok(keyLandFrame(300, 2).ring.radius > keyLandFrame(300, 1).ring.radius);
	assert.equal(keyLandRate(1), 1);
	assert.ok(keyLandRate(2) > keyLandRate(1));
	assert.ok(keyLandRate(9) <= 1.26);
});

test('reduced motion keeps only a soft flash; two Keys on the board beat together', () => {
	const reduced = keyLandFrame(100, 2, true);
	assert.equal(reduced.flip, 1);
	assert.equal(reduced.scale, 1);
	assert.equal(reduced.sparks.length, 0);
	assert.equal(keyHeartbeat(1000, 1), 0);
	const beats = Array.from({ length: 90 }, (_, i) => keyHeartbeat(i * 10, 2));
	assert.ok(Math.max(...beats) > 0.9 && Math.min(...beats) < 0.3);
	assert.equal(keyHeartbeat(500, 2, true), 0.5);
});
