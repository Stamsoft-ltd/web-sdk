// Designer feedback pass, 2026-11-26 (problems.pdf): panel spacing, bet +/−, the bonus plaque,
// the options popover and the UI guide.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULE_CONTROLS } from '../src/game/rulesPages.ts';
const src = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
const asset = (p) => readFileSync(new URL('../static/assets/the-gates/' + p, import.meta.url), 'utf8');

test('stat cards stack title and value as one block centred in the frame well', () => {
	const panels = src('game/gpuPanels.ts');
	assert.match(panels, /y = \(top \+ bottom\) \/ 2 - \(titleH \+ gap \+ valueH\) \/ 2/);
	// Desktop well = the frame_1 blue fill, a quarter rim in from the edge (Figma 11869:52733).
	assert.match(panels, /const inset = PANEL_RIM \* Math.min\(1, height \/ 120\) \* 0.25;/);
	for (const card of ['multiLabel', 'fsLabel', 'bonusTotalLabel']) assert.match(panels, new RegExp(`placeCard\\(\\s*${card},`));
	assert.match(panels, /const tumbleStack = stack\(tb.height, tumbleLabel.height, orbRadius \* 2 \+ 2\)/);
});

test('bonus plaque centres the amount and its caption in the navy well', () => {
	const art = src('components/GpuBonusArt.svelte');
	assert.match(art, /WELL_TOP = -42,\s*WELL_BOTTOM = 46/);
	assert.match(art, /trim: true/);
	assert.equal((art.match(/stackAward\(\);/g) ?? []).length, 2); // initial + every count-up tick
});

test('steppers use the design\'s chevron pair (one vector, the down one rotated)', () => {
	// Buy menu, and since dialog contents v2 (Figma 11891:55698, 2026-12-08) the autoplay count;
	// the old round bet +/− discs (controls/bet-*.svg) retired with it.
	// Autoplay source: the count stepper's pair + one pair inside the stop-limit {#each} (2026-12-17).
	for (const [file, pairs] of [['components/BuyMenu.svelte', 1], ['components/AutoplayControls.svelte', 2]])
		assert.equal((src(file).match(/buy\/bet-chevron\.svg/g) ?? []).length, pairs * 2, file);
	assert.match(src('components/AutoplayControls.svelte'), /class="chevron-down"/);
	assert.match(src('figma.css'), /\.autoplay-count-button img\.chevron-down \{\s*rotate: 180deg;/);
	for (const file of ['components/Game.svelte', 'components/AutoplayControls.svelte', 'components/BuyMenu.svelte'])
		assert.doesNotMatch(src(file), /bet-decrease\.png|controls\/bet-(plus|minus)\.svg/);
});

test('portrait popover is attached to the bar plate from its left edge', () => {
	const bar = src('pressPlayBar.css');
	assert.match(
		bar,
		/\.pp-p-menu \.pp-menu-popup \{\s*left: -11px;\s*bottom: calc\(100% \+ 11\.5px\);\s*padding-left: 11px;/,
	);
});

test('UI guide draws the Press Play bar controls and never clips', () => {
	const rules = src('components/Rules.svelte');
	assert.doesNotMatch(rules, /ART_ROOT|hud\/|speed-fast|autoplay-en/);
	for (const glyph of ['spin', 'auto', 'turbo', 'plus', 'minus', 'menu', 'bonusMark'])
		assert.match(rules, new RegExp(`src=\\{BAR\\.${glyph}\\}`));
	assert.match(rules, /class="rules-controls" use:fitGuide/);
	assert.match(rules, /zoom = Math.max\(0\.8,/);
	assert.match(rules, /\.rules-page\[data-rules-page='7'\] \{\s*overflow-y: auto;/);
	// Every control has its own art: no generic fallback for STOP / SPACE / REPLAY / FULLSCREEN.
	assert.match(rules, /item.art === 'stop'/);
	assert.match(rules, /item.art === 'space'/);
	assert.match(rules, /item.art === 'replay'\s*\? 'auto'/);
	// One SPIN entry; the keyboard entry is titled SPACE.
	assert.equal(RULE_CONTROLS.filter((c) => c.title === 'SPIN').length, 1);
	assert.ok(RULE_CONTROLS.some((c) => c.title === 'SPACE KEY' && c.art === 'space'));
	assert.match(src('i18n/index.ts'), /'SPACE KEY': 'Space'/);
});

test('dialog contents v2 (Figma 11891:55698): design-sized autoplay sheet, pill toggles, design Button (gold confirm, blue cancel)', () => {
	const css = src('figma.css'),
		v2 = css.slice(css.indexOf('/* ===== Dialog contents v2'));
	assert.ok(v2.length > 100, 'v2 block present');
	assert.match(v2, /aspect-ratio: 556 \/ 497;/);
	assert.match(v2, /--u: calc\(100cqw \/ 556\);/);
	// Toggle: brown off, gold radial on, knob slides 2.43 -> 31.22 units.
	assert.match(v2, /background: #583a00;/);
	assert.match(v2, /input:checked \{\s*background: radial-gradient\([^)]*#ebbc54 34%, #b98227\);/);
	assert.match(v2, /input:checked::before \{\s*left: calc\(var\(--t\) \* 31\.22\);/);
	// Every dialog button: blue fill inset 5 + the small gold frame_1 rim.
	assert.match(v2, /background: linear-gradient\(#2f6bd8, #0b2461\);/);
	// Button component (Figma 11932:162255): gold rim, Gold = confirm, Blue = cancel on the left.
	assert.match(v2, /background: linear-gradient\(#fff1b0, #ebbc54 50%, #b9741a\);/);
	assert.match(v2, /background: linear-gradient\(#ffe27a, #f2a21c 60%, #c96a0a\);/);
	assert.match(v2, /\.modal-overlay \.quiet-button::before,[^{]*\{\s*background: linear-gradient\(#2f6bd8, #0b2461\);/);
	assert.match(v2, /\.confirmation-actions \.quiet-button \{\s*order: -1;/);
	// The confirmation-actions selector outranks the older 3-class quiet-button rule (BACK).
	assert.match(
		v2,
		/\.modal-overlay :is\(\.gold-button, \.quiet-button\),\s*\.modal-overlay \.confirmation-actions :is\(\.gold-button, \.quiet-button\),\s*\.replay-summary \.gold-button \{/,
	);
	assert.doesNotMatch(v2, /\.quiet-button::before \{\s*background: linear-gradient\(#22345f/);
});
