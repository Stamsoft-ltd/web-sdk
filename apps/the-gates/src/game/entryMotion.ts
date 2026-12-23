/** Presentation-only timeline, independent of wagers and spin speed. */
export const LANDING_EXIT_MS = 1250;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const progress = (age: number, delay: number, duration: number) => clamp((age - delay) / duration);
const smooth = (p: number) => p * p * (3 - 2 * p);
function settle(p: number) {
	const t = p - 1;
	return 1 + 1.45 * t * t * t + 0.45 * t * t;
}
const CARD_STAGGER_MS = 140,
	CARD_DROP_MS = 450;
/** The third info card touches down: the splash symbols feel the ground shake. */
export const THIRD_CARD_LANDS_MS = 2 * CARD_STAGGER_MS + CARD_DROP_MS;
const ORNAMENT_STAGGER_MS = 60,
	ORNAMENT_FALL_MS = 380,
	ORNAMENT_HOP_MS = 300,
	ORNAMENT_HOP = 16;
/**
 * Splash symbols (user, 2026-12-07): each drops from above the screen in turn, falling under
 * gravity, and rests; when the third card lands they all hop once (plus a small rebound) as if
 * the ground was hit, then never move again. `fall` is the share of the drop distance still to
 * go (0 = resting), `hop` is stage units upward, `rotation` a small wobble in radians.
 */
export function ornamentDrop(age: number, index: number, reduced = false) {
	if (reduced) return { fall: 0, hop: 0, rotation: 0 };
	const p = progress(age, index * ORNAMENT_STAGGER_MS, ORNAMENT_FALL_MS),
		fall = 1 - p * p;
	const q = (age - THIRD_CARD_LANDS_MS) / ORNAMENT_HOP_MS;
	const lift =
		q <= 0 || q >= 1.55
			? 0
			: q < 1
				? Math.sin(Math.PI * q)
				: 0.3 * Math.sin((Math.PI * (q - 1)) / 0.55);
	return {
		fall,
		hop: ORNAMENT_HOP * lift,
		rotation: lift ? (index % 2 ? 1 : -1) * 0.1 * lift : 0,
	};
}
/**
 * Sefi's jumps on the splash (user 2026-12-23: "not to jump stupidly and statically"). Only the path of
 * her feet is here; paws, tail and body move in ACTS (mascotRig.ts), on the same clock.
 */
const airtime = (age: number, from: number, to: number) => progress(age, from, to - from);
/** Falls in with the gates and springs up once off the landing. `fall`: share still to go; `hop`: stage units. */
export function sefiDrop(age: number, reduced = false) {
	if (reduced) return { fall: 0, hop: 0 };
	const p = airtime(age, 100, 560),
		q = airtime(age, 750, 1200);
	return { fall: 1 - p * p, hop: 34 * 4 * q * (1 - q) };
}
/** Leaps from the splash corner to her place in the game: share of the way, height of the arc, tilt (radians). */
export function sefiLeap(age: number, reduced = false) {
	if (reduced) return { way: 1, hop: 0, tilt: 0 };
	const q = airtime(age, 320, 920);
	return { way: q, hop: 105 * 4 * q * (1 - q), tilt: 0.075 * Math.sin(2 * Math.PI * q) };
}
export function landingIntroFrame(age: number, reduced = false) {
	if (reduced) {
		const p = clamp(age / 140);
		return { cards: [0, 0, 0], logo: 0, alpha: p, caption: p, done: p === 1 };
	}
	return {
		cards: [0, 1, 2].map((i) => 1 - settle(progress(age, i * CARD_STAGGER_MS, CARD_DROP_MS))),
		logo: 1 - settle(progress(age, 760, 460)),
		alpha: 1,
		caption: smooth(progress(age, 1080, 170)),
		done: age >= 1250,
	};
}
export function landingExitFrame(age: number, reduced = false) {
	if (reduced) {
		const p = clamp(age / 140);
		return { cards: [p, p, p], logo: p, background: 1 - p, caption: 1 - p, done: p === 1 };
	}
	return {
		cards: [0, 1, 2].map((i) => progress(age, i * 65, 380) ** 2),
		logo: smooth(progress(age, 300, 850)),
		background: 1 - smooth(progress(age, 300, 450)),
		caption: 1 - progress(age, 0, 160),
		done: age >= LANDING_EXIT_MS,
	};
}
export function gameArrivalFrame(age: number, reduced = false) {
	if (reduced) {
		const p = clamp(age / 140);
		return { offset: 0, alpha: p, done: p === 1 };
	}
	const p = progress(age, 370, 650);
	return { offset: 1 - settle(p), alpha: progress(age, 330, 100), done: age >= LANDING_EXIT_MS };
}
export function interpolateBox(
	a: { x: number; y: number; width: number; height: number },
	b: typeof a,
	p: number,
) {
	return {
		x: a.x + (b.x - a.x) * p,
		y: a.y + (b.y - a.y) * p,
		width: a.width + (b.width - a.width) * p,
		height: a.height + (b.height - a.height) * p,
	};
}
