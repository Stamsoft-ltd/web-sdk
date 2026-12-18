import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
	AUTOPLAY_LIMITS,
	autoplayLimitAt,
	autoplayLimitAmount,
	autoplayLimitLabel,
} from '../src/game/autoplayLimits.ts';
const src = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');

test('limits step through fixed multiples and default to no limit', () => {
	assert.deepEqual([...AUTOPLAY_LIMITS], [5, 10, 25, 50, 100, Infinity]);
	assert.equal(autoplayLimitAt(-3), 5);
	assert.equal(autoplayLimitAt(99), Infinity);
	assert.equal(autoplayLimitAt(Number.NaN), Infinity);
	assert.equal(autoplayLimitLabel(25), '25×');
	assert.equal(autoplayLimitLabel(Infinity), '∞');
});
test('limit amounts are multiples of the per-spin cost; unusable cost means no limit', () => {
	assert.equal(autoplayLimitAmount(10, 2), 20);
	assert.equal(autoplayLimitAmount(Infinity, 2), Infinity);
	assert.equal(autoplayLimitAmount(10, 0), Infinity);
});
test('autoplay start hands both limits to the shared auto-bet machine', () => {
	const game = src('components/Game.svelte');
	assert.match(game, /autoSpinsLossLimitAmount = autoplayLimitAmount\(autoplaySettings.lossLimit, spinCost\)/);
	assert.match(game, /autoSpinsSingleWinLimitAmount = autoplayLimitAmount\(\s*autoplaySettings.singleWinLimit/);
	const controls = src('components/AutoplayControls.svelte');
	assert.match(controls, /'LOSS LIMIT'/);
	assert.match(controls, /'SINGLE WIN LIMIT'/);
	assert.match(src('game/autoplaySettings.svelte.ts'), /lossLimit: Infinity, singleWinLimit: Infinity/);
});
