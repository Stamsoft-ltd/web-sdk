// Check the SDK transport against the loopback mock only. No external credentials.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { connect, MICRO, winMicro } from '../src/game/session.ts';
import { modes, costs } from '../src/game/contract.ts';
import { playRound } from '../src/game/playback.ts';

const server = await createServer({
	configFile: false,
	server: { middlewareMode: true, hmr: false },
	ssr: { noExternal: true },
});
try {
	// rgs-fetcher selects localhost HTTP when the page itself is served over HTTP.
	globalThis.window = { location: { protocol: 'http:' } };
	const api = await server.ssrLoadModule('rgs-requests');
	const params = new URLSearchParams({ rgs_url: '127.0.0.1:8791', sessionID: 'qa-' + Date.now() });
	let client = await connect(params, api);
	let restored = false;
	for (const mode of modes) {
		const before = client.session.balance;
		let round = await client.play(mode, MICRO);
		const event = round.events.find((e) => e.type === 'updateFreeSpin');
		if (round.active && event) {
			await client.checkpoint(round, event.index);
			client = await connect(params, api);
			round = client.session.pending;
			assert.equal(round.start, event.index);
			restored = true;
		}
		let end;
		const view = {
			signal: new AbortController().signal,
			skip: () => true,
			fast: () => false,
			render: (f) => {
				end = f.total;
			},
			settling() {},
		};
		await playRound(client, round, view);
		assert.equal(client.session.balance, before - costs[mode] * MICRO + winMicro(round, end));
		const replay = await connect(
			new URLSearchParams({
				rgs_url: '127.0.0.1:8791',
				replay: 'true',
				game: 'crazy_zoo',
				version: '1',
				mode,
				event: round.id,
			}),
			api,
		);
		assert.deepEqual(replay.session.pending.events, round.events);
		console.log(mode, round.id, 'wallet + replay OK');
	}
	assert.ok(restored, 'Expected an active free spin to test resumption');
} finally {
	await server.close();
}
