import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes, createRequire } from 'node:module';
import { COSTS } from '../src/game/contract.ts';
import { MATH_RELEASE } from '../src/game/mathContract.ts';
import { canonicalMode, MODE_OPTIONS, replayModeCost } from '../src/game/modes.ts';
import { initialState, reduceEvent, restorePrefix } from '../src/game/reducer.ts';
import { buildMathContract } from '../tools/sync-math-contract.mjs';
import { RULE_BUYS } from '../src/game/rulesPages.ts';
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const input = JSON.parse(read('./fixtures/math-100k-contract.json'));
const fixtures = JSON.parse(read('./fixtures/math-100k-books.json'));

test('UI costs and rules match the hash-bound100k math contract, not a duplicate price table', () => {
	const contract = buildMathContract(input);
	assert.deepEqual(COSTS, contract.costs);
	assert.deepEqual(MATH_RELEASE, contract.release);
	assert.deepEqual(
		RULE_BUYS,
		Object.keys(COSTS).filter((mode) => mode !== 'BASE'),
	);
	assert.deepEqual(MODE_OPTIONS, RULE_BUYS);
	assert.equal(MATH_RELEASE.modelVersion, fixtures.modelVersion);
	assert.equal(MATH_RELEASE.minimumBooksPerMode, 100000);
	assert.equal(
		Object.values(MATH_RELEASE.modes).reduce((sum, mode) => sum + mode.records, 0),
		1420000,
	);
	assert.equal(COSTS.DEGEN, 1000);
	assert.equal(MATH_RELEASE.mysteryExtreme.separateHiddenWeights, true);
	assert.deepEqual(MATH_RELEASE.mysteryExtreme.mix, { none: 0.5, super: 0.35, hidden: 0.15 });
});

test('contract sync rejects missing modes, mismatched prices, unit scales and failed math proof', () => {
	for (const mutate of [
		(data) => data.index.modes.pop(),
		(data) => {
			data.frontend.betModes.MYSTERY_EXTREME.cost = 890;
		},
		(data) => {
			data.frontend.bookScale = 1_000_000;
		},
		(data) => {
			data.validation.statisticalProductionSignoff = false;
		},
		(data) => {
			data.frontend.theGates.superDurationPolicy.minimumBonusPayoutX = 0;
		},
	]) {
		const data = structuredClone(input);
		mutate(data);
		assert.throws(() => buildMathContract(data));
	}
});

test('exact published mode IDs resolve for live/resume; unknown and inherited keys are rejected', () => {
	for (const mode of Object.keys(COSTS)) {
		assert.equal(canonicalMode(mode), mode);
		assert.equal(canonicalMode(mode.toLowerCase()), mode);
		assert.equal(replayModeCost(mode), COSTS[mode]);
	}
	for (const mode of ['__proto__', 'constructor', 'toString', 'UNKNOWN_MODE', '', null, {}, 400])
		assert.equal(canonicalMode(mode), null);
	assert.equal(replayModeCost('MYSTERY_EXTREME', 890), 890); // historical RGS snapshot wins
	assert.equal(replayModeCost('mystery_extreme', NaN), 400);
	assert.equal(replayModeCost('SUPER', Infinity), 300);
	const game = read('../src/components/Game.svelte');
	assert.match(game, /<BuyMenu/);
	const buy = read('../src/components/BuyMenu.svelte');
	assert.deepEqual(
		[...buy.matchAll(/key: '([A-Z_]+)'/g)].map((m) => m[1]),
		MODE_OPTIONS,
	);
	assert.match(game, /stateBet.activeBetModeKey = requestMode/);
	assert.match(game, /if \(!requestMode\)/);
	assert.match(
		read('../src/state/gatesStake.svelte.ts'),
		/replayModeCost\(replayMode\(\), snapshotCost\)/,
	);
});

test('all eight actual math books play and resume with exact authoritative awards/counters', () => {
	for (const book of fixtures.books) {
		const final = book.events.reduce(reduceEvent, initialState());
		assert.equal(final.total, book.payoutMultiplier, book.mode);
		assert.equal(final.cursor, book.events.length, book.mode);
		assert.equal(final.bonusWin, Math.round(book.freeGameWins * 100), book.mode);
		for (const cursor of [0, Math.floor(book.events.length / 2), book.events.length - 1]) {
			const resumed = book.events
				.slice(cursor)
				.reduce(reduceEvent, restorePrefix(book.events, cursor));
			assert.deepEqual(resumed, final, `${book.mode}: resume at ${cursor}`);
		}
	}
	const normal = fixtures.books.find((book) => book.mode === 'BONUS');
	assert.equal(normal.payoutMultiplier % 10, 5); // preserve quarter-unit book payouts
	const superBook = fixtures.books.find((book) => book.mode === 'SUPER');
	assert.ok(superBook.events.find((event) => event.type === 'freeSpinEnd').spinsPlayed >= 30);
	assert.ok(superBook.freeGameWins >= 500);
	const mystery = fixtures.books.find((book) => book.mode === 'MYSTERY');
	const extreme = fixtures.books.find((book) => book.mode === 'MYSTERY_EXTREME');
	assert.deepEqual(mystery.events.slice(mystery.events.findIndex(e => e.type === 'freeSpinTrigger')), extreme.events.slice(extreme.events.findIndex(e => e.type === 'freeSpinTrigger')));
	const blank = fixtures.books.find(
		(b) => b.mode === 'MYSTERY_EXTREME' && b.payoutMultiplier === 0,
	);
	assert.ok(blank);
	assert.equal(
		blank.events.some((e) => e.type === 'freeSpinTrigger'),
		false,
	);
	assert.notEqual(mystery.weight, extreme.weight); // same payload never aliases selection law
});

