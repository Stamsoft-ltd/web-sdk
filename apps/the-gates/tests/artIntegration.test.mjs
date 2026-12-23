import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
	TextureAtlas,
	FakeTexture,
	AtlasAttachmentLoader,
	SkeletonJson,
} from '@esotericsoftware/spine-core';
import { ART_ROOT, MOTION_ROOT, SYMBOL_TILES, artTier } from '../src/game/art.ts';
import { SpinePose, loadRig } from '../src/game/spine.ts';
import {
	gatePlaybackTime,
	GATE_REWARD_HOLD_MS,
	GATE_REWARD_ENTER_MS,
	GATE_REWARD_DURATION_MS,
} from '../src/game/gatePlayback.ts';
import { gateCycleTracks, GATE_CYCLE } from '../src/game/gateAnimation.ts';
import { portalRemovalTracks, PORTAL_SECONDS } from '../src/game/portalAnimation.ts';
const ashProgress = (now, t) => Math.max(0, Math.min(1, (now - t.startedAt - t.delay) / Math.max(1, t.duration)));
import { cellMotion } from '../src/game/motion.ts';
const base = new URL('../static/assets/the-gates/art/animations/', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(`${name}.json`, base), 'utf8'));
function actor(name, atlasName, animations = {}) {
	const atlas = new TextureAtlas(readFileSync(new URL(`${atlasName}.atlas`, base), 'utf8'));
	for (const page of atlas.pages)
		page.setTexture(new FakeTexture({ width: page.width, height: page.height }));
	const json = read(name);
	json.animations = { ...json.animations, ...animations };
	return new SpinePose(
		new SkeletonJson(new AtlasAttachmentLoader(atlas)).readSkeletonData(json),
		'idle',
	);
}
test('12 restyle tiles exist as authoring source; the 2 used ones ship; tier mapping unchanged', () => {
	assert.equal(readdirSync(new URL('../tools/restyle/source/symbols/', import.meta.url)).filter((f) => f.endsWith('.png')).length, 12);
	assert.deepEqual(Object.keys(SYMBOL_TILES).sort(), ['AMBER_GEM', 'WILD']);
	for (const file of Object.values(SYMBOL_TILES))
		assert.ok(readFileSync(new URL('../../../../' + file.replace(/^\.\//, ''), base)).length);
	assert.equal(artTier(null), 'normal');
	assert.equal(artTier('hidden'), 'hidden');
	assert.equal(artTier('super'), 'super');
});
test('normal, fast, turbo and skip scrub the same portal track to completion before removal barrier', () => {
	for (const speed of ['normal', 'fast', 'turbo'])
		for (const cut of [null, 30]) {
			const timing = cellMotion({ speed, kind: 'remove', cut, tail: 65 }, 0, 0, 0);
			const p = actor('PURPLE_GEM', 'symbols-hidden', {
				remove: portalRemovalTracks(`event-42:0:0`),
			});
			const live = { startedAt: 100, seed: 'event-42:0:0', ...timing };
			p.sample(
				'remove',
				ashProgress(100 + timing.delay + timing.duration * 0.5, live) * PORTAL_SECONDS,
			);
			assert.ok(p.skeleton.findSlot('portal-rim').color.a > 0.9);
			p.sample(
				'remove',
				ashProgress(100 + timing.delay + timing.duration + 1, live) * PORTAL_SECONDS,
			);
			assert.equal(p.skeleton.findSlot('body').color.a, 0);
			assert.ok(
				p.skeleton.findSlot('portal-rim').color.a < 1e-6,
				'Spine float32 end key is visually transparent',
			);
			p.sample('idle', 0);
			assert.equal(p.skeleton.findSlot('body').color.a, 1, 'no stale removal alpha');
		}
});
test('contact land uses one bottom-pivot squash; repeated sample stays exact and can restore idle', () => {
	const p = actor('SUN_MEDALLION', 'symbols-normal');
	p.sample('land', 0.024);
	assert.ok(Math.abs(p.skeleton.findBone('impact').scaleX - 1.28) < 1e-6);
	assert.ok(Math.abs(p.skeleton.findBone('impact').scaleY - 0.68) < 1e-6);
	p.sample('land', 0.024);
	assert.ok(Math.abs(p.skeleton.findBone('impact').scaleX - 1.28) < 1e-6);
	p.sample('idle', 0);
	assert.equal(p.skeleton.findBone('impact').scaleX, 1);
});
test('gateOpen waits closed without reward; authoritative reward opens doors and spins out', () => {
	assert.equal(gatePlaybackTime(999999, 100, null), GATE_CYCLE.openStart);
	assert.equal(gatePlaybackTime(300, 100, null), 0.2);
	assert.equal(
		gatePlaybackTime(2000 + GATE_REWARD_ENTER_MS + GATE_REWARD_HOLD_MS, 100, 2000),
		GATE_CYCLE.rewardHoldEnd,
		'extended hold matches playback',
	);
	assert.equal(
		gatePlaybackTime(100, -1, null),
		GATE_CYCLE.openStart,
		'replay waits for its authoritative reward',
	);
	for (const rewardAt of [2000, 3050]) {
		const p = actor('gate-hidden', 'gate-hidden', { cycle: gateCycleTracks('event-42') });
		p.sample('cycle', gatePlaybackTime(rewardAt, 100, rewardAt));
		assert.ok(
			p.skeleton.findSlot('reward').color.a < 1e-6,
			'float32 entrance boundary remains invisible',
		);
		assert.equal(p.skeleton.findSlot('door-left').color.a, 1);
		p.sample('cycle', gatePlaybackTime(rewardAt + GATE_REWARD_ENTER_MS, 100, rewardAt));
		assert.equal(p.skeleton.findSlot('door-left').color.a, 0);
		assert.equal(p.skeleton.findSlot('impact-flash').color.a, 0);
		assert.ok(p.skeleton.findSlot('reward').color.a > 0.99);
		p.sample('cycle', gatePlaybackTime(rewardAt + GATE_REWARD_DURATION_MS, 100, rewardAt));
		assert.equal(p.skeleton.findSlot('reward').color.a, 0);
		assert.ok(
			p.skeleton.findSlot('portal-rim').color.a < 1e-6,
			'Spine float32 end key is visually transparent',
		);
	}
});
test('live components use approved rigs; old atmosphere removed; CSS cannot double squash or override award anchor', () => {
	const source = (name) =>
		readFileSync(new URL(`../src/components/${name}.svelte`, import.meta.url), 'utf8');
	assert.match(source('Symbol'), /SYMBOL_ICONS\[name\]/);
	assert.match(readFileSync(new URL('../src/game/gpuBoard.ts', import.meta.url), 'utf8'), /actor\.sample\('remove'/);
	assert.match(source('Board'), /data-renderer=\{ready \? 'pixi-webgl'/);
	assert.doesNotMatch(source('Board'), /gate-fllanding/);
	assert.match(source('BonusScreen'), /<GpuBonusArt/);
	assert.doesNotMatch(source('BonusScreen'), /bonus-award|<CountUp|<FitNumber/);
	assert.match(source('GpuBonusArt'), /findBone\('award'\)/);
	assert.match(source('GpuBonusArt'), /award\.setFromMatrix/);
	assert.doesNotMatch(source('TempleGate'), /TempleAtmosphere|gate-doors\.png|scene-\$\{/);
	assert.doesNotMatch(source('Game'), /<GateDust/);
});
test('runtime loader separates art roots and shares native pages; seeded event rigs never reuse a prior event', async () => {
	const prior = { document: globalThis.document, Image: globalThis.Image, fetch: globalThis.fetch };
	const images = [];
	globalThis.document = { baseURI: 'http://asset.test/' };
	globalThis.Image = class {
		set src(value) {
			images.push(value);
		}
		async decode() {}
		width = 1;
		height = 1;
	};
	globalThis.fetch = async (value) => {
		const url = new URL(value, 'http://asset.test/');
		const data = readFileSync(new URL(`../static${url.pathname}`, import.meta.url), 'utf8');
		return { ok: true, status: 200, text: async () => data, json: async () => JSON.parse(data) };
	};
	try {
		const normal = await loadRig('RED_GEM', 'symbols-normal', MOTION_ROOT);
		const hidden = await loadRig('RED_GEM', 'symbols-hidden', MOTION_ROOT);
		assert.notEqual(normal, hidden);
		assert.equal(images.filter((x) => x.endsWith('/animations/symbol-body-stub.png')).length, 1);
		const legacy = await loadRig('WILD', 'symbols');
		assert.ok(legacy.findAnimation('paying'));
		const a = await loadRig('gate-normal', 'gate-normal', MOTION_ROOT, {
			cycle: gateCycleTracks('a'),
		});
		const b = await loadRig('gate-normal', 'gate-normal', MOTION_ROOT, {
			cycle: gateCycleTracks('b'),
		});
		assert.notEqual(a, b);
		const original = await loadRig('gate-normal', 'gate-normal', MOTION_ROOT);
		assert.equal(a.bones, original.bones, 'immutable setup data shared');
		assert.notEqual(
			a.findAnimation('cycle'),
			original.findAnimation('cycle'),
			'seeded animation stays actor-local',
		);
		assert.notEqual(a.findAnimation('cycle'), b.findAnimation('cycle'));

		assert.ok(images.every((x) => x.startsWith('http://asset.test/assets/')));
	} finally {
		Object.assign(globalThis, prior);
	}
});

test('developer art fixtures preserve all win thresholds, cap and summary values; production branch never uses them', async () => {
	const { previewPresentationEvents } = await import('../src/game/preview.ts');
	for (const [key, amount] of Object.entries({
		inline: 1500,
		sweet: 2000,
		wild: 5000,
		epic: 10000,
		mythic: 20000,
		legendary: 50000,
		max: 2500000,
	})) {
		const events = previewPresentationEvents(key);
		assert.equal(events.at(-1).amount, amount);
		assert.equal(
			events.some((e) => e.type === 'maxWin'),
			key === 'max',
		);
	}
	assert.equal(previewPresentationEvents('unknown'), null);
	assert.equal(previewPresentationEvents(null), null);
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	const dev = game.indexOf('if (dev && demo)');
	const fixture = game.indexOf('previewPresentationEvents', dev);
	const paid = game.indexOf("gameActor.send({ type: 'BET' })", fixture);
	assert.ok(dev >= 0 && fixture > dev && paid > fixture);
	for (const tier of ['normal', 'super', 'hidden'])
		assert.equal(previewPresentationEvents(`summary-${tier}`)[1].tier, tier);
});

test('board draws card and card-less symbol as separate 440x360 layers; both packaged for every symbol', async () => {
	const { SYMBOL_ICONS, SYMBOL_CARDS } = await import('../src/game/art.ts');
	const { runtimeAssets } = await import('../tools/package-assets.mjs');
	const { keep } = await runtimeAssets();
	for (const map of [SYMBOL_ICONS, SYMBOL_CARDS]) {
		assert.equal(Object.keys(map).length, 12);
		for (const file of Object.values(map)) {
			// WebP VP8X: alpha flag + 24-bit canvas size (minus one).
			const webp = readFileSync(new URL('../static/' + file.replace(/^\.\//, ''), import.meta.url));
			assert.equal(webp.toString('ascii', 12, 16), 'VP8X', file);
			assert.deepEqual([webp.readUIntLE(24, 3) + 1, webp.readUIntLE(27, 3) + 1], [440, 360], file);
			assert.ok(webp[20] & 0x10, `${file} has alpha`);
			assert.ok(keep.has(file.replace(/^\.\//, '')), `${file} ships`);
		}
	}
	const cluster = readFileSync(new URL('../src/game/gpuClusterSymbols.ts', import.meta.url), 'utf8');
	assert.match(cluster, /loadAssetImage\(SYMBOL_CARDS\[name\]\)/);
	assert.match(cluster, /loadAssetImage\(SYMBOL_ICONS\[name\]\)/);
	// The card lives in its own layer the board pins to the cell; only the symbol moves.
	assert.match(cluster, /cardLayer\.addChild\(glow, card\)/);
	assert.match(cluster, /art\.addChild\(symbol\)/);
	const board = readFileSync(new URL('../src/game/gpuBoard.ts', import.meta.url), 'utf8');
	assert.match(board, /tile\.cards\.addChildAt\(tile\.card, 0\)/);
	assert.match(board, /tile\.cards\.position\.set\(tile\.x \+ tile\.width \/ 2, tile\.y \+ tile\.height \/ 2\)/);
	// The paying pulse moves the symbol, never its card.
	assert.match(cluster, /symbol\.scale\.set\(unit \* g\.scaleX, unit \* g\.scaleY\)/);
	assert.doesNotMatch(cluster, /card\.scale\.set|art\.scale\.set\(pulse/);
});

test('symbol review 2026-12-07: names match the art, the Fire Orb has no blue bead, Amber is the smallest gem', async () => {
	const i18n = readFileSync(new URL('../src/i18n/index.ts', import.meta.url), 'utf8');
	assert.match(i18n, /'SYMBOL RUNE_CHALICE': 'Golden Ankh'/);
	assert.match(i18n, /'SYMBOL CRYSTAL_ORB': 'Fire Orb'/);
	const drafts = readFileSync(new URL('../src/i18n/draftCatalogs.ts', import.meta.url), 'utf8');
	assert.doesNotMatch(drafts, /Runenkelch|Kristallkugel|Orbe de cristal|Рунная чаша|符文圣杯/);
	// Pixel checks run in Python/PIL elsewhere; here pin that the edited files are WebP at 440x360.
	const { SYMBOL_ICONS } = await import('../src/game/art.ts');
	for (const name of ['CRYSTAL_ORB', 'AMBER_GEM']) {
		const webp = readFileSync(new URL('../static/' + SYMBOL_ICONS[name].slice(2), import.meta.url));
		assert.deepEqual([webp.readUIntLE(24, 3) + 1, webp.readUIntLE(27, 3) + 1], [440, 360]);
	}
});

test('win rim stays on its card (no overlap with the neighbour) and bonus intros play faster', async () => {
	const cluster = readFileSync(new URL('../src/game/gpuClusterSymbols.ts', import.meta.url), 'utf8');
	// Path inset 3, stroke 8 → at most 1 unit past the card edge.
	assert.match(cluster, /roundRect\(-W \/ 2 \+ 3, -H \/ 2 \+ 3, W - 6, H - 6, Math\.max\(2, TILE_RADIUS - 3\)\)\s*\.stroke\(\{ color, width: 8/);
	assert.doesNotMatch(cluster, /W \+ 10, H \+ 10/);
	const { mascotRate, BONUS_INTRO_RATE } = await import('../src/game/mascot.ts');
	assert.equal(mascotRate('water'), BONUS_INTRO_RATE);
	assert.equal(mascotRate('base'), 1);
	assert.ok(BONUS_INTRO_RATE > 1);
});
