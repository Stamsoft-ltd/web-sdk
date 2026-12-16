import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
	WIN_COIN_ORIGINS,
	WIN_DIM_ALPHA,
	WIN_LAYERS,
	WIN_LAYER_FILES,
	WIN_ENTRY,
	winDimAlpha,
	winLayerFrame,
	winLayerSrc,
	winStageFit,
} from '../src/game/winLayers.ts';

const file = (src) => new URL(`../static/${src.slice(2)}`, import.meta.url);
/** WebP VP8X canvas size (24-bit little-endian, minus one). */
const webpSize = (src) => {
	const b = readFileSync(file(src));
	assert.equal(b.toString('ascii', 12, 16), 'VP8X', src);
	return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
};

test('v7 (Figma 11932:158358): every tier ships its layers @2x in the Figma boxes, in Figma order', () => {
	assert.deepEqual(Object.keys(WIN_LAYERS), ['sweet', 'wild', 'epic', 'mythic', 'legendary', 'max']);
	// Wild, Legendary and Max tuck the tier word under the banner; the others lay it on top.
	const under = new Set(['wild', 'legendary', 'max']);
	for (const [art, layers] of Object.entries(WIN_LAYERS)) {
		const names = layers.map((l) => l.name);
		assert.deepEqual(
			names,
			['amount-plate', 'wing-left', 'wing-right', ...(under.has(art) ? ['text-tier', 'banner', 'text-win'] : ['banner', 'text-win', 'text-tier'])],
			art,
		);
		for (const layer of layers) {
			const src = winLayerSrc(art, layer.name);
			assert.ok(existsSync(file(src)), src);
			if (layer.name === 'banner' || layer.name === 'amount-plate') continue; // bonus-v7 art
			const [w, h] = webpSize(src);
			// WIN is one shared image; Wild's box (393x141) has the same aspect within 1%.
			if (layer.name === 'text-win') assert.ok(Math.abs(w / h / (layer.width / layer.height) - 1) < 0.01, src);
			else assert.ok(Math.abs(w - layer.width * 2) <= 2 && Math.abs(h - layer.height * 2) <= 2, `${src} ${w}x${h}`);
		}
		const plate = layers.find((l) => l.name === 'amount-plate');
		assert.deepEqual([plate.x, plate.y, plate.width, plate.height], [391, 486, 420, 90]);
	}
	// Shared with the bonus-won screens: one banner (Sweet has its own tinted copy) and one plate.
	assert.equal(winLayerSrc('epic', 'banner'), './assets/the-gates/bonus-v7/banner.webp');
	assert.equal(winLayerSrc('sweet', 'banner'), './assets/the-gates/wins-v7/sweet/banner.webp');
	assert.equal(winLayerSrc('max', 'amount-plate'), './assets/the-gates/bonus-v7/spins-plate.webp');
	assert.equal(new Set(Object.keys(WIN_LAYERS).map((a) => winLayerSrc(a, 'text-win'))).size, 1);
	const provenance = JSON.parse(readFileSync(file('./assets/the-gates/wins-v7/provenance.json'), 'utf8'));
	for (const src of WIN_LAYER_FILES.filter((f) => f.includes('/wins-v7/')))
		assert.ok(provenance.sha256[src.replace('./assets/the-gates/wins-v7/', '')], src);
	// No v6 leftovers: rays, glows, gems or signature symbols are not in the design.
	assert.ok(!WIN_LAYER_FILES.some((f) => /wins-v6|rays|glow|gem-|bloom|sparkles/.test(f)));
});

test('tier word drops from the top, WIN rises from the bottom, wings unfold, and all settle on the Figma pose', () => {
	assert.ok(winLayerFrame('text-tier', WIN_ENTRY.tier[0] + 20).y < -300, 'tier word starts above');
	assert.ok(winLayerFrame('text-win', WIN_ENTRY.win[0] + 20).y > 300, 'WIN starts below');
	assert.ok(winLayerFrame('wing-left', WIN_ENTRY.wings[0] + 20).rotation > 0.5, 'left wing folded in');
	assert.ok(winLayerFrame('wing-right', WIN_ENTRY.wings[0] + 20).rotation < -0.5, 'right wing folded in');
	const settled = 2200;
	for (const layers of Object.values(WIN_LAYERS))
		for (const { name } of layers) {
			const f = winLayerFrame(name, settled);
			assert.ok(Math.abs(f.x) <= 6 && Math.abs(f.y) <= 6, `${name} position`);
			assert.ok(Math.abs(f.scaleX - 1) <= 0.06 && Math.abs(f.scaleY - 1) <= 0.06, `${name} scale`);
			assert.ok(Math.abs(f.rotation) <= 0.1, `${name} rotation`);
			assert.ok(f.alpha > 0.4 && f.alpha <= 1, `${name} alpha`);
		}
	// Idle keeps moving: wings flap, WIN beats.
	assert.notEqual(winLayerFrame('wing-left', 3000).rotation, winLayerFrame('wing-left', 3400).rotation);
	assert.notEqual(winLayerFrame('text-win', 2500).scaleX, winLayerFrame('text-win', 2800).scaleX);
});

test('the stage dims to Figma\'s 60% black; coins leave from the banner tips', () => {
	assert.equal(WIN_DIM_ALPHA, 0.6);
	assert.equal(winDimAlpha(0), 0);
	assert.ok(Math.abs(winDimAlpha(2000) - 0.6) < 1e-9);
	assert.ok(Math.abs(winDimAlpha(1000, true) - 0.6) < 1e-9);
	assert.deepEqual(WIN_COIN_ORIGINS.map((o) => o.side), [-1, 1]);
	for (const o of WIN_COIN_ORIGINS) assert.ok(o.x > 302 && o.x < 902 && o.y > 261 && o.y < 496);
	const gpu = readFileSync(new URL('../src/components/GpuWinArt.svelte', import.meta.url), 'utf8');
	assert.match(gpu, /WIN_COIN_ORIGINS\.map/);
	assert.match(gpu, /dim\.y = -exit\.y/);
});

test('reduced motion shows the Figma pose with a fade only', () => {
	for (const layers of Object.values(WIN_LAYERS))
		for (const { name } of layers) {
			const f = winLayerFrame(name, 1000, true);
			assert.deepEqual(f, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, alpha: 1 });
		}
});

test('stage fits the viewport; portrait keeps the central 940 units', () => {
	const desktop = winStageFit(1200, 670);
	assert.equal(desktop.scale, 1);
	assert.equal(desktop.x, 0);
	const phone = winStageFit(390, 844);
	assert.ok(Math.abs(phone.scale - 390 / 940) < 1e-9);
	const gpu = readFileSync(new URL('../src/components/GpuWinArt.svelte', import.meta.url), 'utf8');
	assert.match(gpu, /winStageFit\(bounds\.width, bounds\.height\)/);
	assert.doesNotMatch(gpu, /loadRig|findBone/);
});
