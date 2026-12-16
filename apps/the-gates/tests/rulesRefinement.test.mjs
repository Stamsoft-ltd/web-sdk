import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = (file) => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
test('rules navigation uses sharp vector arrows, reverses next, keeps keyboard paging', () => {
	const ui = src('components/Rules.svelte');
	assert.match(ui, /<RulesArrow/);
	assert.doesNotMatch(ui, /rules-arrow.png/);
	assert.match(src('components/RulesArrow.svelte'), /transform: rotate\(180deg\)/);
	assert.match(ui, /event.key === 'ArrowRight'/);
	assert.match(ui, /content.scrollTop = 0/);
});
test('rules v3 cards: frame_1 rim on navy, design grids, copy grows and the sheet scrolls', () => {
	const ui = src('components/Rules.svelte');
	assert.match(ui, /\.rules-card \{[^}]*--dialog-fill: linear-gradient\(#132e74, #0a1a47\)/);
	assert.match(ui, /\.pay-grid \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
	assert.match(ui, /\.rules-cards \{\s*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
	assert.match(ui, /\.rules-controls \{[^}]*grid-template-columns: repeat\(6, minmax\(0, 1fr\)\)/);
	// Long copy never clips: cards grow, an overflowing sheet scrolls with a fade.
	assert.match(ui, /\.rules-page\.overflowing \{[^}]*overflow-y: auto;/);
	assert.match(ui, /use:watchOverflow/);
	// The page title must out-rank figma.css's `.cartoon-modal.wide h2 { display: none }`.
	assert.match(ui, /:global\(\.modal-overlay \.cartoon-modal\.rules\) \.rules-heading h2 \{\s*display: block;/);
	assert.match(ui, /aria-label=\{t\('LEGAL NOTICE'\)\}/);
	assert.match(ui, /t\('GENERAL DISCLAIMER'\)/);
	// Every mode is listed with its contract cost, Mystery Extreme included.
	assert.match(ui, /each RULE_BUYS\.slice\(start, start \+ capacity\) as mode/);
	assert.match(ui, /\{COSTS\[mode\]\}× \{t\('BET'\)\}/);
});
test('every dialog wears the Figma 11865:23631 frame: one nine-slice rim over the blue fill', () => {
	const frame = src('components/RulesFrame.svelte');
	assert.match(frame, /class="rules-native-frame dialog-frame"/);
	const css = src('figma.css');
	assert.match(css, /--dialog-frame: url\('\.\/assets\/the-gates\/dialog\/frame-1\.webp'\) 80 \/ var\(--dialog-rim\)/);
	assert.match(css, /--dialog-fill: linear-gradient\(#215cc7, #0a246b\)/);
	assert.match(css, /\.modal-overlay \.cartoon-modal:not\(\.wide\) \.modal-frame::after,/);
	assert.match(css, /border-image: none;/);
	assert.match(css, /inset: calc\(var\(--dialog-rim\) \* 0\.25\)/);
	assert.match(src('components/Rules.svelte'), /border-image: var\(--dialog-frame\)/);
	assert.match(src('components/ReplaySummary.svelte'), /<div class="dialog-frame" aria-hidden="true"><\/div>/);
	const webp = readFileSync(new URL('../static/assets/the-gates/dialog/frame-1.webp', import.meta.url));
	assert.equal(webp.toString('ascii', 12, 16), 'VP8X');
	assert.deepEqual([webp.readUIntLE(24, 3) + 1, webp.readUIntLE(27, 3) + 1], [966, 322]);
});

test('updated info copy is separate from modal copy and matches v7.1 Key accounting', async () => {
	const { rulesCopy } = await import('../src/i18n/rulesCopy.ts');
	const { RULE_OVERVIEW, RULE_FEATURES, RULE_WIN_METHODS, RULE_BUYS, RULE_BUY_INFO } = await import(
		'../src/game/rulesPages.ts'
	);
	for (const item of [
		...RULE_OVERVIEW,
		...RULE_FEATURES,
		...RULE_WIN_METHODS,
		...RULE_BUYS.map((mode) => RULE_BUY_INFO[mode]),
	]) {
		assert.ok(rulesCopy[item.title]);
		assert.ok(rulesCopy[item.copy]);
	}
	assert.match(
		rulesCopy['INFO BONUS TRIGGERS COPY'],
		/3 Keys award 2×.*4 Keys award 10×.*5 or more Keys award 50×/,
	);
	assert.match(rulesCopy['INFO BONUS TRIGGERS COPY'], /not multiplied by Gates/);
	assert.match(rulesCopy['INFO MYSTERY BONUS BUY COPY'], /65%.*30%.*5%/);
	assert.match(rulesCopy['INFO MAX WIN COPY'], /selected base bet/);
	const ui = src('components/Rules.svelte');
	assert.match(ui, /overview.slice\(start, start \+ capacity\) as item/);
	assert.match(ui, /t\(RULE_BUY_INFO\[mode\].copy\)/);
});

test('rules scroll small viewports without subpages and contain no development claims', () => {
	const ui = src('components/Rules.svelte');
	assert.doesNotMatch(ui, /t\('(?:TARGET RTP|UNVALIDATED)'\)/);
	assert.match(ui, /use:measure/);
	assert.doesNotMatch(ui, /activeSheet|let sheet/);
	assert.match(ui, /class:scrollable/);
	assert.match(ui, /overflow-y: auto/);
	assert.match(ui, /const capacity = \$derived\(itemCount\)/);
	assert.match(ui, /observer.disconnect\(\)/);
	assert.match(ui, /node.scrollHeight > node.clientHeight/);
});
