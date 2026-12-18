import { MODE_OPTIONS } from '../src/game/modes.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import {
	BUY_PANEL,
	BUY_PANEL_PORTRAIT,
	BUY_FEATURE_CARD,
	BUY_BONUS_CARD,
	BUY_DEGEN_STRIP,
	BUY_MARGIN,
	BUY_CLOSE_CLEARANCE,
	BUY_MAX_SCALE,
	BUY_BONUS_COUNT,
	BUY_MIN_SCALE,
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

test('buy menu geometry is Figma 12012:6134: one panel, 2 feature cards, 4 bonus cards, DEGEN strip', () => {
	assert.deepEqual(BUY_PANEL, { width: 1128, height: 642 });
	assert.deepEqual(BUY_FEATURE_CARD, { width: 532, height: 118 });
	assert.deepEqual(BUY_BONUS_CARD, { width: 262, height: 284 });
	assert.deepEqual(BUY_DEGEN_STRIP, { width: 1080, height: 124 });
	assert.equal(BUY_BONUS_COUNT, 4);
	// Inside the 6px rim: 18px sides; two feature cards with a 16px gap span the DEGEN strip.
	assert.equal(BUY_FEATURE_CARD.width * 2 + 16, BUY_DEGEN_STRIP.width);
	assert.equal(18 * 2 + BUY_DEGEN_STRIP.width + 12, BUY_PANEL.width);
	const fit = fitBuyMenu(1200, 670);
	assert.equal(fit.layout, 'landscape');
	assert.equal(fit.width, BUY_PANEL.width);
	assert.equal(fit.height, BUY_PANEL.height);
	assert.equal(fitBuyMenu(768, 1024).width, BUY_PANEL_PORTRAIT.width);
	const menu = read('components/BuyMenu.svelte');
	for (const size of [BUY_FEATURE_CARD, BUY_BONUS_CARD])
		assert.match(menu, new RegExp(`width: ${size.width}px;\\s*height: ${size.height}px`));
	assert.match(menu, /border: 6px solid #fff1b0/);
	assert.equal(fitBuyMenu(2560, 1440).scale, BUY_MAX_SCALE);
});

test('whole menu fits every breakpoint, clears the close button, and picks the larger layout', () => {
	for (const [w, h] of sizes) {
		const fit = fitBuyMenu(w, h);
		assert.ok(fit.scale > 0 && fit.scale <= BUY_MAX_SCALE, `${w}x${h} scale`);
		const width = fit.width * fit.scale,
			height = fit.height * fit.scale;
		// The panel carries its own close button; only the list layout uses the screen-corner one.
		if (fit.layout !== 'list') {
			assert.ok(width <= w - BUY_MARGIN * 2 + 1e-6 && height <= h - BUY_MARGIN * 2 + 1e-6, `${w}x${h} panel fits`);
			continue;
		}
		const clearsX = width <= w - BUY_CLOSE_CLEARANCE * 2 + 1e-6 && height <= h - BUY_MARGIN * 2 + 1e-6;
		const clearsY = width <= w - BUY_MARGIN * 2 + 1e-6 && height <= h - BUY_CLOSE_CLEARANCE * 2 + 1e-6;
		assert.ok(clearsX || clearsY, `${w}x${h} keeps one axis clear of the close button`);
	}
	for (const [w, h] of [
		[1920, 1080],
		[1200, 670],
		[1024, 768],
	])
		assert.equal(fitBuyMenu(w, h).layout, 'landscape', `${w}x${h}`);
	assert.equal(fitBuyMenu(768, 1024).layout, 'portrait');
	// Phones and Stake's popouts: the zoomed sheet would be unreadable, so unscaled scrolling rows.
	for (const [w, h] of [
		[844, 390],
		[667, 375],
		[760, 520],
		[400, 225],
		[390, 844],
		[320, 568],
		[440, 956],
	]) {
		const fit = fitBuyMenu(w, h);
		assert.equal(fit.layout, 'list', `${w}x${h}`);
		assert.equal(fit.scale, 1);
	}
	for (const [w, h] of sizes) {
		const fit = fitBuyMenu(w, h);
		assert.ok(fit.layout === 'list' || fit.scale >= BUY_MIN_SCALE, `${w}x${h} never zooms below the minimum`);
	}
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
	assert.equal(new Set(refs).size, 11); // 6 card symbols, halo, 2 DEGEN glows, medallion, chevron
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
