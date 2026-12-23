import type { SymbolName } from './contract';
import type { Speed } from './uiPolicy';
/** Internal artwork only. Outcome eligibility and playback barriers remain authoritative. */
export const CLUSTER_SYMBOLS: readonly SymbolName[] = [
	'CRYSTAL_ORB',
	'SACRED_EYE',
	'SUN_MEDALLION',
	'GUARDIAN_MASK',
	'RUNE_CHALICE',
	'WILD',
	'RED_GEM',
	'BLUE_GEM',
	'GREEN_GEM',
	'PURPLE_GEM',
	'AMBER_GEM',
	// Restyle 2026-12-07: the Key is a full tile too.
	'KEY',
];
/** One length for every symbol, so a whole cluster finishes together inside winHold + the tumble flight. */
export const CLUSTER_GESTURE_MS = 1000;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
	v = clamp(v);
	return v * v * (3 - 2 * v);
};
const ramp = (p: number, a: number, b: number) => ease((p - a) / (b - a));
export function clusterClock(age: number, deltaMs: number, speed: Speed, paused = false) {
	return Math.min(
		Math.max(CLUSTER_GESTURE_MS, CLUSTER_GESTURE_MS),
		Math.max(0, age) +
			(paused ? 0 : Math.max(0, deltaMs) * (speed === 'turbo' ? 3 : speed === 'fast' ? 2 : 1)),
	);
}
export function clusterFrame(age: number, reduced = false, duration = CLUSTER_GESTURE_MS) {
	const p = reduced ? 0 : clamp(age / duration),
		active = ramp(p, 0.06, 0.2) * (1 - ramp(p, 0.76, 0.96));
	const keys = [
		[0, 0, 0],
		[0.1, 0, 0],
		[0.22, -44, -2],
		[0.36, -44, -2],
		[0.52, 44, 0],
		[0.64, 44, 0],
		[0.76, 7, -13],
		[0.84, 7, -13],
		[1, 0, 0],
	];
	let x = 0,
		y = 0;
	for (let i = 1; i < keys.length; i++)
		if (p <= keys[i][0]) {
			const a = keys[i - 1],
				b = keys[i],
				t = ease((p - a[0]) / (b[0] - a[0]));
			x = a[1] + (b[1] - a[1]) * t;
			y = a[2] + (b[2] - a[2]) * t;
			break;
		}
	return {
		p,
		active,
		eyeX: x,
		eyeY: y,
		irisWidth: 131 * (1 - 0.16 * (x / 44) ** 2),
		irisHeight: 131 * (1 - 0.06 * (y / 13) ** 2),
		orbAngle: -Math.PI * 6 * ramp(p, 0.08, 0.82),
		sunAngle: Math.PI * 2 * ramp(p, 0.1, 0.9),
		shineX: -110 + ramp(p, 0.1, 0.83) * 520,
		sparkle: active * Math.max(0, Math.sin((p - 0.48) * Math.PI * 5)),
	};
}
