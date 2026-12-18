import type { Speed } from './uiPolicy';

/** Veggie Salad gravity / bottom-first staggering / skip-tail, tuned for a 6x5 board.
 * Freeze the profile for each wave; never restart cells that already landed.
 */
export const MOTION = {
	// Normal has a deliberate ~1.3s exit + reveal, with readable contact squash.
	normal: {
		unit: 86,
		min: 78,
		row: 12,
		tumbleRow: 10,
		reel: 50,
		jitter: 8,
		impact: 240,
		remove: 1320,
	},
	fast: { unit: 55, min: 50, row: 8, tumbleRow: 6, reel: 24, jitter: 8, impact: 160, remove: 760 },
	turbo: { unit: 24, min: 20, row: 3, tumbleRow: 2, reel: 10, jitter: 4, impact: 80, remove: 400 },
} as const;
/**
 * Mystery entry: when each reel starts falling (ms). Reels 1-2 drop the two Keys together, then each
 * of reels 3-6 waits ~1.1s under the tease glow (user 2026-12-16: "the tease to be slower"; was
 * 0/120/650/1200/1750/2300). Glow windows, audio and the wave length all derive from this.
 */
export const MYSTERY_REEL_DELAYS = [0, 120, 1100, 2200, 3300, 4400] as const;
export type Wave = {
	speed: Speed;
	kind: 'spin' | 'tumble' | 'exit' | 'remove';
	cut: number | null;
	tail: number;
	mysteryTease?: boolean;
};

/**
 * Gold column glow over each Mystery tease reel (user 2026-12-11: "show the 2 keys and then have
 * suspense for the others, like we do in other games"). Timing is the Mystery entry's own
 * (cellMotion / mysteryTeaseReel): each of reels 3-6 glows from the moment the reel before it lands
 * until its own cells land. A skip (cut) drops the windows.
 */
export function teaseWindows(wave: Wave, offsets: number[][]) {
	if (!wave.mysteryTease || wave.kind !== 'spin' || wave.cut !== null) return [];
	const landed = offsets.map((column, reel) =>
		Math.max(
			...column.map((offset, row) => {
				const m = cellMotion(wave, reel, row, offset);
				return m.delay + m.duration;
			}),
			0,
		),
	);
	return [2, 3, 4, 5]
		.filter((reel) => reel < landed.length)
		.map((reel) => ({ reel, from: landed[reel - 1], to: landed[reel] }));
}
/** Glow strength for one tease window: eases in, breathes while waiting, flares and fades on landing. */
export function teaseGlow(elapsed: number, window: { from: number; to: number }) {
	if (elapsed < window.from || elapsed > window.to + 260) return 0;
	if (elapsed > window.to) return 1.2 * (1 - (elapsed - window.to) / 260);
	const t = elapsed - window.from;
	return Math.min(1, t / 180) * (0.7 + 0.3 * Math.sin(t / 95));
}
export function skipAdjust(delay: number, duration: number, cut: number | null, tail = 130) {
	if (cut === null || delay + duration <= cut) return { delay, duration };
	const end = Math.min(delay + duration, cut + tail);
	return { delay: Math.min(delay, cut), duration: end - Math.min(delay, cut) };
}
export function cellMotion(wave: Wave, reel: number, row: number, offset: number, rows = 5) {
	const mystery = wave.mysteryTease === true && wave.kind === 'spin';
	const p = MOTION[mystery ? 'normal' : wave.speed];
	// Stable visual jitter only: never touches outcome RNG or changes during a skip.
	const jitter = ((reel * 17 + row * 13) % 23) / 23;
	const exit = wave.kind === 'exit';
	const distance = exit ? rows - row + 1 : Math.abs(offset) / 100;
	const stagger = wave.kind === 'tumble' ? p.tumbleRow : p.row;
	const simultaneous =
		!mystery && wave.speed !== 'normal' && ['spin', 'tumble', 'exit'].includes(wave.kind);
	const delay = mystery
		? (rows - row - 1) * p.row + MYSTERY_REEL_DELAYS[reel] + jitter * p.jitter
		: simultaneous
			? 0
			: wave.kind === 'remove'
				? jitter * 12
				: (rows - row - 1) * stagger + reel * p.reel + jitter * p.jitter;
	const duration = simultaneous
		? wave.speed === 'turbo'
			? 65
			: 145
		: wave.kind === 'remove'
			? p.remove
			: Math.max(p.min, p.unit * Math.sqrt(distance));
	const timing = skipAdjust(delay, duration, wave.cut, wave.tail);
	// A skip speeds up future contacts only; already landed bounces never restart.
	const impact =
		wave.cut !== null && delay + duration > wave.cut ? Math.min(p.impact, 80) : p.impact;
	return { ...timing, impact, offset: exit ? distance * 109 : offset * 1.09 };
}

/** Gravity and Spine contact share the book-wave clock, not separate CSS start times.
 * Returned travel is in row pitches; the whole tile (pad + symbol) moves together.
 */
export function sampleTileTravel(
	motion: ReturnType<typeof cellMotion>,
	elapsed: number,
	exit: boolean,
) {
	const progress = Math.max(
		0,
		Math.min(1, (elapsed - motion.delay) / Math.max(1, motion.duration)),
	);
	const gravity = progress * progress;
	return (motion.offset / 109) * (exit ? gravity : 1 - gravity);
}

export function landingProgress(
	now: number,
	timing: { startedAt: number; delay: number; duration: number },
) {
	const elapsed = now - timing.startedAt - timing.delay;
	return elapsed < 0 ? null : Math.min(1, elapsed / Math.max(1, timing.duration));
}

/** Glow only the pending reel, after the first two Keys have visibly landed. */
export function mysteryTeaseReel(wave: Wave, elapsed: number, offsets: number[][]): number | null {
	if (!wave.mysteryTease || wave.kind !== 'spin' || wave.cut !== null) return null;
	const end = (reel: number) =>
		Math.max(
			...(offsets[reel] ?? []).map((offset, row) => {
				const m = cellMotion(wave, reel, row, offset);
				return m.delay + m.duration;
			}),
			0,
		);
	if (elapsed < end(1)) return null;
	for (let reel = 2; reel < 6; reel++) if (elapsed < end(reel)) return reel;
	return null;
}

export function mysteryCardVisible(
	wave: Wave,
	elapsed: number,
	contact: { delay: number; duration: number },
	reduced: boolean,
	phase: string,
) {
	return (
		!wave.mysteryTease ||
		wave.kind !== 'spin' ||
		phase !== 'dropping' ||
		reduced ||
		elapsed >= contact.delay + contact.duration
	);
}
