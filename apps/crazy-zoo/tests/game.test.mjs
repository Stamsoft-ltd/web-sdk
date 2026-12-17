import test from 'node:test';
import assert from 'node:assert/strict';
import { animals, readEvents, costs, modes, maxWin } from '../src/game/contract.ts';
import { connect, fixtures, demoRound, winMicro, MICRO } from '../src/game/session.ts';
import { restore, apply } from '../src/game/reducer.ts';
import { playRound } from '../src/game/playback.ts';

const auth = new URLSearchParams('sessionID=test&rgs_url=localhost:8788&lang=en');
const balance = { amount: 2000 * MICRO, currency: 'USD' };
const config = { betLevels: [MICRO, 100000], defaultBetLevel: MICRO, jurisdiction: {} };
const opts = (render) => ({
	signal: new AbortController().signal,
	skip: () => false,
	fast: () => false,
	render,
	settling() {},
});
const capture = async (client, round, overrides = {}) => {
	const frames = [];
	await playRound(client, round, {
		...opts((frame) => {
			frames.push(frame);
		}),
		...overrides,
	});
	return frames;
};

test('six routes, every animal, every event family and cap from real demo records', async () => {
	const client = await connect(new URLSearchParams(), {});
	const seen = new Set(),
		actions = new Set();
	assert.deepEqual(costs, {
		base: 1,
		boost: 2,
		scatter: 50,
		gemfall: 200,
		stoneheart: 800,
		mystery: 820,
	});
	for (const mode of modes) {
		for (const [i, book] of fixtures[mode].entries()) {
			const round = await client.play(mode, 100000, i);
			for (const e of round.events) {
				seen.add(e.type);
				if (e.type === 'animal') actions.add(e.animal);
			}
			const full = await capture(client, round);
			const fast = await capture(client, round, { skip: () => true });
			assert.equal(full.length, round.events.length);
			assert.deepEqual(fast, [full.at(-1)]);
			assert.equal(full.at(-1).total, book.payoutMultiplier);
			assert.equal(winMicro(round, book.payoutMultiplier), 1000 * book.payoutMultiplier);
			assert.equal(full.at(-1).remaining, 0);
		}
	}
	assert.equal(seen.size, 15);
	assert.deepEqual(actions, new Set(animals));
	assert.equal(fixtures.mystery.at(-1).payoutMultiplier, maxWin * 100);
});
test('seek at every checkpoint restores overlays, counters and totals without mutating events', () => {
	for (const book of fixtures.stoneheart) {
		const before = structuredClone(book.events);
		const end = restore(book.events, book.events.length);
		for (const e of book.events) {
			const f = restore(book.events, e.index);
			assert.deepEqual(book.events.slice(e.index).reduce(apply, f), end);
			if (e.type === 'animal' && e.copied)
				for (const p of e.copied) assert.deepEqual(apply(f, e).tiles[p], f.tiles[p]);
		}
		assert.deepEqual(before, book.events);
	}
});
test('reject invalid boards, events, payouts and partial launches', async () => {
	for (const corrupt of [
		(b) => b[1].board.pop(),
		(b) => b[2].index++,
		(b) => (b[3].type = 'unknown'),
		(b) => b.at(-1).amount++,
		(b) => b.pop(),
	]) {
		const events = structuredClone(fixtures.base[0].events);
		corrupt(events);
		assert.throws(() => readEvents(events));
	}
	assert.throws(() => readEvents(fixtures.base[0].events, 0));
	await assert.rejects(connect(new URLSearchParams('rgs_url=example.test'), {}), /sessionID/);
	await assert.rejects(connect(new URLSearchParams('sessionID=abc'), {}), /rgs_url/);
});
test('live mode sends base amount once, checkpoints and settles once with authoritative wallet', async () => {
	const calls = [];
	const state = fixtures.gemfall[0].events;
	const api = {
		requestAuthenticate: async () => ({ balance, config }),
		requestBet: async (data) => {
			calls.push(data);
			return {
				balance: { ...balance, amount: 1800 * MICRO },
				round: { active: true, state, mode: 'gemfall' },
			};
		},
		requestEndEvent: async (data) => {
			calls.push(data.eventIndex);
			return {};
		},
		requestEndRound: async () => {
			calls.push('end');
			return { balance: { ...balance, amount: 1914.2 * MICRO } };
		},
	};
	const client = await connect(auth, api);
	const play = client.play('gemfall', MICRO);
	await assert.rejects(client.play('base', MICRO));
	const round = await play;
	assert.equal(client.session.balance, 1800 * MICRO);
	await assert.rejects(client.play('base', MICRO));
	await capture(client, round);
	assert.deepEqual(calls[0], {
		sessionID: 'test',
		rgsUrl: 'localhost:8788',
		currency: 'USD',
		mode: 'gemfall',
		amount: 1,
	});
	assert.deepEqual(
		calls.slice(1, -1),
		state.filter((e) => ['freeSpinTrigger', 'updateFreeSpin'].includes(e.type)).map((e) => e.index),
	);
	assert.equal(calls.at(-1), 'end');
	assert.equal(client.session.balance, 1914.2 * MICRO);
	await assert.rejects(client.settle(round));
});
test('resume rehydrates the prefix and never places a new play', async () => {
	const state = fixtures.stoneheart[0].events;
	const start = state.find((e) => e.type === 'animal').index;
	let ends = 0;
	const client = await connect(auth, {
		requestAuthenticate: async () => ({
			balance,
			config,
			round: { amount: 100000, active: true, state, mode: 'STONEHEART', event: String(start) },
		}),
		requestEndEvent: async () => ({}),
		requestEndRound: async () => {
			ends++;
			return { balance };
		},
	});
	const frames = await capture(client, client.session.pending);
	assert.deepEqual(frames[0], restore(state, start));
	assert.deepEqual(frames.at(-1), restore(state, state.length));
	assert.equal(ends, 1);
});
test('replays are repeatable and isolated from authenticated session calls', async () => {
	const q = new URLSearchParams(
		'replay=true&sessionID=x&rgs_url=demo&game=crazy_zoo&version=1&mode=mystery&event=6001&amount=200000',
	);
	const client = await connect(q, {
		requestReplay: async ({ event }) => {
			assert.equal(event, '6001');
			return { state: fixtures.mystery.at(-1).events, active: true };
		},
	});
	const round = client.session.pending;
	assert.equal(round.amount, 200000);
	await assert.rejects(client.play('base', MICRO));
	assert.deepEqual(await capture(client, round), await capture(client, round));
});
test('inactive result needs no settlement; forbidden modes and levels cannot play', async () => {
	const client = await connect(auth, {
		requestAuthenticate: async () => ({
			balance,
			config: {
				...config,
				jurisdiction: { disabledBuyFeature: true, disabledTurbo: true, disabledSlamstop: true },
			},
		}),
		requestBet: async () => ({ balance, round: { state: fixtures.base[2].events, active: false } }),
	});
	await assert.rejects(client.play('gemfall', MICRO));
	await assert.rejects(client.play('base', 1));
	assert.equal(client.session.fast, false);
	const round = await client.play('base', MICRO);
	assert.equal((await capture(client, round, { skip: () => true })).length, round.events.length);
});
test('interrupted playback leaves the active round resumable', async () => {
	const client = await connect(auth, {
		requestAuthenticate: async () => ({ balance, config }),
		requestBet: async () => ({ balance, round: { state: fixtures.base[0].events, active: true } }),
	});
	const round = await client.play('base', MICRO);
	const controller = new AbortController();
	await capture(client, round, { signal: controller.signal, render: () => controller.abort() });
	await assert.rejects(client.play('base', MICRO));
});
test('ambiguous wallet failure does not retry or fall back to demo', async () => {
	let calls = 0;
	const client = await connect(auth, {
		requestAuthenticate: async () => ({ balance, config }),
		requestBet: async () => {
			calls++;
			throw Error('offline');
		},
	});
	await assert.rejects(client.play('base', MICRO), /offline/);
	await assert.rejects(client.play('base', MICRO), /unavailable/);
	assert.equal(calls, 1);
});
