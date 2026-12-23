/**
 * Small idle life for the splash once its entrance has landed: "press to continue" pulses, the
 * logo's four gems take turns to glint and the gates' pictures play (below). Pure functions of time so the scene stays clock-free.
 */
export const SPLASH_IDLE_FADE_MS = 500;
const TAU = Math.PI * 2;

/** 0 before the intro has landed, easing to 1 so nothing jumps when idle motion starts. */
export function splashIdleWeight(sinceIntroDone: number, reduced = false) {
	if (reduced || sinceIntroDone <= 0) return 0;
	const p = Math.min(1, sinceIntroDone / SPLASH_IDLE_FADE_MS);
	return p * p * (3 - 2 * p);
}


/** "Press to continue" swells gently so the call to action keeps drawing the eye. */
export function captionPulse(time: number) {
	const wave = (Math.sin((time / 1600) * TAU) + 1) / 2;
	return { scale: 1 + wave * 0.05, alpha: 0.82 + wave * 0.18 };
}

/** Gem centres in logo-art space (1043x607), the blue-pixel centroids of logo-v2.png. */
export const LOGO_GEMS = [
	{ x: 522, y: 86 },
	{ x: 952, y: 340 },
	{ x: 520, y: 522 },
	{ x: 91, y: 346 },
] as const;
const GLINT_PERIOD_MS = 3200;
const GLINT_MS = 700;

/** One gem glints at a time, travelling round the badge clockwise. */
export function gemGlints(time: number) {
	const step = GLINT_PERIOD_MS / LOGO_GEMS.length;
	return LOGO_GEMS.map((gem, index) => {
		const local = (((time - index * step) % GLINT_PERIOD_MS) + GLINT_PERIOD_MS) % GLINT_PERIOD_MS;
		const p = local < GLINT_MS ? local / GLINT_MS : 1;
		return {
			// Sparkle sits on the gem's upper-left facet highlight.
			x: gem.x - 18,
			y: gem.y - 20,
			size: p < 1 ? Math.sin(p * Math.PI) : 0,
			rotation: p * Math.PI * 0.5,
		};
	});
}

/** Flat point list for a four-point star of radius r. */
export function starPoints(x: number, y: number, r: number, rotation: number) {
	const points: number[] = [];
	for (let i = 0; i < 8; i++) {
		const radius = i % 2 ? r * 0.22 : r,
			angle = rotation + (i * Math.PI) / 4;
		points.push(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
	}
	return points;
}

/**
 * Splash gates put on a small show (user, 2026-12-22 "make the splash cooler"; reviewers: "too static"):
 * the cascade gate really cascades, the max-win bulbs chase, the Key swings and light runs over the gold.
 */
const clamp01 = (p: number) => Math.max(0, Math.min(1, p));
export const CASCADE_MS = 3400;
const CASCADE_POP_AT = 2050,
	CASCADE_POP_MS = 320,
	CASCADE_DROP_AT = 2480,
	CASCADE_DROP_MS = 520,
	CASCADE_STAGGER_MS = 90;
/** `set` = which trio shows, `fall` = share of the drop still to go, `burst` = pop progress (0 = none). */
export function cascadeFrame(time: number, index: number) {
	const t = Math.max(0, time),
		round = Math.floor(t / CASCADE_MS),
		local = t - round * CASCADE_MS;
	const pop = clamp01((local - CASCADE_POP_AT - index * 40) / CASCADE_POP_MS);
	if (local < CASCADE_DROP_AT) {
		const scale = pop < 0.4 ? 1 + 0.22 * (pop / 0.4) : 1.22 * (1 - ((pop - 0.4) / 0.6) ** 2);
		return { set: round, fall: 0, scaleX: scale, scaleY: scale, burst: pop < 1 ? pop : 0 };
	}
	const p = clamp01((local - CASCADE_DROP_AT - index * CASCADE_STAGGER_MS) / CASCADE_DROP_MS),
		landed = clamp01((p - 0.55) / 0.45),
		squash = Math.sin(landed * Math.PI * 2) * (1 - landed) * 0.2;
	return {
		set: round + 1,
		fall: 1 - Math.min(1, p / 0.55) ** 2,
		scaleX: 1 + squash,
		scaleY: 1 - squash,
		burst: 0,
	};
}
/** Chase lights round the max-win figure: 0..1 brightness, three runners. */
export function bulbLight(time: number, index: number, count: number) {
	const runner = (((index / count) * 3 - time / 900) % 1) + 1;
	return Math.max(0, (runner % 1) * 1.6 - 0.6) ** 2;
}
/** Evenly spaced spots on a squared-off ellipse, so the figure fits inside the ring of bulbs. */
export function bulbRing(count: number, rx: number, ry: number) {
	const soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.72,
		steps = 720,
		path = Array.from({ length: steps + 1 }, (_, i) => {
			const a = (i / steps) * TAU - Math.PI / 2;
			return { x: soft(Math.cos(a)) * rx, y: soft(Math.sin(a)) * ry };
		});
	const along = [0];
	for (let i = 1; i <= steps; i++)
		along.push(along[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
	return Array.from({ length: count }, (_, i) => path[along.findIndex((d) => d >= (i / count) * along[steps])]);
}
/** Light crossing something once per period: 0..1 on its way, null while it rests. */
export function sheenAt(time: number, delay: number, period: number, duration: number) {
	const local = (time - delay) % period;
	return time < delay || local > duration ? null : local / duration;
}
/** Dust kicked up where a gate lands. */
export const DUST_MS = 750;
export function dustPuff(age: number, index: number, count: number) {
	const p = age / DUST_MS;
	if (p <= 0 || p >= 1) return null;
	const side = (index / (count - 1)) * 2 - 1,
		out = 1 - (1 - p) ** 3;
	return {
		x: side * (0.4 + 0.22 * out),
		y: -out * (16 + ((index * 7) % 5) * 7),
		size: (0.45 + 0.55 * out) * (104 + ((index * 5) % 4) * 22),
		alpha: 0.42 * (1 - p) ** 1.4,
	};
}
