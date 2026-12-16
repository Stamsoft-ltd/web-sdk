import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

// Checked as text: importing the module pulls Pixi into node.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const badge = read('src/game/gpuRewardBadge.ts');

test('gate multiplier values use Lilita One, the face Figma\'s live "+5×" text uses (user 2026-12-16)', () => {
	assert.match(badge, /REWARD_FONT = 'GatesMultiplier'/);
	assert.match(read('src/app.html'), /font-family: GatesMultiplier;\s*src: url\('%sveltekit\.assets%\/fonts\/multiplier\/LilitaOne-Regular\.ttf'\)/);
	assert.ok(existsSync(new URL('../static/fonts/multiplier/LilitaOne-Regular.ttf', import.meta.url)));
	assert.match(read('static/fonts/multiplier/OFL.txt'), /Lilita One[\s\S]*SIL Open Font License, Version 1\.1/);
	// Canvas text keeps the face that is ready when first drawn: preloaded with the splash.
	assert.match(read('src/game/gpuScene.ts'), /document\.fonts\.load\('64px GatesMultiplier'\)/);
});

test('v6 lettering: outline under gold rim under cream face, all padding 0, one centring lift', () => {
	const order = ['back', 'rim', 'face'].map((l) => badge.indexOf(`this.${l} = this.layer('${l}'`));
	assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2]);
	assert.match(badge, /padding: 0 \}/);
	assert.doesNotMatch(badge, /padding: size/);
	// Fitted by pixel measurement against the plaque face (2026-12-16: within 1px).
	assert.match(badge, /REWARD_LABEL_LIFT = 0\.1;/);
});
