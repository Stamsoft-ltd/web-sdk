import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

globalThis.document ??= { baseURI: 'http://localhost/' };
const { warmupPlan, atlasPages, leanConnection } = await import('../src/game/assetWarmup.ts');
const statics = new URL('../static/', import.meta.url);
const exists = (src) => existsSync(new URL(src.replace(/^\.\//, ''), statics));

test('warm-up decodes what a first base spin can hit and only downloads bonus/rare art', () => {
	for (const portrait of [false, true]) {
		const plan = warmupPlan(portrait);
		const names = plan.decode.map((s) => s.name ?? s.src);
		assert.deepEqual(names.slice(0, 2), ['gate-base', 'WILD']);
		for (const layer of ['disc', 'ring', 'gems', 'sparkles', 'plaque'])
			assert.ok(names.includes(`./assets/the-gates/multiplier-v6/${layer}.webp`), layer);
		// The two most common win tiers decode up front; rarer tiers only download.
		for (const art of ['sweet', 'epic'])
			assert.ok(names.includes(`./assets/the-gates/wins-v7/${art}/text-tier.webp`), art);
		for (const art of ['wild', 'mythic', 'legendary', 'max'])
			assert.ok(plan.fetch.some((s) => s.src === `./assets/the-gates/wins-v7/${art}/text-tier.webp`), art);
		assert.ok(plan.fetch.every((s) => s.kind === 'file' || s.kind === 'rigFiles'));
		for (const tier of ['normal', 'super', 'hidden'])
			assert.ok(plan.fetch.some((s) => s.name === `gate-${tier}`), tier);
		assert.equal(plan.fetch.some((s) => s.root?.includes('portrait/')), portrait);
		for (const tier of ['normal', 'super', 'hidden'])
			assert.ok(plan.fetch.some((s) => s.src === `./assets/the-gates/scenes/${tier}${portrait ? '-portrait' : ''}.webp`), tier);
		// Every file the plan names is real.
		for (const step of plan.fetch)
			if (step.kind === 'file') assert.ok(exists(step.src), step.src);
			else {
				assert.ok(exists(`${step.root}${step.atlas}.atlas`), step.atlas);
				assert.ok(exists(`${step.root}${step.name}.json`), step.name);
			}
	}
});

test('atlas page parsing finds every image page', () => {
	const atlas = readFileSync(new URL('assets/the-gates/art/animations/gate-super.atlas', statics), 'utf8');
	const pages = atlasPages(atlas);
	assert.ok(pages.length >= 3);
	assert.ok(pages.every((p) => /\.(png|webp)$/.test(p)));
});

test('the game starts the warm-up after the splash, once, and stops it on unmount', () => {
	const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	assert.match(game, /if \(warmup \|\| !\(landingReady \|\| \(replay && ready\)\)\) return;/);
	assert.match(game, /onDestroy\(\(\) => warmup\?\.stop\(\)\)/);
});

test('data saver and slow links only warm what the first spin needs', () => {
	assert.equal(leanConnection(undefined), false);
	assert.equal(leanConnection({ effectiveType: '4g' }), false);
	for (const effectiveType of ['slow-2g', '2g', '3g']) assert.equal(leanConnection({ effectiveType }), true);
	assert.equal(leanConnection({ saveData: true, effectiveType: '4g' }), true);
});
