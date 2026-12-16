import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/figma.css', import.meta.url), 'utf8');
const game = readFileSync(new URL('../src/components/Game.svelte', import.meta.url), 'utf8');
const style = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const bar = readFileSync(new URL('../src/pressPlayBar.css', import.meta.url), 'utf8');
const ruleIn = (sheet, selector) => {
	const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
	return [...sheet.matchAll(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`, 'g'))].at(-1)?.[1] ?? '';
};
const rule = (selector) => ruleIn(css, selector);
const barRule = (selector) => ruleIn(bar, selector);

test('HTML HUD and status remain above the viewport Pixi scene without opaque host fills', () => {
	const ancestor = rule('.temple.figma-temple');
	assert.match(ancestor, /z-index: 5/);
	assert.match(ancestor, /background: transparent/);
	const layout = [...css.matchAll(/\.figma-layout\s*\{([^}]+)\}/g)]
		.map((match) => match[1])
		.join('\n');
	assert.match(layout, /position: relative/);
	assert.match(layout, /z-index: 5/);
	assert.doesNotMatch(layout, /background:/);
	const status = rule('.figma-temple > .status-line');
	assert.match(status, /position: relative/);
	assert.match(status, /z-index: 5/);
	assert.doesNotMatch(status, /background:/);
});

test('disabled controls retain opaque artwork while native disabled state blocks input', () => {
	const disabled = /button:disabled\s*\{([^}]+)\}/.exec(style)?.[1] ?? '';
	assert.match(disabled, /opacity: 1/);
	assert.match(disabled, /filter: brightness\(0\.8\)/);
	assert.doesNotMatch(style, /(?:button|\.spin-button):disabled\s*\{[^}]*opacity:\s*0\./);
	assert.match(rule('.figma-layout button:disabled'), /filter: brightness\(0\.8\)/);
	assert.match(rule('.figma-layout.entry-leaving button:disabled'), /filter: none/);
	assert.match(game, /class:entry-leaving=\{!!entryLeavingAt\}/);
	assert.match(game, /disabled=\{!canPlay/);
});

// The Press Play bar (2026-11-26, Figma THE-GATES 11591:94731): src/pressPlayBar.css + the
// <footer class="pp-deck"> in Game.svelte. Geometry is in stage px.
test('desktop Press Play bar matches the design 1:1 in the 1200-wide stage', () => {
	const group = barRule('.figma-layout .pp-bar');
	assert.match(group, /left: 122px;[^}]*top: 560px;[^}]*width: 951px;/);
	assert.match(barRule('.figma-layout .pp-d-bonus'), /left: 0;[^}]*top: 8px;[^}]*width: 113px;/);
	assert.match(
		barRule('.figma-layout .pp-plate'),
		/left: 124px;[^}]*top: 20px;[^}]*width: 827px;[^}]*height: 81px;/,
	);
	assert.match(barRule('.figma-layout .pp-d-spin'), /left: 760px;[^}]*width: 113px;[^}]*height: 113px;/);
	// The disc's foot stays inside the 680 stage.
	assert.ok(560 + 113 <= 680);
	assert.match(game, /hudLayout === 'desktop'/);
});

test('bar colours: restyle skin (Figma 11696:20344): rose square, navy plate, sand labels', () => {
	const deck = barRule('.figma-layout .pp-deck');
	assert.match(deck, /--pp-accent: #c58f8c;/);
	assert.match(deck, /--pp-fill: linear-gradient\(180deg, rgb\(18 24 47 \/ 0\.86\), rgb\(8 13 28 \/ 0\.86\)\);/);
	assert.match(deck, /--pp-label: #aaa08c;/);
	// Board v2 (Figma 11869:52726): the Press Play square is gold, the rest keeps the rose accent.
	assert.match(deck, /--pp-bonus-fill: #f8c243;/);
	assert.match(barRule('.figma-layout .pp-bonus'), /background: var\(--pp-bonus-fill, var\(--pp-accent\)\);/);
});

test('phone landscape takes Blob Split\'s rail; its foot clears the bonus stat cards', async () => {
	assert.match(
		barRule('.figma-layout .pp-l-rail'),
		/right: 13\.5px;[^}]*bottom: 8px;[^}]*width: 65px;[^}]*height: 285px;/,
	);
	assert.match(barRule('.figma-layout .pp-l-side'), /right: 92\.5px;[^}]*bottom: 8px;[^}]*width: 46px;/);
	const stats = barRule('.figma-layout .pp-l-stats');
	assert.match(stats, /left: 14px;[^}]*bottom: 8px;/);
	assert.match(barRule('.figma-layout .pp-l-box'), /width: 120px;[^}]*height: 41px;/);
	const { statPanelLayout } = await import('../src/game/panelLayout.ts');
	const cards = statPanelLayout(800, 0, true);
	const lowestCard = Math.max(
		...Object.values(cards)
			.filter((b) => typeof b === 'object')
			.map((b) => b.y + b.height),
	);
	// BALANCE over WIN: two 41 boxes, 6 apart, on the 8 foot line.
	assert.ok(lowestCard <= 360 - 8 - (41 * 2 + 6), `cards end at ${lowestCard}`);
});

test('portrait rows keep the shared stage geometry; the spin disc cannot grow its row', () => {
	const row = barRule('.figma-layout .pp-p-row');
	assert.match(row, /top: var\(--portrait-hud-top\)/);
	assert.match(row, /grid-template-rows: minmax\(0, 1fr\)/);
	assert.match(barRule('.figma-layout .pp-p-stats'), /top: var\(--portrait-metrics-top\)/);
	assert.match(game, /--portrait-hud-top:\$\{PORTRAIT_LAYOUT.hudTop\}px/);
	assert.match(game, /--portrait-metrics-top:\$\{PORTRAIT_LAYOUT.metricsTop\}px/);
});

test('phone controls keep a 44px hit area at any stage zoom', () => {
	const hit = barRule(
		'.figma-layout:is(.portrait, .compact) .pp-deck :is(.pp-btn, .pp-bonus, .pp-spin)::after',
	);
	assert.match(hit, /width: max\(100%, calc\(44px \/ var\(--stage-scale, 1\)\)\)/);
	assert.match(hit, /height: max\(100%, calc\(44px \/ var\(--stage-scale, 1\)\)\)/);
	assert.match(game, /--stage-scale:\$\{stageScale\}/);
});

test('the deck still drops in with the board on entry, and fades under reduced motion', () => {
	assert.match(bar, /\n\.figma-layout\.entry-leaving \.pp-deck \{\s*animation: gates-hud-arrive /);
	assert.match(
		barRule('.figma-temple.reduced .figma-layout.entry-leaving .pp-deck'),
		/animation: gates-hud-fade/,
	);
	assert.match(css, /@keyframes gates-hud-arrive/);
	assert.match(css, /@keyframes gates-hud-fade/);
});

test('bar glyphs are literal paths, so the packager keeps them', async () => {
	const { runtimeAssets } = await import('../tools/package-assets.mjs');
	const { keep } = await runtimeAssets();
	for (const name of [
		'menu',
		'spin',
		'auto',
		'arrow',
		'bonus-mark',
		'turbo-off',
		'turbo',
		'turbo-super',
		'minus',
		'plus',
	])
		assert.ok(keep.has(`assets/the-gates/bar/${name}.svg`), name);
	assert.doesNotMatch(game, /BAR_ROOT|\$\{BAR/);
});

test('autoplay stop: a black square over faded arrows; autoplay locks bet and autoplay controls', () => {
	assert.match(game, /class:pp-spin--stop=\{spinStopMode\}/);
	assert.match(game, /const spinStopMode = \$derived\(stateBet.autoSpinsCounter > 0 \|\| busy\)/);
	assert.match(game, /\{:else if spinStopMode\}<span class="pp-spin-stop"/);
	assert.match(barRule('.figma-layout .pp-spin-stop'), /background: #000;/);
	assert.match(barRule('.figma-layout .pp-spin--stop .pp-spin-icon'), /opacity: 0\.25;/);
	// Autoplay and both bet directions lock while autoplay runs.
	assert.match(game, /disabled=\{!canPlay \|\|\s*stateBet.autoSpinsCounter > 0 \|\|\s*demo/);
	for (const name of ['betDownDisabled', 'betUpDisabled'])
		assert.match(
			game,
			new RegExp(`const ${name} = \\$derived\\(\\s*!canPlay \\|\\|\\s*stateBet.autoSpinsCounter > 0`),
		);
});

test('autoplay counter replaces the stop square in the disc; disabled cursor is explicit', () => {
	assert.match(game, /\{#if stateBet.autoSpinsCounter > 0\}<span\s+class="pp-spin-count"/);
	const counter = barRule('.figma-layout .pp-spin-count');
	assert.match(counter, /background: #fff;/);
	assert.match(counter, /color: #000;/);
	assert.match(style, /button:disabled \{\s*cursor: not-allowed/);
	// The bar never overrides that cursor.
	assert.doesNotMatch(bar, /:disabled[^{]*\{[^}]*cursor:/);
});

test('speed button shows outline, one and two bolts for normal, fast and turbo', () => {
	assert.match(
		game,
		/speed === 'turbo' \? BAR.turboSuper : speed === 'fast' \? BAR.turbo : BAR.turboOff/,
	);
	const art = (name) =>
		readFileSync(new URL(`../static/assets/the-gates/bar/${name}.svg`, import.meta.url), 'utf8');
	assert.match(art('turbo-off'), /stroke="black"/);
	assert.equal((art('turbo').match(/<path/g) ?? []).length, 1);
	assert.equal((art('turbo-super').match(/<path/g) ?? []).length, 2);
});