// Exercise the real shared wager machine with mocked transport; no wallet/network side effects.
const require = createRequire(
	new URL('../../../packages/utils-xstate/package.json', import.meta.url),
);
const { createActor, fromPromise, toPromise } = require('xstate');
const primarySource = stripTypeScriptTypes(
	read('../../../packages/utils-xstate/src/createPrimaryMachines.ts').replace(
		/^import[\s\S]*?;\n/gm,
		'',
	),
).replace('export { createPrimaryMachines };', 'return createPrimaryMachines;');

test('real wager path sends all eight mode IDs, base bet once, and settles the authoritative book', async () => {
	for (const book of fixtures.books) {
		const calls = [];
		const stateBet = {
			activeBetModeKey: book.mode,
			betAmount: 0.025,
			balanceAmount: 1000,
			currency: 'USD',
			autoSpinsCounter: 0,
		};
		const balance = 1000 - 0.025 * COSTS[book.mode];
		const makePrimary = new Function(
			'fromPromise',
			'API_AMOUNT_MULTIPLIER',
			'stateBet',
			'stateBetDerived',
			'stateUrlDerived',
			'stateModal',
			'requestBet',
			'requestEndRound',
			primarySource,
		)(
			fromPromise,
			1_000_000,
			stateBet,
			{ isBetCostAvailable: () => stateBet.balanceAmount >= stateBet.betAmount * COSTS[book.mode] },
			{ rgsUrl: () => 'mock.invalid', sessionID: () => 'mock-session', replay: () => false },
			{},
			async (request) => {
				calls.push(request);
				return {
					balance: { amount: balance * 1_000_000 },
					round: { state: book.events, payoutMultiplier: book.payoutMultiplier, active: true },
				};
			},
			async () => ({ balance: { amount: 1000 * 1_000_000 } }),
		);
		const primary = makePrimary({
			onNewGameStart: async () => {},
			onNewGameError: () => {},
			onResumeGameActive: (bet) => bet,
			onResumeGameInactive: () => {},
			onPlayGame: async () => {},
			checkIsBonusGame: (bet) => bet.state.some((event) => event.type === 'freeSpinTrigger'),
		});
		const actor = createActor(primary.newGame);
		actor.start();
		const result = await toPromise(actor);
		assert.equal(calls.length, 1, book.mode);
		assert.equal(calls[0].mode, book.mode);
		assert.equal(calls[0].amount, 0.025); // requestBet does the sole wallet micro-unit conversion
		assert.equal(stateBet.wageredBetAmount, 0.025);
		assert.equal(result.bet.state.at(-1).amount, book.payoutMultiplier);
	}
});

test('real RGS request adapter preserves each mode ID and converts base amount to micro-units only once', async () => {
	const body = stripTypeScriptTypes(
		read('../../../packages/rgs-requests/src/rgs-requests.ts')
			.replace(/^import[\s\S]*?;\n/gm, '')
			.replace(/^export \* from .*;\n/gm, ''),
	).replace(/export const /g, 'const ');
	const posts = [],
		gets = [];
	const requests = new Function(
		'API_AMOUNT_MULTIPLIER',
		'rgsFetcher',
		`${body}\nreturn { requestBet, requestReplay };`,
	)(1_000_000, {
		post: async (request) => {
			posts.push(request);
			return {};
		},
		get: async (request) => {
			gets.push(request);
			return {};
		},
	});
	for (const mode of Object.keys(COSTS)) {
		await requests.requestBet({
			rgsUrl: 'mock.invalid',
			sessionID: 'mock-session',
			currency: 'USD',
			mode,
			amount: 0.025,
		});
		assert.equal(posts.at(-1).url, '/wallet/play');
		assert.equal(posts.at(-1).variables.mode, mode);
		assert.equal(posts.at(-1).variables.amount, 25000); // never25000*mode cost
		await requests.requestReplay({
			rgsUrl: 'mock.invalid',
			game: 'the-gates',
			version: 'recorded-version',
			mode,
			event: '42',
		});
		assert.equal(gets.at(-1).url, `/bet/replay/the-gates/recorded-version/${mode}/42`);
	}
});
