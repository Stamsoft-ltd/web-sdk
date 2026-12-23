import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
	CLUSTER_SYMBOLS,
	CLUSTER_GESTURE_MS,
	clusterClock,
	clusterFrame,
} from '../src/game/symbolClusterMotion.ts';
test('every symbol draws through the tile renderer (restyle 2026-12-07, Key included)', () => {
	assert.equal(CLUSTER_SYMBOLS.length, 12);
	for (const n of [
		'CRYSTAL_ORB',
		'SACRED_EYE',
		'SUN_MEDALLION',
		'GUARDIAN_MASK',
		'RUNE_CHALICE',
		'WILD',
		'RED_GEM',
		'BLUE_GEM',
		'GREEN_GEM',
		'PURPLE_GEM',
		'AMBER_GEM',
	])
		assert.ok(CLUSTER_SYMBOLS.includes(n));
	assert.ok(CLUSTER_SYMBOLS.includes('KEY'));
});
test('one bounded gesture, three CCW Orb turns and one Sun turn, no looping', () => {
	const rest = clusterFrame(0),
		end = clusterFrame(CLUSTER_GESTURE_MS);
	assert.equal(rest.eyeX, 0);
	assert.equal(end.eyeX, 0);
	assert.equal(end.active, 0);
	assert.equal(end.orbAngle, -6 * Math.PI);
	assert.equal(end.sunAngle, 2 * Math.PI);
	assert.deepEqual(clusterFrame(5000), end);
	for (let t = 0; t <= CLUSTER_GESTURE_MS; t++) {
		const f = clusterFrame(t);
		assert.ok(Math.abs(f.eyeX) <= 44 && Math.abs(f.eyeY) <= 13);
		assert.ok(f.irisWidth >= 110 && f.irisWidth <= 131);
		assert.ok(f.active >= 0 && f.active <= 1);
		assert.ok(f.orbAngle <= 0 && f.orbAngle >= -Math.PI * 6);
	}
});
test('speed change accelerates remaining gesture without reset; paused and reduced hold', () => {
	const normal = clusterClock(0, 100, 'normal');
	assert.equal(normal, 100);
	const fast = clusterClock(normal, 100, 'fast');
	assert.equal(fast, 300);
	assert.equal(clusterClock(fast, 100, 'turbo'), 600);
	assert.equal(clusterClock(fast, 100, 'turbo', true), fast);
	assert.equal(clusterClock(600, 100, 'turbo'), 900);
	assert.equal(clusterClock(1700, 100, 'turbo'), CLUSTER_GESTURE_MS);
	assert.deepEqual(clusterFrame(500, true), clusterFrame(0));
});
test('every symbol icon and card exists on disk', async () => {
	const { SYMBOL_ICONS, SYMBOL_CARDS } = await import('../src/game/art.ts');
	for (const name of CLUSTER_SYMBOLS)
		for (const map of [SYMBOL_ICONS, SYMBOL_CARDS])
			await readFile(new URL('../static/' + map[name].replace(/^\.\//, ''), import.meta.url));
});
test('layered art uses Spine slot order and existing lifecycle; no extra renderer or timer', async () => {
	const board = await readFile(new URL('../src/game/gpuBoard.ts', import.meta.url), 'utf8');
	const layers = await readFile(
		new URL('../src/game/gpuClusterSymbols.ts', import.meta.url),
		'utf8',
	);
	assert.match(board, /addSlotObject\('body', tile.cluster.view\)/);
	assert.match(board, /removeSlotObject\('body'\)/);
	assert.match(board, /clusterArt\?\.destroy\(\)/);
	assert.match(layers, /slot.color.a = 0/);
	assert.match(layers, /body.a, body.c, body.b, body.d, body.worldX, body.worldY/);
	assert.doesNotMatch(
		layers,
		/requestAnimationFrame|setInterval|new Application|\.source\.update\(/,
	);
});

