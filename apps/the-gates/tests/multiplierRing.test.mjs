import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
	MULT_RING_FILES,
	MULT_RING_SCALE,
	multRingBox,
	multiplierRingFrame,
} from '../src/game/multiplierRing.ts';

const src = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
test('gate portal v6 (Figma 11901:24242): five shipped layers, ring sized to the old 340-unit rim', () => {
	for (const file of MULT_RING_FILES)
		assert.ok(existsSync(new URL('../static/' + file.slice(2), import.meta.url)), file);
	assert.equal(MULT_RING_FILES.some((f) => f.includes('text')), false, 'value is drawn live');
	assert.ok(Math.abs(multRingBox('ring').width - 340) < 0.5);
	assert.ok(Math.abs(MULT_RING_SCALE - 340 / 310) < 1e-9);
	// Disc and plaque sit on the portal centre (within 5 rig units).
	for (const name of ['disc', 'plaque']) {
		const box = multRingBox(name);
		assert.ok(Math.abs(box.x) < 5 && Math.abs(box.y) < 5, name);
	}
});
test('portal motion: the disc turns once per 24 s, sparkles twinkle, reduced motion is still', () => {
	assert.ok(Math.abs(multiplierRingFrame(24000).discRotation - Math.PI * 2) < 1e-9);
	for (let t = 0; t < 5000; t += 50) {
		const f = multiplierRingFrame(t);
		assert.ok(f.sparkles >= 0.55 && f.sparkles <= 1);
	}
	assert.deepEqual(multiplierRingFrame(1234, true), { discRotation: 0, sparkles: 1 });
});
test('the ring replaces the lifebuoy in every gate and the "+N×" award uses the plaque', () => {
	const gate = src('components/TempleGate.svelte');
	assert.match(gate, /pose\.view\.addSlotObject\('portal-rim', ring\)/);
	assert.match(gate, /rim\.color\.a = 0;/);
	assert.match(gate, /if \(vortex\) vortex\.color\.a = 0;/);
	assert.match(gate, /plaque\.visible = visual\.badge === 'rounded';/);
	assert.match(src('game/gpuRewardFlight.ts'), /visual\.badge === 'rounded' && plaqueTexture/);
	assert.match(src('game/gpuRewardBadge.ts'), /if \(visual\.badge !== 'diamond'\) return;/);
});
