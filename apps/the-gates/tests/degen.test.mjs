import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { COSTS } from '../src/game/contract.ts';
import { hudBetAmount } from '../src/game/hudPresentation.ts';
import { MATH_RELEASE } from '../src/game/mathContract.ts';
import { canonicalMode, isOneShotMode, isPersistentMode } from '../src/game/modes.ts';
import { canAffordMode, modeOptionAvailable } from '../src/game/buyAvailability.ts';
import { reduceEvent, initialState, restorePrefix } from '../src/game/reducer.ts';
import { previewEvents } from '../src/game/preview.ts';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const books = JSON.parse(read('./fixtures/degen-books.json'));

test('DEGEN is a persistent1000x paid feature, never a guaranteed payout', () => {
	assert.equal(COSTS.DEGEN, 1000);
	assert.equal(canonicalMode('degen'), 'DEGEN');
	assert.equal(isOneShotMode('DEGEN'), false);
	assert.equal(isPersistentMode('DEGEN'), true);
	assert.equal(hudBetAmount(0.025, 'DEGEN'), 25);
	assert.deepEqual(MATH_RELEASE.degen, {
		startingMultiplier: 1000,
		onePaidSpin: true,
		guaranteedPayout: false,
		freeSpins: false,
	});
	assert.equal(canAffordMode('DEGEN', 0.025, 25), true);
	assert.equal(canAffordMode('DEGEN', 0.025, 24.999999), false);
	assert.equal(modeOptionAvailable('DEGEN', 'DEGEN', 0.025, 0), true);
	assert.equal(isOneShotMode('FEATURE'), false);
	assert.equal(modeOptionAvailable('DEGEN', 'BASE', 0.025, 0), false);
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

test('real Gates playback keeps DEGEN active across paid spins; one-shot bonus buys still reset', async () => {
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
	assert.equal(stateBet.activeBetModeKey, 'DEGEN');
	await options.onPlayGame({ state: books[2].events, betID: 'next-degen' });
	assert.equal(stateBet.activeBetModeKey, 'DEGEN');
	stateBet.activeBetModeKey = 'SUPER';
	await options.onPlayGame({ state: books[1].events, betID: 'control' });
	assert.equal(stateBet.activeBetModeKey, 'BASE');
	const game = read('../src/components/Game.svelte');
	assert.match(game, /if \(isOneShotMode\(next\)\) void spin\(true\)/);
	assert.match(game, /selected !== 'DEGEN'/);
	assert.match(read('../src/components/BuyMenu.svelte'), /single-spin-buy/);
});

test('DEGEN metadata activates per-spin cost and does not masquerade as a bonus buy', () => {
	const source = stripTypeScriptTypes(
		read('../src/game/metadata.ts').replace(/^import[\s\S]*?;\n/gm, ''),
	)
		.replace('export function initMetadata', 'function initMetadata')
		.replace('export const modeKeys', 'const modeKeys');
	const stateMeta = {};
	const init = new Function(
		'stateMeta',
		'COSTS',
		'MATH_RELEASE',
		'isPersistentMode',
		source + '\nreturn initMetadata;',
	)(stateMeta, COSTS, MATH_RELEASE, isPersistentMode);
	init();
	assert.equal(stateMeta.betModeMeta.DEGEN.type, 'activate');
	assert.equal(stateMeta.betModeMeta.DEGEN.costMultiplier, 1000);
	assert.equal(stateMeta.betModeMeta.DEGEN.text.button, 'ACTIVATE');
	assert.equal(stateMeta.betModeMeta.SUPER.type, 'buy');
});
