import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { COSTS } from '../src/game/contract.ts';
import { MATH_RELEASE } from '../src/game/mathContract.ts';
import { canonicalMode, isOneShotMode } from '../src/game/modes.ts';
import { canAffordMode, modeOptionAvailable } from '../src/game/buyAvailability.ts';
import { reduceEvent, initialState, restorePrefix } from '../src/game/reducer.ts';
import { previewEvents } from '../src/game/preview.ts';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const books = JSON.parse(read('./fixtures/degen-books.json'));

test('DEGEN is a1000x one-shot buy, never a free/sticky activation or guaranteed payout', () => {
	assert.equal(COSTS.DEGEN, 1000);
	assert.equal(canonicalMode('degen'), 'DEGEN');
	assert.equal(isOneShotMode('DEGEN'), true);
	assert.deepEqual(MATH_RELEASE.degen, {
		startingMultiplier: 1000,
		onePaidSpin: true,
		guaranteedPayout: false,
		freeSpins: false,
	});
	assert.equal(canAffordMode('DEGEN', 0.025, 25), true);
	assert.equal(canAffordMode('DEGEN', 0.025, 24.999999), false);
	assert.equal(modeOptionAvailable('DEGEN', 'DEGEN', 0.025, 0), false);
	assert.equal(isOneShotMode('FEATURE'), false);
});

test('actual DEGEN blank, winning and cap books retain1000x on first reveal; every resume cursor preserves settlement', () => {
	assert.ok(books.some((b) => b.payoutMultiplier === 0));
	assert.ok(books.some((b) => b.payoutMultiplier === 2500000));
	for (const b of books) {
		const start = b.events.find((e) => e.type === 'spinStart');
		assert.equal(start.multiplier, 1000);
		assert.equal(start.multiplierActive, true);
		assert.equal(b.events.filter((e) => e.type === 'spinStart').length, 1);
		assert.equal(
			b.events.some((e) => e.type === 'freeSpinTrigger'),
			false,
		);
		const reveal = b.events.findIndex((e) => e.type === 'reveal');
		assert.equal(restorePrefix(b.events, reveal + 1).multiplier, 1000);
		const final = b.events.reduce(reduceEvent, initialState());
		assert.equal(final.total, b.payoutMultiplier);
		for (let cursor = 0; cursor <= b.events.length; cursor++)
			assert.deepEqual(
				b.events.slice(cursor).reduce(reduceEvent, restorePrefix(b.events, cursor)),
				final,
			);
	}
	assert.deepEqual(previewEvents('DEGEN'), books.find((b) => b.id === 2).events);
});

test('real Gates playback callback resets DEGEN to BASE; following spin cannot repeat expensive buy', async () => {
	const source = stripTypeScriptTypes(
		read('../src/game/actor.ts').replace(/^import[\s\S]*?;\n/gm, ''),
	).replace('export function createGatesActor', 'function createGatesActor');
	let options;
	const stateBet = { activeBetModeKey: 'DEGEN', autoSpinsCounter: 0 };
	let played;
	const factory = new Function(
		'createPrimaryMachines',
		'createIntermediateMachines',
		'createGameActor',
		'stateBet',
		'playEvents',
		'isOneShotMode',
		source + '\nreturn createGatesActor;',
	)(
		(o) => {
			options = o;
			return o;
		},
		(o) => o,
		(o) => o,
		stateBet,
		async (es) => {
			played = es;
		},
		isOneShotMode,
	);
	factory();
	await options.onPlayGame({ state: books[1].events, betID: 'degen-blank' });
	assert.deepEqual(played, books[1].events);
	assert.equal(stateBet.activeBetModeKey, 'BASE');
	const game = read('../src/components/Game.svelte');
	assert.match(game, /if \(isOneShotMode\(next\)\) void spin\(true\)/);
	assert.match(game, /selected !== 'DEGEN'/);
	assert.match(read('../src/components/BuyMenu.svelte'), /single-spin-buy/);
});
