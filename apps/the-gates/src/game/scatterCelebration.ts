import type { Board } from './contract';
export type ScatterCelebration = { keys: string[]; startedAt: number; duration: number };
/** Gravity changes cell addresses, not the trigger or its running animation clock. */
export function refreshScatterCelebration(celebration: ScatterCelebration | null, board: Board) {
	return celebration ? { ...celebration, keys: bonusScatterKeys(board) } : null;
}
/** Never leave trigger FX on an old cell now occupied by a regular symbol. */
export function isCelebratingScatter(
	celebration: ScatterCelebration | null | undefined,
	key: string,
	name: string | undefined,
) {
	return name === 'KEY' && !!celebration?.keys.includes(key);
}
// Decorative looping Keys stay readable even when the round/entry is accelerated.
// Independent of gate timing: cap their speed-up at 1.2x, not the spin Turbo factor.
export const SCATTER_CELEBRATION_MS = { normal: 900, fast: 825, turbo: 750, reduced: 140 } as const;
/** Called only for an authoritative freeSpinTrigger as soon as its triggering Keys land; loops until bonus acknowledgement. */
export function bonusScatterKeys(board: Board) {
	return board.flatMap((column, reel) =>
		column.flatMap((cell, row) => (cell?.name === 'KEY' ? [`${reel}:${row}`] : [])),
	);
}
export function scatterCelebrationFrame(age: number, duration: number, reduced = false) {
	const t = Math.max(0, (Math.max(0, age) % Math.max(1, duration)) / Math.max(1, duration));
	return {
		scale: reduced ? 1 : 1 + Math.sin(t * Math.PI) * 0.12,
		rotation: reduced ? 0 : Math.sin(t * Math.PI * 6) * 0.065 * (1 - t),
		glow: reduced ? 0.65 : 0.55 + Math.sin(t * Math.PI * 4) * 0.2,
		progress: t,
	};
}

/**
 * The Key's entrance (user 2026-12-08: "rotate once before current anim"): one full turn about its
 * vertical axis, like a tossed coin (flip = horizontal scale, |cos| of the turn: the face always
 * shows front-on, so SCATTER never reads mirrored), lifting a little at the midpoint while the
 * glow comes up. Then the loop above runs from its first frame.
 * Lasts 0.75 of the loop period (675 / 619 / 563 ms by speed); reduced motion skips it.
 */
export const SCATTER_SPIN_SHARE = 0.75;
export function scatterKeyFrame(age: number, duration: number, reduced = false) {
	const spin = reduced ? 0 : duration * SCATTER_SPIN_SHARE;
	if (age >= spin) return { ...scatterCelebrationFrame(age - spin, duration, reduced), flip: 1 };
	const p = Math.max(0, age) / spin,
		e = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
	return {
		scale: 1 + Math.sin(p * Math.PI) * 0.16,
		rotation: 0,
		glow: 0.55 * p,
		progress: 0,
		flip: Math.abs(Math.cos(e * Math.PI * 2)),
	};
}

/**
 * Every Key's landing is an event (user 2026-12-09: "when we get one there is no suspense or
 * something special"), not only the trigger spin's. From the moment a Key's cell lands:
 * - the Key spins once like a tossed coin and pops (flip = |cos|, so SCATTER never mirrors),
 * - a gold flash, a shockwave ring, slow sun rays and a burst of sparks open behind it,
 * - each later Key in the same spin lands bigger (`order` 1, 2, 3...) and its chime pitches up.
 * Sizes are fractions of the cell's short side; times are ms since the cell's contact.
 */
export const KEY_LAND_MS = 1000;
export const KEY_SPARKS = 9;
export function keyLandFrame(age: number, order: number, reduced = false) {
	const t = Math.max(0, age),
		boost = Math.min(2, Math.max(0, order - 1)), // 0, 1, 2+
		done = t >= KEY_LAND_MS;
	if (reduced || done)
		return {
			active: !done,
			scale: 1,
			flip: 1,
			flash: reduced && !done ? 0.4 * (1 - t / KEY_LAND_MS) : 0,
			ring: { radius: 0, alpha: 0, width: 0 },
			rays: { alpha: 0, rotation: 0, count: 0, length: 0 },
			sparks: [] as { x: number; y: number; size: number; alpha: number }[],
		};
	// Spin: one turn over 560 ms, eased in-out; a pop that overshoots and settles by 760 ms.
	const spin = Math.min(1, t / 560),
		e = spin < 0.5 ? 4 * spin ** 3 : 1 - (-2 * spin + 2) ** 3 / 2,
		pop = t < 760 ? Math.sin((t / 760) * Math.PI) * (0.16 + 0.06 * boost) : 0,
		settle = t >= 760 ? Math.sin(((t - 760) / 240) * Math.PI) * -0.03 : 0;
	// Shockwave: out over 620 ms.
	const w = Math.min(1, t / 620),
		ringOut = 1 - (1 - w) ** 3;
	// Rays: fade in fast, hold, fade out; turn slowly.
	const rayAlpha = Math.min(1, t / 120) * (1 - Math.max(0, (t - 450) / 550));
	// Sparks fly out and fall a little, fading over the whole moment.
	const sparks = [];
	const n = KEY_SPARKS + boost * 3;
	for (let i = 0; i < n; i++) {
		const a = (i / n) * Math.PI * 2 + order * 0.7,
			p = Math.min(1, t / 820),
			dist = 0.32 + (0.5 + 0.12 * boost) * (1 - (1 - p) ** 2) * (0.8 + 0.4 * ((i * 37) % 10) / 10);
		sparks.push({
			x: Math.cos(a) * dist,
			y: Math.sin(a) * dist + 0.18 * p * p,
			size: (0.05 + 0.015 * boost) * (1 - p * 0.6),
			alpha: (1 - p) ** 1.2,
		});
	}
	return {
		active: true,
		scale: 1 + pop + settle,
		flip: Math.max(0.04, Math.abs(Math.cos(e * Math.PI * 2))),
		flash: Math.max(0, 1 - t / 180) * (0.55 + 0.15 * boost),
		ring: {
			radius: 0.35 + ringOut * (0.75 + 0.2 * boost),
			alpha: (1 - w) * 0.9,
			width: 0.06 * (1 - w) + 0.01,
		},
		rays: {
			alpha: Math.max(0, rayAlpha) * (0.45 + 0.15 * boost),
			rotation: t / 1400,
			count: 10 + boost * 2,
			length: 0.75 + 0.15 * boost,
		},
		sparks,
	};
}
/** The chime climbs with each Key in the spin: 1x, 1.12x, 1.26x (capped). */
export const keyLandRate = (order: number) => Math.min(1.26, 1 + 0.12 * Math.max(0, order - 1) ** 1.1);
/**
 * Suspense: once 2+ Keys sit on the board mid-round (one short of a bonus), they beat together
 * like a heart (a double pulse every 900 ms) until the round settles or a bonus triggers.
 */
export function keyHeartbeat(now: number, keysOnBoard: number, reduced = false) {
	if (keysOnBoard < 2) return 0;
	if (reduced) return 0.5;
	const p = (now % 900) / 900,
		beat = Math.max(Math.exp(-((p - 0.08) ** 2) / 0.002), 0.7 * Math.exp(-((p - 0.3) ** 2) / 0.002));
	return 0.25 + 0.75 * beat;
}
