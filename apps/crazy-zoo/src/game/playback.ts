import type { BookEvent, Round } from './contract.ts';
import { apply, duration, restore, type Frame } from './reducer.ts';
import type { connect } from './session.ts';

type Client = Awaited<ReturnType<typeof connect>>;
type Playback = {
	signal: AbortSignal;
	fast: () => boolean;
	skip: () => boolean;
	// Replace the demo timer with an animation promise when final art is ready.
	render: (frame: Frame, event: BookEvent | null, ms: number) => void | Promise<void>;
	settling: () => void;
};

export async function playRound(client: Client, round: Round, view: Playback) {
	const start = performance.now();
	const { session } = client;
	let frame = restore(round.events, round.start);
	if (round.start && !view.signal.aborted) await view.render(frame, null, 0);
	for (const event of round.events.slice(round.start)) {
		if (view.signal.aborted) return;
		frame = apply(frame, event);
		// Skipping removes waits, never state transitions.
		if (session.skip && view.skip() && event.type !== 'finalWin') continue;
		const ms = duration(event) / (session.fast && view.fast() ? 4 : 1);
		await view.render(frame, event, ms);
		if (view.signal.aborted) return;
		if (event.type === 'updateFreeSpin' || event.type === 'freeSpinTrigger') {
			await client.checkpoint(round, event.index);
		}
	}
	if (view.signal.aborted) return;
	view.settling();
	const delay = session.minMs - (performance.now() - start);
	if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
	if (!view.signal.aborted) await client.settle(round);
}
