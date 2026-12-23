import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
	FLOCK_CROSS,
	FLOCK_EVERY,
	cloudAt,
	driftAt,
	emberAt,
	FLOCK_SPOTS,
	flockAt,
	palmSway,
	sceneArt,
	sceneLife,
	sceneSource,
} from '../src/game/sceneLife.ts';
const ALL = ['base', 'normal', 'super', 'hidden'].flatMap((name) =>
	[false, true].map((portrait) => ({ name, portrait })),
);
test('every scene has its picture and a living layer inside it', () => {
	for (const art of ALL) {
		const src = sceneSource(art.name, art.portrait),
			life = sceneLife(art);
		assert.ok(existsSync(new URL('../static/' + src.slice(2), import.meta.url)), src);
		assert.deepEqual(sceneArt(src), art);
		for (const polygon of [life.sky, life.water])
			polygon.forEach((v, i) => assert.ok(v >= 0 && v <= (i % 2 ? life.height : life.width) + 1, src));
		assert.ok(life.sun.x < life.width && life.sun.y < life.height);
	}
	assert.equal(sceneArt('./assets/the-gates/restyle/other.webp'), null);
});
test('clouds, birds and particles move without jumping on screen', () => {
	for (const art of ALL) {
		const life = sceneLife(art);
		for (let i = 0; i < 8; i++)
			for (let t = 0; t < 200; t += 0.5) {
				const a = cloudAt(i, t, life),
					b = cloudAt(i, t + 0.5, life);
				// A wrap only happens fully off the right edge.
				if (b.x < a.x) assert.ok(a.x >= life.width - 15, `${art.name} ${i}`);
				else assert.ok(b.x > a.x);
			}
		for (let i = 0; i < 40; i++)
			for (let t = 0; t < 40; t += 0.25) {
				const a = driftAt(life.drift, i, t),
					b = driftAt(life.drift, i, t + 0.01);
				assert.ok(Math.abs(b.y - a.y) < 0.02 || (a.alpha < 0.1 && b.alpha < 0.1), life.drift);
			}
	}
	assert.equal(flockAt(FLOCK_CROSS + 0.1, sceneLife(ALL[0])), null);
	assert.ok(flockAt(FLOCK_EVERY + 1, sceneLife(ALL[0])));
	for (let t = 0; t < 60; t += 0.1) assert.ok(Math.abs(palmSway(t, 1)) <= 9.5);
});

test('sparks burn out above the bowl; the flock is loose and slow', () => {
	for (let t = 0; t < 20; t += 0.1)
		for (let i = 0; i < 9; i++) assert.ok(emberAt(t, i, 1).size >= 0 && emberAt(t, i, 1).y > -160);
	assert.ok(FLOCK_CROSS >= 30);
	for (let i = 1; i < FLOCK_SPOTS.length; i++)
		assert.ok(Math.hypot(FLOCK_SPOTS[i][0] - FLOCK_SPOTS[i - 1][0], FLOCK_SPOTS[i][1] - FLOCK_SPOTS[i - 1][1]) > 120);
});
