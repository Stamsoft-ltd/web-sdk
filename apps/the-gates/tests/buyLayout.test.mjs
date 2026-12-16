import { MODE_OPTIONS } from '../src/game/modes.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import {
	BUY_GAP,
	BUY_WIDE_CARD,
	BUY_TALL_CARD,
	BUY_STEPPER,
	BUY_MARGIN,
	BUY_CLOSE_CLEARANCE,
	BUY_MAX_SCALE,
	BUY_BONUS_COUNT,
	BUY_FEATURE_WIDTH,
	BUY_RIM,
	fitBuyMenu,
} from '../src/game/buyLayout.ts';

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const sizes = [
	[1920, 1080],
	[1200, 670],
	[1200, 800],
	[1024, 768],
	[844, 390],
	[667, 375],
	[390, 844],
	[390, 650],
	[320, 568],
	[440, 956],
];

test('buy menu geometry is Figma 11593:106252 plus Extreme: 2 feature cards over 4 bonus cards, stepper below', () => {
	assert.deepEqual(BUY_WIDE_CARD, { width: 525, height: 166 });
	assert.deepEqual(BUY_TALL_CARD, { width: 346, height: 326 });
	assert.deepEqual(BUY_STEPPER, { width: 228, height: 64 });
	assert.equal(BUY_GAP, 12);
	assert.equal(BUY_BONUS_COUNT, 4);
	// Buy menu v2 (Figma 11869:54573): a 10-unit gold rim outside every card face. Both feature
	// cards together (rims included) are exactly as wide as the bonus row.
	assert.equal(BUY_RIM, 10);
	assert.equal((BUY_FEATURE_WIDTH + BUY_RIM * 2) * 2 + BUY_GAP, (BUY_TALL_CARD.width + BUY_RIM * 2) * 4 + BUY_GAP * 3);
	const fit = fitBuyMenu(1200, 670);
	assert.equal(fit.layout, 'landscape');
	assert.equal(fit.width, 1500);
	assert.equal(fit.height, 680);
	assert.equal(fitBuyMenu(390, 844).width, BUY_FEATURE_WIDTH + BUY_RIM * 2);
	assert.match(read('components/BuyMenu.svelte'), /border-image: var\(--dialog-frame-gold\)/);
	assert.match(read('components/BuyMenu.svelte'), new RegExp(`width: ${BUY_FEATURE_WIDTH}px`));
	assert.equal(fitBuyMenu(2560, 1440).scale, BUY_MAX_SCALE);
});

test('whole menu fits every breakpoint, clears the close button, and picks the larger layout', () => {
	for (const [w, h] of sizes) {
		const fit = fitBuyMenu(w, h);
		assert.ok(fit.scale > 0 && fit.scale <= BUY_MAX_SCALE, `${w}x${h} scale`);
		const width = fit.width * fit.scale,
			height = fit.height * fit.scale;
		const clearsX = width <= w - BUY_CLOSE_CLEARANCE * 2 + 1e-6 && height <= h - BUY_MARGIN * 2 + 1e-6;
		const clearsY = width <= w - BUY_MARGIN * 2 + 1e-6 && height <= h - BUY_CLOSE_CLEARANCE * 2 + 1e-6;
		assert.ok(clearsX || clearsY, `${w}x${h} keeps one axis clear of the close button`);
	}
	for (const [w, h] of [
		[1920, 1080],
		[1200, 670],
		[1024, 768],
		[844, 390],
		[667, 375],
	])
		assert.equal(fitBuyMenu(w, h).layout, 'landscape', `${w}x${h}`);
	for (const [w, h] of [
		[390, 844],
		[320, 568],
		[440, 956],
	])
		assert.equal(fitBuyMenu(w, h).layout, 'portrait', `${w}x${h}`);
});

test('Game renders the BuyMenu with all six modes; cards use packaged design art', () => {
	const game = read('components/Game.svelte');
	const menu = game.slice(
		game.indexOf("{:else if modal === 'features'}"),
		game.indexOf("{:else if modal === 'rules'}"),
	);
	assert.match(menu, /<BuyMenu/);
	assert.match(menu, /fit=\{buyFit\}/);
	assert.match(menu, /available=\{availableMode\}/);
	assert.match(menu, /\{choose\}/);
	const buy = read('components/BuyMenu.svelte');
	assert.deepEqual(MODE_OPTIONS, ['CHANCE', 'FEATURE', 'BONUS', 'SUPER', 'MYSTERY', 'MYSTERY_EXTREME', 'DEGEN']);
	assert.deepEqual([...buy.matchAll(/key: '([A-Z_]+)'/g)].map((m) => m[1]), MODE_OPTIONS);
	const refs = [...buy.matchAll(/["'](\.\/assets\/the-gates\/buy\/[^"']+)["']/g)].map((m) => m[1]);
	assert.equal(new Set(refs).size, 7);
	for (const ref of refs)
		assert.ok(statSync(new URL(`../static/${ref.slice(2)}`, import.meta.url)).size > 0, ref);
	// Activate/Disable for the per-spin features, Buy for the one-shot bonuses, Low balance when unaffordable.
	assert.match(buy, /t\(mode === key \? 'DEACTIVATE' : 'ACTIVATE'\)/);
	assert.match(buy, /t\('BUY'\)/);
	assert.match(buy, /t\('LOW BALANCE'\)/);
});
test('HUD bonus square names itself; its DEACTIVATE tag is plain text, not a fitted child', () => {
	const source = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
	const button = source.slice(
		source.indexOf('{#snippet ppBonus('),
		source.indexOf('{#snippet ppSpin('),
	);
	assert.match(button, /aria-label=\{featureActive \? t\('DEACTIVATE'\) : t\('BONUS BUTTON'\)\}/);
	assert.match(button, /<span class="pp-bonus-tag">\{t\('DEACTIVATE'\)\}<\/span>/);
	assert.doesNotMatch(button, /ButtonLabel/);
});
