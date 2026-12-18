import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
// The options popover belongs to the Press Play bar since 2026-11-26 (src/pressPlayBar.css).
const bar = () => src('pressPlayBar.css');
test('options use independent persisted sound/music toggles with crossed icons and Info', () => {
	const game = src('components/Game.svelte'),
		css = bar();
	assert.match(game, /aria-pressed=\{stateSound.volumeValueSoundEffect > 0\}/);
	assert.match(game, /aria-pressed=\{stateSound.volumeValueMusic > 0\}/);
	assert.match(game, /onclick=\{\(\) => toggleAudio\('sound'\)\}/);
	assert.match(game, /onclick=\{\(\) => toggleAudio\('music'\)\}/);
	assert.match(game, /class:is-off=\{stateSound.volumeValueSoundEffect === 0\}/);
	assert.match(game, /class:is-off=\{stateSound.volumeValueMusic === 0\}/);
	assert.match(css, /\.pp-menu-icon\.is-off::after/);
	assert.match(game, /aria-label=\{t\('INFO'\)\}[\s\S]*?modal = 'rules'/);
	assert.match(
		game,
		// SOUND off silences music too; MUSIC only matters while SOUND is on.
		/installGameAudio\(\s*\(\) => stateSound.volumeValueSoundEffect,\s*\(\) => \(stateSound.volumeValueSoundEffect > 0 \? stateSound.volumeValueMusic : 0\)/,
	);
	assert.match(game, /destroyAudio\(\)/);
});

test('options icons sit black on the bar\'s white discs and Info has no inner ring', () => {
	const css = bar(),
		icon = src('components/OptionsIcon.svelte');
	assert.match(css, /\.pp-menu-icon :is\(svg\) \{[^}]*fill: #000;[^}]*stroke: none;/);
	assert.match(css, /\.pp-menu-icon \{[^}]*border-radius: 50%;[^}]*background: #fff;/);
	assert.doesNotMatch(icon, /r="(?:10|12|14)"/);
	assert.match(icon, /rect x="12" y="14"/);
});

test('popover is laid out in stage px (it scales with the game); rules close sits inside the sheet', () => {
	const css = src('figma.css'),
		game = src('components/Game.svelte');
	// Inside the zoomed .figma-layout, so no separate small-screen scale is needed.
	assert.ok(game.indexOf('class="pp-menu-popup"') > game.indexOf('class="figma-layout"'));
	assert.match(bar(), /\.figma-layout \.pp-menu-popup \{\s*position: absolute;/);
	// Phone landscape: it opens left of the bet column, never over it.
	assert.match(bar(), /\.pp-l-menu \.pp-menu-popup \{\s*top: 0;\s*right: calc\(100% \+ 82px\);/);
	// Rules v3: the close is inside the sheet (Modal.svelte .rules-close), so no lane above it.
	assert.doesNotMatch(css, /\.figma-temple.mobile-scene ~ \.modal-overlay:has\(> \.cartoon-modal.rules\)/);
	assert.match(css, /\.modal-overlay \.cartoon-modal.rules \.rules-close \{[^}]*position: absolute;/);
});

test('desktop popover clears the bar and mute slashes keep an explicit outline', () => {
	const css = bar();
	// Attached to the plate: menu at (146, 42) in the bar group, plate at (124, 20). The popover
	// sits on the plate's top edge from its left edge, icons centred over the menu button.
	assert.match(
		css,
		/\.pp-d-menu \.pp-menu-popup \{\s*left: -22px;\s*bottom: calc\(100% \+ 22px\);\s*padding-left: 24px;/,
	);
	assert.equal(146 - 22, 124);
	assert.equal(42 - 22, 20);
	assert.equal(-22 + 24 + 40 / 2, 44 / 2); // icon centre = menu centre
	// The option discs match the open menu disc (40px).
	assert.match(css, /\.pp-menu-icon \{[^}]*width: 40px;[^}]*height: 40px;/);
	assert.match(
		css,
		/\.pp-menu-icon\.is-off::after \{[^}]*height: 5px;[^}]*border: 1\.5px solid #fff;[^}]*background: #000;/,
	);
});
