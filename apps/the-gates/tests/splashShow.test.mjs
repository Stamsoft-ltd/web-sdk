import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CASCADE_MS, DUST_MS, bulbLight, bulbRing, cascadeFrame, dustPuff, sheenAt } from '../src/game/splashIdle.ts';
import { SPLASH_CASCADE, SPLASH_WINDOWS } from '../src/game/welcome.ts';

test('the cascade gate rests, pops, and drops the next trio without a jump', () => {
	for (let i = 0; i < 3; i++) {
		assert.deepEqual(cascadeFrame(-500, i), cascadeFrame(0, i), 'still while the gates land');
		assert.deepEqual({ ...cascadeFrame(0, i) }, { set: 0, fall: 0, scaleX: 1, scaleY: 1, burst: 0 });
		const last = cascadeFrame(CASCADE_MS - 1, i),
			next = cascadeFrame(CASCADE_MS, i);
		assert.equal(last.set, next.set);
		assert.ok(Math.abs(last.fall) < 0.01 && Math.abs(last.scaleX - next.scaleX) < 0.02);
		let set = 0;
		for (let t = 0; t < CASCADE_MS * 4; t += 8) {
			const f = cascadeFrame(t, i);
			// The trio only changes while nothing is on show.
			if (f.set !== set) assert.ok(f.fall === 1 && Math.abs(cascadeFrame(t - 8, i).scaleX) < 0.1);
			set = f.set;
		}
		assert.equal(set, 4);
	}
	for (const trio of SPLASH_CASCADE.sets) assert.equal(new Set(trio).size, 3);
});
test('max-win bulbs are evenly spaced inside the window and chase', () => {
	const ring = bulbRing(28, 93, 63),
		w = SPLASH_WINDOWS[1],
		gaps = ring.map((p, i) => Math.hypot(p.x - ring[(i + 1) % 28].x, p.y - ring[(i + 1) % 28].y));
	assert.ok(Math.max(...gaps) - Math.min(...gaps) < 6);
	for (const p of ring) {
		assert.ok(Math.abs(p.x) + 8 < (w.right - w.left) / 2 && Math.abs(p.y) + 8 < (w.bottom - w.top) / 2);
	}
	for (let t = 0; t < 3000; t += 50) {
		const lights = ring.map((_, i) => bulbLight(t, i, 28));
		assert.ok(lights.every((v) => v >= 0 && v <= 1) && lights.some((v) => v > 0.5) && lights.some((v) => v === 0));
	}
});
test('sheen passes once per period and dust settles', () => {
	assert.equal(sheenAt(100, 250, 5200, 900), null);
	assert.equal(sheenAt(700, 250, 5200, 900), 0.5);
	assert.equal(sheenAt(3000, 250, 5200, 900), null);
	assert.equal(sheenAt(5900, 250, 5200, 900), 0.5);
	assert.equal(dustPuff(-1, 0, 11), null);
	assert.equal(dustPuff(DUST_MS, 0, 11), null);
	assert.ok(dustPuff(DUST_MS - 1, 0, 11).alpha < 0.01);
});
test('the splash plays over the living terrace and hands its clock to the game', () => {
	const gpu = readFileSync(new URL('../src/game/gpuScene.ts', import.meta.url), 'utf8');
	assert.match(gpu, /if \(life && entering && !engine\.entry!\.reduced\) life\.draw\(lifeClock\)/);
	assert.match(gpu, /if \(!reduced\) \{\s*if \(!leaving\) lifeClock \+= dt;/);
	// A destroyed sprite has no texture: reading it back threw and froze the game after Continue.
	assert.doesNotMatch(gpu, /dim\.texture/);
	assert.match(gpu, /for \(const \{ life \} of pictures\) life\.destroy\(\)/);
});
