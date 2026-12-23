import { RIG_FRAMES } from './mascotRigAtlas.ts';
import type { MascotReaction } from './mascotReactions.ts';

/**
 * Sefi drawn live from her parts (Figma 12030:6133, user 2026-12-23: "do the animation of the cat using
 * this instead of videos, this way we may not have snaps"). One pose is a set of numbers (joint angles,
 * body bend, key flight, face). The idle and each reaction are functions of time that return a pose; when one
 * takes over from another, every channel keeps the position AND speed it had and eases into the new
 * movement, so a switch can happen at any moment without a jump.
 *
 * Units: the designer's 1024 x 1024 rig space. Angles: degrees, clockwise on screen.
 */
export const REST = {
	/**
	 * Her paws never leave the floor (user 2026-12-23: "jumping while the body stays static is not good"):
	 * the body itself moves. Rise: + sits up tall, - crouches.
	 */
	rise: 0,
	/** Spine: the shoulders swing sideways over the hips. */
	bend: 0,
	/** Front leg swing at the shoulder and hind paws at the heel, clockwise: - lets the toes hang. */
	leg: 0,
	pawL: 0,
	pawR: 0,
	/** 1 off the ground: no shadow. The jump itself is the canvas moving (Welcome.svelte). */
	air: 0,
	/** The belly and hips shift sideways under the shoulders. */
	hips: 0,
	/** Squash (+) or stretch (-) of the whole body from the feet; small. */
	squash: 0,
	lean: 0,
	head: 0,
	headY: 0,
	earL: 0,
	earR: 0,
	/** Arm swing at the shoulder: + raises the key towards her head. */
	arm: 0,
	/** Arm stretch along its length; the key never stretches. */
	reach: 0,
	/** Key tilt in the paw. */
	key: 0,
	/** Key flight: offset from the paw, and turns about its own middle. */
	keyX: 0,
	keyY: 0,
	flip: 0,
	tail: 0,
	/** Extra bend of the tail's upper half. */
	tip: 0,
	/** Sway of the headdress ends. */
	cloth: 0,
	/** 0 the closed smile of the art, 6 wide open. */
	smile: 0,
	/** 0 none, 3 fully out; `lick` moves it left (-1) or right (1). */
	tongue: 0,
	lick: 0,
	sad: 0,
	/** Eyelids: 0 open, 1 closed. */
	lid: 0,
	/** Her blue eye alone. */
	wink: 0,
	/** Where she looks, from the art's own gaze: - x is towards the board, - y up. */
	lookX: 0,
	lookY: 0,
	/** Pupils: + wide, - narrow, as a share of their size. */
	pupil: 0,
	/** Brows: 1 their inner ends lifted, sad; and up (+) or down together. */
	brow: 0,
	browY: 0,
	/** Watery eyes: a second light that trembles. */
	wet: 0,
	/** Light behind the key. */
	glow: 0,
	/** Win: gold wings, 0 folded away behind her, 1 spread; and their beat in degrees. */
	wings: 0,
	beat: 0,
	/** Win: sun rays behind her. */
	rays: 0,
	/** Super bonus: the Nile around her (rings, ripples, lotuses, droplets). */
	nile: 0,
	/** Normal bonus: gold sparkles rise round her while she dances. */
	dance: 0,
	/** DEGEN mode: her evil self (red eyes, dark fur, purple light, orbs, smoke). */
	evil: 0,
	/** Hidden bonus: a sun goddess (gold cat eyes, blue and gold wings, sun disc, ring of signs). */
	god: 0,
	/** Colour of the flash: 0 water, 1 purple smoke. */
	gloom: 0,
	/** Water flash that covers the change from the bonus intro video to her; `away` 1: not there yet. */
	flash: 0,
	away: 0,
};
export type Pose = typeof REST;
export type Channel = keyof Pose;
export const CHANNELS = Object.keys(REST) as Channel[];

/** The designer's tested ranges, clockwise-positive; tighter where the key would hide or an ear base show. */
export const LIMITS: Partial<Record<Channel, readonly [number, number]>> = {
	head: [-6, 6],
	headY: [-9, 20],
	earL: [-18, 12],
	earR: [-12, 18],
	arm: [-10, 7],
	reach: [-0.06, 0.14],
	tail: [-8, 20],
	squash: [-0.06, 0.08],
	smile: [0, 6],
	tongue: [0, 3],
	lid: [0, 1],
	wink: [0, 1],
	lookX: [-30, 10],
	lookY: [-13, 12],
	pupil: [-0.3, 0.4],
	brow: [0, 1],
	browY: [-5, 6],
	wet: [0, 1],
	sad: [0, 1],
	glow: [0, 1],
	rise: [-34, 58],
	bend: [-34, 34],
	hips: [-20, 20],
	leg: [-16, 16],
	pawL: [-38, 8],
	pawR: [-38, 8],
	air: [0, 1],
	wings: [0, 1.15],
	rays: [0, 1],
	nile: [0, 1],
	dance: [0, 1],
	evil: [0, 1],
	god: [0, 1.15],
	gloom: [0, 1],
	flash: [0, 1],
	away: [0, 1],
};

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
type Keys = readonly (readonly [time: number, value: number])[];

/** Smooth curve through [seconds, value] points that never overshoots them (monotone cubic). */
export function curve(t: number, keys: Keys) {
	const last = keys.length - 1;
	if (t <= keys[0][0]) return keys[0][1];
	if (t >= keys[last][0]) return keys[last][1];
	let i = 0;
	while (t > keys[i + 1][0]) i++;
	const slope = (k: number) => (keys[k + 1][1] - keys[k][1]) / (keys[k + 1][0] - keys[k][0]);
	const tangent = (k: number) => {
		if (k === 0 || k === last) return 0;
		const a = slope(k - 1),
			b = slope(k);
		return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
	};
	const h = keys[i + 1][0] - keys[i][0],
		p = (t - keys[i][0]) / h,
		q = 1 - p;
	return (
		keys[i][1] * q * q * (1 + 2 * p) +
		keys[i + 1][1] * p * p * (1 + 2 * q) +
		tangent(i) * h * p * q * q -
		tangent(i + 1) * h * p * p * q
	);
}
/** A throw: 0 at both ends, `height` in the middle, like gravity. */
const arc = (t: number, from: number, to: number, height: number) => {
	const p = (t - from) / (to - from);
	return p <= 0 || p >= 1 ? 0 : 4 * p * (1 - p) * height;
};
const ramp = (t: number, from: number, to: number) => clamp((t - from) / (to - from), 0, 1);
/** Repeatable "random" 0..1 for whole numbers. */
const chance = (n: number, salt: number) => {
	const v = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
	return v - Math.floor(v);
};

/** Always running, under everything: breathing, and the slow sway of head, ears, tail and key. */
export function breathing(s: number): Pose {
	const wave = (period: number, phase = 0) => Math.sin((s / period + phase) * TAU);
	return {
		...REST,
		rise: 5.5 * wave(3.2, 0.5),
		bend: 5 * wave(6.4),
		hips: 2.5 * wave(6.4, 0.3),
		head: 1.5 * wave(4.3, 0.1) + 0.7 * wave(2.7),
		headY: 3 * wave(3.2, 0.92),
		earL: 1.6 * wave(3.7),
		earR: 1.6 * wave(3.4, 0.4),
		arm: 1 + 2 * wave(3.2, 0.85),
		key: 2.4 * wave(2.9, 0.2),
		tail: 5 + 6 * wave(3.8),
		tip: 13 * wave(3.8, -0.17) + 5 * wave(2.3),
		cloth: 5 * wave(4.3, -0.05),
	};
}

export type Moment = Partial<Pose>;
type Beat = { seconds: number; pose: (t: number) => Moment };
const blink = (t: number, at = 0) => curve(t - at, [[0, 0], [0.06, 1], [0.12, 1], [0.24, 0]]);

/** Idle eyes: they rest on the player and now and then dart to the board, the key or the scene, and back. */
const GLANCES = [[0, 0], [-25, -1], [0, 0], [-13, -7], [0, 0], [6, 2]] as const;
const GLANCE_CYCLE = 2.3;
function glance(s: number, axis: 0 | 1) {
	const n = Math.floor(s / GLANCE_CYCLE),
		to = (k: number) => GLANCES[((k % GLANCES.length) + GLANCES.length) % GLANCES.length][axis],
		at = n * GLANCE_CYCLE + chance(n, 3) * 1.6;
	return curve(s, [[at, to(n - 1)], [at + 0.13, to(n)]]);
}
/** While the reels move she follows them: the eyes run down with the falling symbols and jump up again.
 * `below`: on a phone she stands on top of the board, so she looks down at it, not across. */
export function watching(t: number, below = false): Moment {
	const n = Math.floor(t / 0.62),
		p = t - n * 0.62;
	return {
		lookX: (below ? -15 : -26) + (below ? 5 : 2.5) * Math.sin(t * 2.1),
		lookY: curve(p, below ? [[0, 12], [0.12, 5], [0.62, 12]] : [[0, 5], [0.12, -6], [0.62, 5]]),
		headY: below ? 7 : 0,
		pupil: 0.14,
		browY: 3,
		head: -2.6,
		bend: -5,
		earL: -4,
	};
}

/** Little things she does while idle, one at a time. */
export const IDLE_BEATS: Beat[] = [
	{
		// Tosses the key and catches it.
		seconds: 1.5,
		pose: (t) => ({
			arm: curve(t, [[0, 0], [0.18, -6], [0.34, 5], [0.92, 2], [1.02, -5], [1.3, 0], [1.5, 0]]),
			rise: curve(t, [[0, 0], [0.18, -14], [0.38, 16], [0.8, 6], [1.04, -12], [1.4, 0]]),
			hips: curve(t, [[0, 0], [0.2, 5], [0.6, -4], [1.1, 4], [1.5, 0]]),
			keyY: -arc(t, 0.32, 0.96, 190),
			flip: 360 * ramp(t, 0.32, 0.96),
			lookX: curve(t, [[0.2, 0], [0.36, -10], [1.0, -12], [1.2, 0]]),
			lookY: curve(t, [[0.28, 0], [0.5, -12], [0.76, -12], [0.98, 4], [1.2, 0]]),
			head: curve(t, [[0, 0], [0.35, -3], [0.75, -4], [1.1, 1], [1.5, 0]]),
			headY: curve(t, [[0, 0], [0.5, -6], [1.02, 3], [1.4, 0]]),
			smile: curve(t, [[0, 0], [0.3, 3], [1.1, 4], [1.5, 0]]),
			tail: curve(t, [[0, 0], [0.5, 5], [1.5, 0]]),
		}),
	},
	{
		// Licks her lips.
		seconds: 1.7,
		pose: (t) => ({
			smile: curve(t, [[0, 0], [0.15, 2], [1.45, 2], [1.7, 0]]),
			tongue: curve(t, [[0.1, 0], [0.32, 3], [1.25, 3], [1.5, 0]]),
			lick: curve(t, [[0.3, 0], [0.5, -1], [0.75, -1], [0.95, 1], [1.2, 1], [1.4, 0]]),
			lid: curve(t, [[0.1, 0], [0.4, 0.5], [1.2, 0.5], [1.5, 0]]),
			head: curve(t, [[0, 0], [0.5, 3.5], [1.2, 3], [1.7, 0]]),
			tip: curve(t, [[0, 0], [0.6, 12], [1.7, 0]]),
		}),
	},
	{
		// Flicks her ears at a sound and glances over.
		seconds: 1.3,
		pose: (t) => ({
			earR: curve(t, [[0, 0], [0.08, 10], [0.18, -4], [0.28, 9], [0.42, 0]]),
			earL: curve(t, [[0.3, 0], [0.38, -9], [0.5, 3], [0.62, 0]]),
			head: curve(t, [[0, 0], [0.35, -4.5], [0.9, -4], [1.3, 0]]),
			lid: blink(t, 1.0),
			lookX: curve(t, [[0.1, 0], [0.22, -26], [0.95, -26], [1.1, 0]]),
			pupil: curve(t, [[0.1, 0], [0.25, -0.22], [0.8, -0.1], [1.2, 0]]),
			tail: curve(t, [[0, 0], [0.4, 6], [1.3, 0]]),
		}),
	},
];
/** Shaking with laughter between two moments. */
const laugh = (t: number, from: number, to: number) =>
	t < from || t > to ? 0 : Math.sin((t - from) * TAU * 4.5) * Math.min(1, (t - from) * 5, (to - t) * 4);
/** Normal bonus: she dances all the time, hips one way and head the other, down on every beat. */
const DANCE_BEAT = 0.56;
function dancing(s: number): Moment {
	const step = (s / DANCE_BEAT) * Math.PI,
		sway = Math.sin(step),
		dip = Math.cos(step * 2),
		// Every other eight beats she waves the key wide.
		wide = 0.5 + 0.5 * Math.sin((s / (DANCE_BEAT * 16)) * TAU);
	return {
		hips: 15 * sway,
		bend: -13 * sway,
		rise: 10 + 15 * dip,
		head: 4 * Math.sin(step - 0.35),
		headY: 5 * Math.cos(step * 2 - 0.6),
		earL: 4 * Math.sin(step - 0.9),
		earR: 4 * Math.sin(step - 0.9),
		arm: (2.5 + 2.5 * wide) * Math.sin(step + 0.4),
		key: (7 + 9 * wide) * Math.sin(step - 0.3),
		tail: 5 * Math.sin(step - 0.6),
		tip: 15 * Math.sin(step - 1.4),
		cloth: 7 * Math.sin(step - 1),
		smile: 2.4 + 1.2 * dip,
	};
}
export const DANCE_BEATS: Beat[] = [
	{
		// Eyes shut, lost in the music.
		seconds: 2.4,
		pose: (t) => ({
			lid: curve(t, [[0, 0], [0.15, 1], [2.1, 1], [2.4, 0]]),
			smile: curve(t, [[0, 0], [0.3, 3], [2.0, 3], [2.4, 0]]),
			headY: curve(t, [[0, 0], [0.4, -4], [2.0, -4], [2.4, 0]]),
		}),
	},
	{
		// Throws the key up on the beat.
		seconds: 1.8,
		pose: (t) => ({
			arm: curve(t, [[0, 0], [0.18, -7], [0.36, 5], [0.98, 3], [1.08, -5], [1.4, 0]]),
			keyY: -arc(t, 0.34, 1.02, 230),
			flip: 720 * ramp(t, 0.34, 1.02),
			glow: curve(t, [[0, 0], [0.4, 0.8], [1.2, 0.6], [1.8, 0]]),
			lookY: curve(t, [[0.28, 0], [0.5, -12], [0.8, -12], [1.02, 4], [1.2, 0]]),
			lookX: curve(t, [[0.2, 0], [0.36, -10], [1.02, -12], [1.25, 0]]),
			smile: curve(t, [[0, 0], [0.3, 3], [1.3, 3], [1.8, 0]]),
		}),
	},
	{
		// Winks at the player.
		seconds: 1.6,
		pose: (t) => ({
			wink: curve(t, [[0.2, 0], [0.32, 1], [0.9, 1], [1.05, 0]]),
			smile: curve(t, [[0, 0], [0.3, 3], [1.2, 3], [1.6, 0]]),
			glow: curve(t, [[0.2, 0], [0.5, 0.7], [1.6, 0]]),
		}),
	},
];
/** Hidden bonus: her wings beat slowly all the time and she breathes with them. */
const soaring = (s: number): Moment => {
	const wave = (s / 1.9) * TAU;
	return { beat: 9 * Math.sin(wave), rise: 11 * Math.sin(wave - 0.9), headY: -3 * Math.sin(wave - 1.3), cloth: 3 * Math.sin(wave - 1.6) };
};
export const GOD_BEATS: Beat[] = [
	{
		// Three strong wing beats that lift her tall, eyes shut.
		seconds: 2.4,
		pose: (t) => ({
			beat: curve(t, [[0, 0], [0.2, 14], [0.42, -20], [0.66, 18], [0.9, -20], [1.14, 18], [1.4, -14], [2.0, 0]]),
			rise: curve(t, [[0, 0], [0.2, -14], [0.44, 30], [0.66, 14], [0.92, 38], [1.14, 20], [1.42, 34], [2.2, 0]]),
			headY: curve(t, [[0, 0], [0.4, -5], [1.5, -5], [2.2, 0]]),
			lid: curve(t, [[0.2, 0], [0.34, 1], [1.5, 1], [1.7, 0]]),
			smile: curve(t, [[0, 0], [0.4, 3], [1.7, 3], [2.3, 0]]),
			rays: curve(t, [[0.2, 0], [0.9, 0.5], [2.3, 0]]),
			tip: curve(t, [[0, 0], [0.5, 16], [1.1, -14], [1.7, 10], [2.4, 0]]),
		}),
	},
	{
		// Raises the key and it shines like the sun.
		seconds: 2.2,
		pose: (t) => ({
			arm: curve(t, [[0, 0], [0.2, -6], [0.55, 6], [1.5, 6], [2.1, 0]]),
			reach: curve(t, [[0, 0], [0.2, -0.03], [0.55, 0.13], [1.5, 0.12], [2.1, 0]]),
			glow: curve(t, [[0.2, 0], [0.6, 1], [1.5, 0.9], [2.2, 0]]),
			rays: curve(t, [[0.3, 0], [0.7, 0.55], [1.5, 0.45], [2.2, 0]]),
			rise: curve(t, [[0, 0], [0.2, -14], [0.6, 26], [1.5, 22], [2.1, 0]]),
			lookX: curve(t, [[0.2, 0], [0.45, -14], [1.4, -14], [1.6, 0]]),
			lookY: curve(t, [[0.2, 0], [0.45, -10], [1.4, -10], [1.6, 0]]),
			smile: curve(t, [[0, 0], [0.5, 5], [1.5, 4], [2.2, 0]]),
		}),
	},
	{
		// A cool look at the player, one wink.
		seconds: 2.0,
		pose: (t) => ({
			head: curve(t, [[0, 0], [0.4, 4], [1.5, 4], [2.0, 0]]),
			headY: curve(t, [[0, 0], [0.4, 8], [1.5, 8], [2.0, 0]]),
			wink: curve(t, [[0.7, 0], [0.8, 1], [1.2, 1], [1.32, 0]]),
			smile: curve(t, [[0, 0], [0.5, 4], [1.5, 3], [2.0, 0]]),
			tail: curve(t, [[0, 0], [0.5, 8], [1.0, -4], [1.5, 6], [2.0, 0]]),
		}),
	},
];
/** What she does instead when she is evil. */
export const EVIL_BEATS: Beat[] = [
	{
		// Laughs, head back.
		seconds: 2.2,
		pose: (t) => ({
			rise: curve(t, [[0, 0], [0.3, 28], [1.7, 20], [2.2, 0]]) + laugh(t, 0.3, 1.9) * 9,
			bend: curve(t, [[0, 0], [0.4, 10], [1.7, 8], [2.2, 0]]),
			head: curve(t, [[0, 0], [0.35, -5], [1.7, -5], [2.2, 0]]),
			headY: curve(t, [[0, 0], [0.35, -8], [1.7, -6], [2.2, 0]]) + laugh(t, 0.3, 1.9) * 5,
			earL: curve(t, [[0, 0], [0.35, -9], [1.7, -9], [2.2, 0]]),
			earR: curve(t, [[0, 0], [0.35, 9], [1.7, 9], [2.2, 0]]),
			smile: curve(t, [[0, 0], [0.3, 6], [1.8, 6], [2.2, 0]]),
			lid: curve(t, [[0.1, 0], [0.3, 0.5], [1.8, 0.5], [2.0, 0]]),
			tip: curve(t, [[0, 0], [0.5, 18], [1.1, -14], [1.7, 14], [2.2, 0]]),
		}),
	},
	{
		// Twirls the key while it lights up.
		seconds: 1.8,
		pose: (t) => ({
			arm: curve(t, [[0, 0], [0.18, -7], [0.36, 5], [0.98, 3], [1.08, -5], [1.4, 0]]),
			keyY: -arc(t, 0.34, 1.02, 230),
			flip: 720 * ramp(t, 0.34, 1.02),
			glow: curve(t, [[0, 0], [0.4, 1], [1.2, 0.8], [1.8, 0]]),
			rise: curve(t, [[0, 0], [0.18, -16], [0.4, 24], [0.85, 10], [1.1, -14], [1.5, 0]]),
			hips: curve(t, [[0, 0], [0.2, 6], [0.6, -6], [1.1, 5], [1.6, 0]]),
			lookY: curve(t, [[0.28, 0], [0.5, -12], [0.8, -12], [1.02, 4], [1.2, 0]]),
			lookX: curve(t, [[0.2, 0], [0.36, -10], [1.02, -12], [1.25, 0]]),
			smile: curve(t, [[0, 0], [0.3, 4], [1.3, 3], [1.8, 0]]),
		}),
	},
	{
		// Leans in and narrows her eyes at the player.
		seconds: 2.0,
		pose: (t) => ({
			lid: curve(t, [[0.1, 0], [0.3, 0.5], [1.6, 0.5], [1.75, 0]]),
			head: curve(t, [[0, 0], [0.4, 5], [1.5, 5.5], [2.0, 0]]),
			headY: curve(t, [[0, 0], [0.4, 12], [1.5, 12], [2.0, 0]]),
			bend: curve(t, [[0, 0], [0.4, -16], [1.5, -18], [2.0, 0]]),
			lookX: curve(t, [[0.2, 0], [0.35, -14], [0.9, -14], [1.05, 0]]),
			smile: curve(t, [[0, 0], [0.4, 2], [1.6, 2], [2.0, 0]]),
			tail: curve(t, [[0, 0], [0.5, 9], [1.0, -4], [1.5, 8], [2.0, 0]]),
		}),
	},
];
const SCENE_BEATS = { nile: null, dance: DANCE_BEATS, god: GOD_BEATS, evil: EVIL_BEATS };
const IDLE_CYCLE = 4.6,
	BLINK_CYCLE = 3.1;

/** The idle at `s` seconds. A beat that would already be under way at `since` is left out. */
export function idlePose(s: number, since = -Infinity, beats = IDLE_BEATS): Pose {
	const pose = breathing(s);
	pose.lookX = glance(s, 0);
	pose.lookY = glance(s, 1);
	const n = Math.floor(s / IDLE_CYCLE),
		start = n * IDLE_CYCLE + 0.6 + chance(n, 1) * 1.4,
		beat = beats[((n % beats.length) + beats.length) % beats.length];
	if (start >= since + 0.5) addTo(pose, beat.pose(clamp(s - start, 0, beat.seconds)));
	const b = Math.floor(s / BLINK_CYCLE),
		at = b * BLINK_CYCLE + chance(b, 2) * 2.4;
	if (at >= since) pose.lid = Math.max(pose.lid, blink(s, at));
	return settleFlip(pose, s - start, beat.seconds);
}
/** Whole turns are the same picture as none, so the finished toss counts as 0 again. */
function settleFlip(pose: Pose, t: number, seconds: number) {
	if (t >= seconds) pose.flip = 0;
	return pose;
}
function addTo(pose: Pose, more: Moment) {
	for (const channel in more) pose[channel as Channel] += more[channel as Channel]!;
	return pose;
}

export type Spark = { kind: 'star' | 'dust'; at: number; count: number };
export type Reaction = Beat & {
	/** Stars pop on the key; gold dust circles up around her. */
	sparks: Spark[];
};
const star = (at: number, count = 2): Spark => ({ kind: 'star', at, count });
const dust = (at: number, count: number): Spark => ({ kind: 'dust', at, count });

/** Timings follow the designer's cue sheets, which the reaction sounds are built to (tools/build-audio.py). */
export const REACTIONS: Record<MascotReaction, Reaction> = {
	/** Tosses the key high, catches it (0.967 s) and waves it at the reels (sparkles 1.2 / 1.37 / 1.53 s). */
	spin: {
		seconds: 2.3,
		sparks: [star(0.62, 1), star(1.2), star(1.37), star(1.53, 3)],
		pose: (t) => ({
			rise: curve(t, [[0, 0], [0.16, -28], [0.36, 38], [0.75, 22], [1.05, -20], [1.28, 10], [1.65, 8], [2.1, 0]]),
			bend: curve(t, [[0, 0], [0.16, 10], [0.4, -12], [0.9, -4], [1.05, 6], [1.25, -20], [1.6, -18], [2.1, 0]]),
			hips: curve(t, [[0, 0], [0.16, -8], [0.4, 8], [1.05, -6], [1.25, 10], [1.6, 9], [2.1, 0]]),
			arm: curve(t, [[0, 0], [0.16, -8], [0.31, 5], [0.85, 2], [1.0, -4], [1.15, -9], [1.62, -9], [2.0, 0]]),
			reach: curve(t, [[0, 0], [0.16, -0.03], [0.31, 0.08], [0.6, 0], [1.1, 0], [1.25, 0.05], [1.6, 0.05], [1.95, 0]]),
			keyY: -arc(t, 0.3, 0.967, 330),
			flip: 720 * ramp(t, 0.3, 0.967) * (t < 1.02 ? 1 : 0),
			key: curve(t, [[0.95, 0], [1.03, 10], [1.2, -34], [1.285, -20], [1.37, -36], [1.45, -20], [1.53, -38], [1.65, -28], [2.0, 0]]),
			head: curve(t, [[0, 0], [0.16, 3], [0.45, -5], [0.85, -4], [1.05, 2], [1.25, -4], [1.65, -3.5], [2.1, 0]]),
			headY: curve(t, [[0, 0], [0.16, 8], [0.4, -9], [0.9, -4], [1.05, 7], [1.3, 0]]),
			earL: curve(t, [[0, 0], [0.16, -9], [0.35, 6], [1.05, -5], [1.3, 0]]),
			earR: curve(t, [[0, 0], [0.16, 9], [0.35, -6], [1.05, 5], [1.3, 0]]),
			tail: curve(t, [[0, 0], [0.2, -4], [0.5, 12], [1.0, 3], [1.4, 10], [2.2, 0]]),
			tip: curve(t, [[0, 0], [0.3, -16], [0.65, 22], [1.1, -8], [1.6, 14], [2.3, 0]]),
			smile: curve(t, [[0, 0], [0.2, 1], [0.4, 5], [0.9, 5], [1.05, 6], [1.7, 5], [2.2, 0]]),
			tongue: curve(t, [[1.6, 0], [1.78, 3], [2.0, 3], [2.2, 0]]),
			// Eyes: the board (`watching`), up with the key, and back to the board.
			lid: blink(t, 0.98),
			lookX: curve(t, [[0.3, 0], [0.42, 7], [0.85, 5], [1.0, 0]]),
			lookY: curve(t, [[0.3, 0], [0.45, -13], [0.7, -13], [0.95, 3], [1.1, 0]]),
			pupil: curve(t, [[0, 0], [0.12, 0.2], [2.0, 0.15], [2.3, 0]]),
			browY: curve(t, [[0, 0], [0.15, 3], [2.0, 2], [2.3, 0]]),
			glow: curve(t, [[0.95, 0], [1.2, 0.7], [1.6, 0.7], [1.95, 0]]),
		}),
	},
	/** Notices, stretches up with the key held high (0.55 s), wiggles and shakes it (1.03 / 1.13 / 1.23 s). */
	keys: {
		seconds: 2.4,
		sparks: [star(0.53, 3), star(1.03), star(1.13), star(1.23, 3), star(1.53, 2)],
		pose: (t) => ({
			rise: curve(t, [[0, 0], [0.1, 14], [0.28, -32], [0.52, 56], [0.85, 40], [0.98, 26], [1.3, 30], [1.42, 12], [1.6, 46], [1.9, 20], [2.3, 0]]),
			bend: curve(t, [[0, 0], [0.28, 6], [0.55, -8], [0.9, 10], [1.08, -14], [1.18, 12], [1.28, -12], [1.45, 8], [1.7, -8], [2.2, 0]]),
			hips: curve(t, [[0, 0], [0.28, -10], [0.55, 4], [0.9, -12], [1.08, 13], [1.18, -13], [1.28, 12], [1.45, -10], [1.7, 8], [2.2, 0]]),
			arm: curve(t, [[0, 0], [0.28, -8], [0.5, 3], [0.95, -1], [1.5, 3], [2.2, 0]]),
			reach: curve(t, [[0, 0], [0.28, -0.03], [0.5, 0.13], [0.9, 0.08], [1.5, 0.11], [2.1, 0]]),
			key: curve(t, [[0, 0], [0.28, -12], [0.55, 8], [0.95, 4], [1.033, 20], [1.083, -14], [1.133, 20], [1.183, -14], [1.233, 20], [1.32, 2], [1.7, 4], [2.2, 0]]),
			head: curve(t, [[0, 0], [0.12, -3], [0.3, 3], [0.6, -5], [0.95, 3], [1.13, -3], [1.33, 3], [1.52, -3], [1.8, 1], [2.3, 0]]),
			headY: curve(t, [[0, 0], [0.1, -10], [0.28, 12], [0.5, -10], [0.93, 13], [1.15, 0], [1.66, 8], [1.9, 0]]),
			earL: curve(t, [[0, 0], [0.08, 10], [0.28, -8], [0.55, -14], [0.92, 6], [1.2, 0]]),
			earR: curve(t, [[0, 0], [0.08, -10], [0.28, 8], [0.55, 14], [0.92, -6], [1.2, 0]]),
			tail: curve(t, [[0, 0], [0.3, -5], [0.6, 13], [1.0, 2], [1.35, 12], [1.7, 3], [2.4, 0]]),
			tip: curve(t, [[0, 0], [0.35, -20], [0.65, 24], [1.0, -14], [1.35, 20], [1.7, -8], [2.4, 0]]),
			smile: curve(t, [[0, 0], [0.12, 4], [0.45, 6], [1.8, 6], [2.25, 0]]),
			lid: curve(t, [[0.5, 0], [0.6, 1], [1.72, 1], [1.88, 0]]),
			pupil: curve(t, [[0, 0], [0.1, 0.4], [1.9, 0.3], [2.4, 0]]),
			browY: curve(t, [[0, 0], [0.1, 6], [1.8, 4], [2.3, 0]]),
			glow: curve(t, [[0.3, 0], [0.55, 1], [1.5, 0.8], [2.0, 0]]),
		}),
	},
	/** Nothing this time: looks at the board once more, ears and brows fall, eyes go down, a slow blink. */
	sad: {
		seconds: 2.4,
		sparks: [],
		pose: (t) => ({
			rise: curve(t, [[0, 0], [0.5, -20], [1.7, -18], [2.3, 0]]),
			bend: curve(t, [[0, 0], [0.55, 8], [1.7, 8], [2.3, 0]]),
			head: curve(t, [[0, 0], [0.55, 4.5], [1.7, 5], [2.3, 0]]),
			headY: curve(t, [[0, 0], [0.55, 13], [1.2, 15], [1.7, 13], [2.3, 0]]),
			earL: curve(t, [[0, 0], [0.45, -18], [1.75, -18], [2.2, 0]]),
			earR: curve(t, [[0, 0], [0.45, 18], [1.75, 18], [2.2, 0]]),
			arm: curve(t, [[0, 0], [0.6, -8], [1.7, -8], [2.3, 0]]),
			key: curve(t, [[0, 0], [0.6, -10], [1.7, -10], [2.3, 0]]),
			tail: curve(t, [[0, 0], [0.7, -8], [1.7, -8], [2.4, 0]]),
			tip: curve(t, [[0, 0], [0.7, 18], [1.7, 18], [2.4, 0]]),
			sad: curve(t, [[0.12, 0], [0.24, 1], [1.8, 1], [1.95, 0]]),
			brow: curve(t, [[0, 0], [0.3, 1], [1.75, 1], [2.1, 0]]),
			wet: curve(t, [[0.2, 0], [0.5, 1], [1.7, 1], [2.0, 0]]),
			pupil: curve(t, [[0, 0], [0.4, 0.34], [1.7, 0.34], [2.2, 0]]),
			lookX: curve(t, [[0, 0], [0.1, -26], [0.6, -26], [0.8, -13], [1.75, -12], [1.95, 0]]),
			lookY: curve(t, [[0, 0], [0.6, 0], [0.85, 10], [1.75, 10], [1.95, 0]]),
			lid: curve(t, [[1.2, 0], [1.3, 1], [1.45, 1], [1.6, 0], [1.88, 0], [1.94, 1], [2.0, 1], [2.1, 0]]),
		}),
	},
	/** Hopes, sees nothing came, sinks with drooping ears, looks up with wet eyes, sighs, then shakes it off. */
	loss: {
		seconds: 3.6,
		sparks: [],
		pose: (t) => ({
			rise: curve(t, [[0, 0], [0.5, 24], [1.0, 26], [1.5, -26], [1.9, -24], [2.15, -10], [2.6, -32], [2.95, -28], [3.2, 12], [3.5, 0]]),
			bend: curve(t, [[0, 0], [0.5, -8], [1.0, -8], [1.6, 14], [2.9, 16], [3.05, -8], [3.17, 8], [3.29, -5], [3.5, 0]]),
			hips: curve(t, [[1.0, 0], [1.6, -7], [2.9, -7], [3.05, 8], [3.17, -8], [3.29, 5], [3.5, 0]]),
			head: curve(t, [[0, 0], [0.45, -3], [1.0, -3], [1.45, 5], [2.9, 5.5], [3.05, -5], [3.17, 5], [3.29, -4], [3.42, 0]]),
			headY: curve(t, [[0, 0], [0.45, -10], [1.0, -11], [1.5, 17], [2.1, 11], [2.6, 20], [2.95, 18], [3.2, -4], [3.5, 0]]),
			earL: curve(t, [[0, 0], [0.4, 8], [1.0, 8], [1.5, -22], [2.95, -24], [3.15, 4], [3.4, 0]]),
			earR: curve(t, [[0, 0], [0.4, -8], [1.0, -8], [1.5, 22], [2.95, 24], [3.15, -4], [3.4, 0]]),
			arm: curve(t, [[0, 0], [0.45, 2], [1.0, 2], [1.55, -10], [2.95, -10], [3.4, 0]]),
			key: curve(t, [[0, 0], [1.0, 3], [1.4, -20], [1.7, -12], [2.95, -15], [3.4, 0]]),
			tail: curve(t, [[0, 0], [0.5, 5], [1.5, -9], [2.95, -9], [3.5, 0]]),
			tip: curve(t, [[0, 0], [0.5, 8], [1.6, 26], [2.95, 24], [3.5, 0]]),
			smile: curve(t, [[0, 0], [0.4, 2], [1.0, 2], [1.2, 0]]),
			sad: curve(t, [[1.0, 0], [1.12, 1], [3.0, 1], [3.1, 0]]),
			// Never the half-closed lid: it slants like a scowl.
			lid: curve(t, [[1.0, 0], [1.08, 1], [1.16, 1], [1.28, 0], [2.42, 0], [2.52, 1], [2.72, 1], [2.86, 0], [2.95, 0], [3.03, 1], [3.24, 1], [3.36, 0]]),
			brow: curve(t, [[0.95, 0], [1.25, 1], [2.95, 1], [3.2, 0]]),
			browY: curve(t, [[0, 0], [0.35, 6], [0.9, 6], [1.2, 0]]),
			wet: curve(t, [[1.15, 0], [1.5, 1], [2.95, 1], [3.1, 0]]),
			pupil: curve(t, [[0, 0], [0.35, 0.3], [0.95, 0.3], [1.1, -0.1], [1.5, 0.38], [2.95, 0.38], [3.3, 0]]),
			lookX: curve(t, [[0, 0], [0.12, -26], [1.1, -26], [1.3, -13], [1.8, -13], [1.95, -2], [2.9, -2], [3.1, 0]]),
			lookY: curve(t, [[0, 0], [1.1, 0], [1.3, 11], [1.8, 11], [1.95, -4], [2.4, -4], [2.9, 0]]),
		}),
	},
	/**
	 * A queen's win: gathers herself, rises tall as gold wings open behind her in the sun's rays, throws the
	 * key spinning, sways with two slow wing beats in circling gold dust, and folds them away with a wink.
	 */
	bigwin: {
		seconds: 3.6,
		sparks: [dust(0.35, 14), star(0.62, 3), dust(0.9, 12), star(1.2, 1), dust(1.5, 12), star(1.82, 3), star(2.15), star(2.5)],
		pose: (t) => ({
			rise: curve(t, [[0, 0], [0.28, -32], [0.62, 56], [1.0, 40], [1.14, 24], [1.4, 50], [1.86, 26], [2.1, 44], [2.75, 34], [3.4, 0]]),
			bend: curve(t, [[0, 0], [0.28, 8], [0.62, -6], [1.12, 10], [1.5, -10], [1.95, 22], [2.45, -22], [2.95, 8], [3.5, 0]]),
			hips: curve(t, [[0, 0], [0.28, -8], [0.62, 4], [1.95, -14], [2.45, 14], [2.95, -5], [3.5, 0]]),
			arm: curve(t, [[0, 0], [0.28, -9], [0.62, 5], [1.0, 3], [1.14, -5], [1.28, 6], [1.8, -3], [2.0, 5], [2.7, 4], [3.3, 0]]),
			reach: curve(t, [[0, 0], [0.28, -0.04], [0.62, 0.12], [1.0, 0.08], [1.14, 0.02], [1.28, 0.13], [1.82, 0.03], [2.05, 0.12], [2.7, 0.1], [3.3, 0]]),
			keyY: -arc(t, 1.22, 1.84, 330),
			flip: 720 * ramp(t, 1.22, 1.84) * (t < 1.9 ? 1 : 0),
			key: curve(t, [[0, 0], [0.28, -14], [0.62, 6], [1.14, -4], [1.84, 0], [1.95, 12], [2.2, -10], [2.5, 10], [2.8, -4], [3.2, 0]]),
			head: curve(t, [[0, 0], [0.28, 4], [0.62, -5], [1.05, -3], [1.45, -5], [1.86, 3], [2.05, 4.5], [2.5, -4.5], [2.95, 2], [3.5, 0]]),
			headY: curve(t, [[0, 0], [0.28, 14], [0.6, -9], [1.1, -4], [1.4, -9], [1.86, 8], [2.1, -4], [2.8, -3], [3.4, 0]]),
			earL: curve(t, [[0, 0], [0.28, -9], [0.65, 8], [1.86, -5], [2.2, 4], [3.2, 0]]),
			earR: curve(t, [[0, 0], [0.28, 9], [0.65, -8], [1.86, 5], [2.2, -4], [3.2, 0]]),
			tail: curve(t, [[0, 0], [0.28, -6], [0.7, 13], [1.2, 5], [1.9, 14], [2.4, 2], [2.9, 9], [3.6, 0]]),
			tip: curve(t, [[0, 0], [0.3, -20], [0.75, 24], [1.35, -14], [1.95, 22], [2.45, -18], [2.95, 12], [3.6, 0]]),
			cloth: curve(t, [[0, 0], [0.3, 6], [0.65, -8], [1.0, 3], [2.0, -8], [2.5, 8], [3.0, 0]]),
			smile: curve(t, [[0, 0], [0.4, 4], [0.65, 6], [2.0, 6], [2.5, 4], [3.3, 0]]),
			lid: curve(t, [[0.12, 0], [0.24, 1], [0.6, 1], [0.78, 0], [1.9, 0], [2.02, 1], [2.45, 1], [2.6, 0]]),
			wink: curve(t, [[2.74, 0], [2.82, 1], [3.12, 1], [3.24, 0]]),
			pupil: curve(t, [[0, 0], [0.7, 0.3], [3.0, 0.25], [3.5, 0]]),
			lookX: curve(t, [[1.1, 0], [1.25, -9], [1.8, -10], [1.95, 0]]),
			lookY: curve(t, [[1.1, 0], [1.3, -13], [1.65, -13], [1.85, 0]]),
			glow: curve(t, [[0.3, 0], [0.65, 1], [2.6, 0.9], [3.2, 0]]),
			wings: curve(t, [[0.3, 0], [0.62, 1.12], [0.85, 0.97], [1.05, 1], [2.75, 1], [3.15, 0]]),
			beat: curve(t, [[0, 0], [0.3, -14], [0.65, 9], [0.95, 0], [1.2, -9], [1.5, 9], [1.95, -9], [2.35, 8], [2.75, -4], [3.15, -20], [3.5, 0]]),
			rays: curve(t, [[0.32, 0], [0.75, 1], [2.5, 0.9], [3.3, 0]]),
		}),
	},
};

/**
 * Other ways to play the same reaction, so no two wins or losses in a row look alike (user 2026-12-23): same
 * length, sounds and big movement, but her own mood in the eyes, ears, head, body and key. Each returns the
 * channels it does differently; the first is the reaction as written above.
 */
type Variant = (t: number, base: Moment) => Moment;
const asWritten: Variant = () => ({});
export const VARIANTS: Record<MascotReaction, readonly Variant[]> = {
	bigwin: [
		asWritten,
		// Laughs out loud: head back, eyes squeezed shut, shoulders and wings shaking.
		(t, p) => {
			const ha = laugh(t, 0.8, 2.5);
			return {
				keyY: 0,
				flip: 0,
				rise: curve(t, [[0, 0], [0.28, -32], [0.62, 54], [1.0, 42], [2.4, 36], [2.75, 32], [3.4, 0]]) + 8 * ha,
				bend: curve(t, [[0, 0], [0.28, 8], [0.7, -13], [2.4, -15], [2.95, 9], [3.5, 0]]),
				hips: curve(t, [[0, 0], [0.28, -8], [0.7, 8], [2.4, 9], [2.95, -5], [3.5, 0]]),
				arm: curve(t, [[0, 0], [0.28, -9], [0.62, 6], [2.5, 5], [3.3, 0]]),
				key: curve(t, [[0, 0], [0.28, -14], [0.62, 8], [2.5, 6], [3.2, 0]]) + 9 * ha,
				head: curve(t, [[0, 0], [0.28, 4], [0.75, -5], [2.4, -4.5], [2.9, 3], [3.5, 0]]) + ha,
				headY: curve(t, [[0, 0], [0.28, 14], [0.7, -5], [2.4, -4], [2.9, 5], [3.4, 0]]) + 4 * ha,
				earL: curve(t, [[0, 0], [0.28, -9], [0.8, -13], [2.4, -13], [2.8, 5], [3.2, 0]]),
				earR: curve(t, [[0, 0], [0.28, 9], [0.8, 13], [2.4, 13], [2.8, -5], [3.2, 0]]),
				smile: curve(t, [[0, 0], [0.4, 4], [0.65, 6], [2.5, 6], [3.3, 0]]),
				tongue: 0,
				wink: 0,
				lid: curve(t, [[0.68, 0], [0.8, 1], [2.4, 1], [2.52, 0]]),
				// Happy brows, not her cool frown.
				brow: curve(t, [[0.55, 0], [0.8, 0.65], [2.4, 0.65], [2.7, 0]]),
				browY: curve(t, [[0.4, 0], [0.8, 6], [2.5, 5], [3.2, 0]]),
				lookX: 0,
				lookY: 0,
				beat: p.beat! * 0.5 + 6 * ha,
			};
		},
		// Every inch a queen: chin up, half-closed eyes, looks slowly from the board to the player and winks.
		(t) => ({
			keyY: 0,
			flip: 0,
			rise: curve(t, [[0, 0], [0.28, -32], [0.75, 57], [1.6, 48], [2.7, 54], [3.4, 0]]),
			bend: curve(t, [[0, 0], [0.28, 8], [0.75, -4], [1.4, -15], [1.7, -15], [2.35, 13], [2.7, 12], [3.5, 0]]),
			hips: curve(t, [[0, 0], [0.28, -8], [0.75, 3], [1.5, 10], [2.4, -10], [3.4, 0]]),
			arm: curve(t, [[0, 0], [0.28, -9], [0.75, 6], [2.7, 6], [3.3, 0]]),
			reach: curve(t, [[0, 0], [0.28, -0.04], [0.75, 0.13], [2.7, 0.12], [3.3, 0]]),
			key: curve(t, [[0, 0], [0.28, -14], [0.75, 4], [1.5, -14], [2.4, 14], [3.2, 0]]),
			head: curve(t, [[0, 0], [0.28, 4], [0.75, 0], [1.35, -5.5], [1.7, -5.5], [2.3, 5.5], [2.75, 5], [3.4, 0]]),
			headY: curve(t, [[0, 0], [0.28, 14], [0.75, -9], [2.75, -9], [3.4, 0]]),
			smile: curve(t, [[0, 0], [0.5, 1], [1.9, 2], [2.3, 3], [2.8, 3], [3.3, 0]]),
			tongue: 0,
			lid: curve(t, [[0.5, 0], [0.75, 0.5], [2.15, 0.5], [2.25, 0], [2.9, 0]]),
			wink: curve(t, [[2.32, 0], [2.4, 1], [2.72, 1], [2.82, 0]]),
			lookX: curve(t, [[0.9, 0], [1.3, -22], [1.75, -22], [2.2, 3], [2.8, 0]]),
			lookY: 0,
			pupil: curve(t, [[0.4, 0], [0.8, -0.2], [2.6, -0.15], [3.2, 0]]),
			browY: curve(t, [[0.4, 0], [0.8, 4], [2.2, 3], [2.4, 6], [2.8, 4], [3.3, 0]]),
			beat: curve(t, [[0, 0], [0.3, -14], [0.75, 13], [1.5, -13], [2.3, 13], [3.1, -20], [3.5, 0]]),
		}),
		// Cannot believe it: huge shining eyes, ears up, throws the key twice and licks her lips.
		(t) => ({
			keyY: -arc(t, 0.8, 1.26, 170) - arc(t, 1.7, 2.3, 300),
			flip: t < 1.5 ? 360 * ramp(t, 0.8, 1.26) * (t < 1.3 ? 1 : 0) : 720 * ramp(t, 1.7, 2.3) * (t < 2.36 ? 1 : 0),
			hips: curve(t, [[0, 0], [0.28, -8], [0.62, 4], [1.36, -13], [1.56, 13], [1.7, -4], [2.42, -14], [2.6, 14], [2.8, -11], [3.2, 0]]),
			bend: curve(t, [[0, 0], [0.28, 8], [0.62, -6], [0.95, -9], [1.36, 14], [1.56, -12], [2.0, -8], [2.42, 15], [2.6, -14], [2.8, 10], [3.3, 0]]),
			arm: curve(t, [[0, 0], [0.28, -9], [0.62, 4], [0.76, -5], [0.88, 6], [1.26, -5], [1.5, 3], [1.66, -7], [1.78, 6], [2.3, -6], [2.5, 4], [3.3, 0]]),
			head: curve(t, [[0, 0], [0.28, 4], [0.65, -2], [1.0, -4], [1.36, 4], [1.56, -4], [2.0, -5], [2.42, 5], [2.62, -4], [3.2, 0]]),
			earL: curve(t, [[0, 0], [0.2, 11], [1.3, 9], [1.4, -4], [1.52, 11], [2.35, 9], [2.45, -5], [2.6, 10], [3.3, 0]]),
			earR: curve(t, [[0, 0], [0.2, -11], [1.3, -9], [1.44, 4], [1.56, -11], [2.35, -9], [2.5, 5], [2.65, -10], [3.3, 0]]),
			smile: curve(t, [[0, 0], [0.3, 5], [0.7, 6], [2.35, 6], [2.5, 3], [3.0, 3], [3.4, 0]]),
			tongue: curve(t, [[2.45, 0], [2.6, 3], [3.0, 3], [3.2, 0]]),
			lick: curve(t, [[2.55, 0], [2.65, -1], [2.78, -1], [2.88, 1], [3.0, 1], [3.15, 0]]),
			lid: blink(t, 1.32) + blink(t, 1.52),
			wink: 0,
			wet: curve(t, [[0.3, 0], [0.6, 1], [2.9, 1], [3.2, 0]]),
			pupil: curve(t, [[0, 0], [0.25, 0.4], [3.0, 0.4], [3.4, 0]]),
			browY: curve(t, [[0, 0], [0.25, 6], [2.8, 6], [3.3, 0]]),
			lookX: curve(t, [[0.75, 0], [0.9, -9], [1.2, -10], [1.34, 0], [1.68, 0], [1.85, -9], [2.25, -10], [2.4, 0]]),
			lookY: curve(t, [[0.75, 0], [0.92, -12], [1.1, -12], [1.3, 2], [1.45, 0], [1.68, 0], [1.85, -13], [2.1, -13], [2.34, 2], [2.5, 0]]),
		}),
	],
	sad: [
		asWritten,
		// Turns her head away with shut eyes and sighs; only one ear hangs.
		(t) => ({
			rise: curve(t, [[0, 0], [0.45, 16], [0.75, 18], [1.15, -28], [1.7, -22], [2.3, 0]]),
			bend: curve(t, [[0, 0], [0.55, -9], [1.7, -11], [2.3, 0]]),
			head: curve(t, [[0, 0], [0.45, -5], [1.75, -5.5], [2.3, 0]]),
			headY: curve(t, [[0, 0], [0.45, -4], [0.75, -5], [1.15, 17], [1.75, 13], [2.3, 0]]),
			earL: curve(t, [[0, 0], [0.45, -18], [1.75, -18], [2.2, 0]]),
			earR: curve(t, [[0, 0], [0.45, -4], [1.0, 9], [1.75, 9], [2.2, 0]]),
			lookX: curve(t, [[0, 0], [0.1, -26], [0.32, -26], [0.5, 8], [1.75, 8], [2.0, 0]]),
			lookY: curve(t, [[0.3, 0], [0.5, 6], [1.75, 8], [2.0, 0]]),
			lid: curve(t, [[0.5, 0], [0.62, 1], [1.5, 1], [1.62, 0]]),
			tail: curve(t, [[0, 0], [0.6, 7], [1.1, -8], [1.7, -8], [2.4, 0]]),
		}),
		// Looks at the key as if it had let her down, and slowly shakes her head.
		(t) => ({
			head: curve(t, [[0, 0], [0.4, -4], [0.7, -4], [0.95, 4.5], [1.2, -4], [1.45, 4], [1.7, -1], [2.3, 0]]),
			headY: curve(t, [[0, 0], [0.5, 5], [1.7, 9], [2.3, 0]]),
			bend: curve(t, [[0, 0], [0.45, -7], [1.7, -5], [2.3, 0]]),
			arm: curve(t, [[0, 0], [0.4, 5], [0.9, 4], [1.6, -9], [1.8, -9], [2.3, 0]]),
			key: curve(t, [[0, 0], [0.4, 9], [0.9, 8], [1.6, -24], [1.8, -22], [2.3, 0]]),
			lookX: curve(t, [[0, 0], [0.12, -24], [1.55, -22], [1.7, -8], [1.95, 0]]),
			lookY: curve(t, [[0, 0], [0.3, -9], [0.9, -8], [1.55, 8], [1.75, 8], [1.95, 0]]),
			lid: blink(t, 0.72) + blink(t, 1.72),
		}),
		// Looks up at the player with the biggest wet eyes she has, head on one side, and sniffs twice.
		(t) => {
			const sniff = curve(t, [[0.75, 0], [0.82, 1], [0.95, 0], [1.2, 0], [1.27, 1], [1.4, 0]]);
			return {
				rise: curve(t, [[0, 0], [0.5, -30], [1.7, -28], [2.3, 0]]) + 9 * sniff,
				bend: curve(t, [[0, 0], [0.55, 14], [1.7, 14], [2.3, 0]]),
				hips: curve(t, [[0, 0], [0.55, -9], [1.7, -9], [2.3, 0]]),
				head: curve(t, [[0, 0], [0.5, 6], [1.75, 6], [2.3, 0]]),
				headY: curve(t, [[0, 0], [0.5, 9], [1.7, 9], [2.3, 0]]) - 6 * sniff,
				earL: curve(t, [[0, 0], [0.45, -13], [1.75, -13], [2.2, 0]]) + 5 * sniff,
				earR: curve(t, [[0, 0], [0.45, 13], [1.75, 13], [2.2, 0]]) - 5 * sniff,
				lookX: curve(t, [[0, 0], [0.1, -26], [0.35, -26], [0.52, 0]]),
				lookY: curve(t, [[0.35, 0], [0.55, -6], [1.75, -6], [2.0, 0]]),
				pupil: curve(t, [[0, 0], [0.5, 0.4], [1.75, 0.4], [2.2, 0]]),
				lid: blink(t, 1.55),
				tip: curve(t, [[0, 0], [0.6, 22], [1.7, 24], [2.4, 0]]),
			};
		},
	],
	loss: [
		asWritten,
		// Shuts her eyes for a deep breath, lets it all out, and gives a little shrug of a smile.
		(t) => ({
			rise: curve(t, [[0, 0], [0.4, 18], [0.95, 20], [1.25, 8], [1.75, 44], [2.0, 44], [2.6, -32], [2.95, -26], [3.2, 10], [3.5, 0]]),
			bend: curve(t, [[0, 0], [0.5, 7], [1.0, 7], [1.75, -5], [2.6, 14], [2.95, 13], [3.2, -6], [3.5, 0]]),
			hips: curve(t, [[1.0, 0], [2.6, -8], [2.95, -8], [3.2, 5], [3.5, 0]]),
			head: curve(t, [[0, 0], [0.45, 3], [1.0, 3], [1.75, -4], [2.0, -4], [2.6, 5.5], [2.95, 5], [3.2, -4], [3.5, 0]]),
			headY: curve(t, [[0, 0], [0.45, -8], [1.0, -8], [1.25, 6], [1.75, -8], [2.0, -8], [2.6, 20], [2.95, 17], [3.2, -3], [3.5, 0]]),
			lid: curve(t, [[1.0, 0], [1.1, 1], [2.62, 1], [2.75, 0], [3.0, 0], [3.06, 1], [3.14, 1], [3.24, 0]]),
			lookY: curve(t, [[0, 0], [2.6, 0], [2.75, 6], [2.95, 6], [3.1, 0]]),
			smile: curve(t, [[0, 0], [0.4, 2], [1.0, 2], [1.2, 0], [3.06, 0], [3.2, 2], [3.4, 0]]),
		}),
		// Tips the key over, watches it hang, peeks up at the player and pulls herself together.
		(t) => ({
			bend: curve(t, [[0, 0], [0.5, -8], [1.0, -8], [1.6, -13], [2.1, -12], [2.5, 6], [2.95, 5], [3.2, -4], [3.5, 0]]),
			hips: curve(t, [[1.0, 0], [1.6, 8], [2.1, 8], [2.6, -4], [3.5, 0]]),
			head: curve(t, [[0, 0], [0.45, -3], [1.0, -3], [1.5, -5.5], [2.1, -5], [2.45, 4], [2.95, 5], [3.15, -2], [3.5, 0]]),
			arm: curve(t, [[0, 0], [0.45, 4], [1.0, 4], [1.5, -10], [2.95, -9], [3.4, 0]]),
			key: curve(t, [[0, 0], [1.0, 6], [1.4, -46], [1.55, -32], [1.72, -42], [1.9, -36], [2.6, -38], [3.0, -30], [3.4, 0]]),
			earL: curve(t, [[0, 0], [0.4, 8], [1.0, 8], [1.5, -18], [2.3, -18], [2.45, -6], [2.95, -10], [3.2, 5], [3.4, 0]]),
			earR: curve(t, [[0, 0], [0.4, -8], [1.0, -8], [1.5, 18], [2.95, 18], [3.2, -5], [3.4, 0]]),
			lookX: curve(t, [[0, 0], [0.12, -26], [2.2, -24], [2.4, 0]]),
			lookY: curve(t, [[0, 0], [1.1, 0], [1.35, 11], [2.2, 11], [2.42, -5], [2.9, -4], [3.1, 0]]),
			lid: blink(t, 1.02) + blink(t, 2.24) + blink(t, 3.0),
		}),
	],
	keys: [
		asWritten,
		// Eyes wide open this time: stares from the Keys to the player.
		(t) => ({
			lid: blink(t, 0.62) + blink(t, 1.5),
			wet: curve(t, [[0.3, 0], [0.55, 1], [1.9, 1], [2.2, 0]]),
			pupil: curve(t, [[0, 0], [0.1, 0.4], [2.0, 0.4], [2.4, 0]]),
			lookX: curve(t, [[0.05, 0], [0.18, -24], [0.62, -24], [0.76, 0]]),
			head: curve(t, [[0, 0], [0.12, 4], [0.3, -3], [0.6, 5], [0.95, -4], [1.13, 4], [1.33, -4], [1.52, 4], [1.8, -1], [2.3, 0]]),
			earL: curve(t, [[0, 0], [0.08, 10], [1.6, 9], [1.7, -6], [1.82, 8], [2.2, 0]]),
			earR: curve(t, [[0, 0], [0.08, -10], [1.6, -9], [1.74, 6], [1.86, -8], [2.2, 0]]),
		}),
	],
	spin: [
		asWritten,
		// Winks at the player after the catch.
		(t) => ({
			lid: 0,
			wink: curve(t, [[1.25, 0], [1.32, 1], [1.72, 1], [1.82, 0]]),
			tongue: 0,
			head: curve(t, [[0, 0], [0.16, -3], [0.45, -5], [0.85, -4], [1.05, 2], [1.25, 5], [1.7, 5], [2.1, 0]]),
			browY: curve(t, [[0, 0], [0.15, 3], [1.2, 3], [1.35, 6], [1.8, 4], [2.3, 0]]),
		}),
		// Does not even look at the key: catches it with shut eyes and is pleased with herself.
		(t) => ({
			lid: curve(t, [[0.3, 0], [0.42, 1], [1.08, 1], [1.2, 0]]),
			tongue: 0,
			lookX: 0,
			lookY: 0,
			head: curve(t, [[0, 0], [0.16, 3], [0.45, 4.5], [0.95, 4.5], [1.05, 1], [1.3, -4], [1.65, -3.5], [2.1, 0]]),
			smile: curve(t, [[0, 0], [0.3, 2], [1.0, 2], [1.12, 6], [1.7, 5], [2.2, 0]]),
			earR: curve(t, [[0, 0], [0.16, 9], [0.35, -6], [1.05, 5], [1.25, -8], [1.36, 4], [1.48, 0]]),
		}),
	],
};
/** `name` at `t` seconds, played the way of its variant. */
export function reactionPose(name: MascotReaction, variant: number, t: number): Moment {
	const base = REACTIONS[name].pose(t);
	return { ...base, ...VARIANTS[name][variant](t, base) };
}

/**
 * Jumps on the splash, on top of whatever she is doing. The canvas makes the arc (entryMotion.ts, same
 * times); this is the cat in it: paws hang and trail in the air, legs take the landing.
 */
export const ACTS = {
	/**
	 * Hidden bonus: gathers herself, flies out over the reels as wings and sun open behind her, and glides
	 * back to her place. The flight itself is the canvas moving (SefiRig.svelte, GOD_FLIGHT).
	 */
	god: {
		seconds: 3.6,
		pose: (t: number): Moment => ({
			air: curve(t, [[0.34, 0], [0.46, 1], [2.86, 1], [2.96, 0]]),
			god: curve(t, [[0, -1], [0.34, -1], [0.75, 0.13], [1.0, 0]]),
			beat: curve(t, [[0.3, 0], [0.5, -16], [0.75, 20], [1.05, -14], [1.35, 15], [1.7, -10], [2.1, 14], [2.4, -14], [2.65, 16], [2.9, -10], [3.4, 0]]),
			rise: curve(t, [[0, 0], [0.24, -34], [0.32, -34], [0.55, 58], [0.9, 40], [1.4, 50], [2.0, 40], [2.7, 48], [3.0, -34], [3.3, 8], [3.6, 0]]),
			hips: curve(t, [[0, 0], [0.12, -12], [0.24, 12], [0.4, 0], [1.0, 8], [1.6, -8], [2.2, 7], [2.8, 0]]),
			leg: curve(t, [[0.32, 0], [0.55, 14], [0.95, -4], [1.4, 9], [1.9, -5], [2.4, 11], [2.8, -5], [2.95, 0]]),
			pawL: curve(t, [[0.32, 0], [0.5, -36], [0.95, -20], [1.4, -34], [1.9, -20], [2.5, -34], [2.95, 0]]),
			pawR: curve(t, [[0.34, 0], [0.56, -34], [1.05, -22], [1.5, -34], [2.0, -20], [2.6, -30], [2.95, 0]]),
			arm: curve(t, [[0, 0], [0.26, -9], [0.55, 6], [2.6, 4], [3.0, -8], [3.5, 0]]),
			reach: curve(t, [[0, 0], [0.26, -0.04], [0.55, 0.13], [2.6, 0.08], [3.0, -0.03], [3.5, 0]]),
			head: curve(t, [[0, 0], [0.26, 4], [0.6, -5], [1.4, 3], [2.2, -3], [3.0, 3], [3.6, 0]]),
			headY: curve(t, [[0, 0], [0.26, 16], [0.55, -9], [2.7, -6], [3.0, 17], [3.3, -2], [3.6, 0]]),
			earL: curve(t, [[0, 0], [0.26, -12], [0.55, 9], [2.6, 6], [3.0, -13], [3.4, 0]]),
			earR: curve(t, [[0, 0], [0.26, 12], [0.55, -9], [2.6, -6], [3.0, 13], [3.4, 0]]),
			tip: curve(t, [[0, 0], [0.26, -18], [0.6, 25], [1.2, -18], [1.9, 18], [2.6, -20], [3.0, 20], [3.6, 0]]),
			cloth: curve(t, [[0, 0], [0.55, 9], [1.2, -7], [1.9, 7], [2.7, -8], [3.05, 8], [3.6, 0]]),
			smile: curve(t, [[0.1, 0], [0.55, 6], [2.9, 6], [3.5, 0]]),
			lid: curve(t, [[0.12, 0], [0.24, 1], [0.44, 1], [0.6, 0], [2.92, 0], [3.0, 1], [3.1, 1], [3.24, 0]]),
			glow: curve(t, [[0.05, 0], [0.4, 1], [2.6, 0.8], [3.4, 0]]),
			rays: curve(t, [[0.3, 0], [0.7, 0.6], [2.4, 0.5], [3.2, 0]]),
		}),
	},
	/** The same on a phone, where she has no room to fly: the wings and the sun open where she sits. */
	bless: {
		seconds: 1.8,
		pose: (t: number): Moment => ({
			god: curve(t, [[0, -1], [0.25, -1], [0.65, 0.13], [0.9, 0]]),
			beat: curve(t, [[0.25, 0], [0.4, -14], [0.65, 16], [0.95, -8], [1.5, 0]]),
			rise: curve(t, [[0, 0], [0.22, -30], [0.55, 46], [1.0, 14], [1.7, 0]]),
			headY: curve(t, [[0, 0], [0.24, 14], [0.55, -9], [1.6, 0]]),
			smile: curve(t, [[0.1, 0], [0.5, 6], [1.2, 5], [1.8, 0]]),
			glow: curve(t, [[0.1, 0], [0.5, 1], [1.8, 0]]),
			rays: curve(t, [[0.2, 0], [0.6, 0.6], [1.8, 0]]),
		}),
	},
	/** The Normal bonus card is gone: she ducks, springs up with the key alight and starts to dance. */
	dance: {
		seconds: 1.5,
		pose: (t: number): Moment => ({
			rise: curve(t, [[0, 0], [0.2, -26], [0.46, 40], [0.8, 10], [1.4, 0]]),
			arm: curve(t, [[0, 0], [0.2, -8], [0.46, 5], [1.0, 3], [1.4, 0]]),
			reach: curve(t, [[0, 0], [0.2, -0.04], [0.46, 0.13], [1.0, 0.04], [1.4, 0]]),
			headY: curve(t, [[0, 0], [0.22, 12], [0.5, -8], [1.4, 0]]),
			smile: curve(t, [[0.1, 0], [0.4, 6], [1.0, 5], [1.5, 0]]),
			glow: curve(t, [[0.15, 0], [0.46, 1], [1.5, 0]]),
			rays: curve(t, [[0.15, 0], [0.5, 0.55], [1.5, 0]]),
		}),
	},
	/** DEGEN switched on: purple smoke swallows her, and up rises her evil self, laughing. */
	evil: {
		seconds: 2.6,
		pose: (t: number): Moment => ({
			flash: curve(t, [[0, 0], [0.16, 1], [0.26, 1], [0.85, 0]]),
			evil: curve(t, [[0, -1], [0.18, -1], [0.3, 0]]),
			rise: curve(t, [[0, 0], [0.18, -34], [0.55, 40], [0.8, 26], [2.5, 0]]) + laugh(t, 0.8, 2.2) * 9,
			arm: curve(t, [[0, 0], [0.18, -9], [0.55, 5], [2.0, 2], [2.5, 0]]),
			reach: curve(t, [[0, 0], [0.18, -0.04], [0.55, 0.12], [2.0, 0.05], [2.5, 0]]),
			head: curve(t, [[0, 0], [0.2, 4], [0.6, -5], [2.0, -4], [2.5, 0]]),
			headY: curve(t, [[0, 0], [0.2, 12], [0.55, -9], [2.0, -6], [2.5, 0]]) + laugh(t, 0.8, 2.2) * 5,
			tip: curve(t, [[0.2, 0], [0.6, 22], [1.2, -14], [1.8, 14], [2.5, 0]]),
			smile: curve(t, [[0, 0], [0.18, 2], [0.6, 6], [2.0, 6], [2.5, 0]]),
			lid: curve(t, [[0.5, 0], [0.7, 0.5], [2.1, 0.5], [2.3, 0]]),
			glow: curve(t, [[0.2, 0], [0.5, 1], [2.0, 0.6], [2.5, 0]]),
		}),
	},
	/**
	 * Out of the Super bonus intro, whose last frame is her without a key: water bursts up over it, and as
	 * it falls she is there, key back in her paw, shaking off the drops. The video hides at COVERED.
	 */
	nile: {
		seconds: 2.2,
		pose: (t: number): Moment => ({
			flash: curve(t, [[0, 0], [0.16, 1], [0.26, 1], [0.85, 0]]),
			away: t < 0.18 ? 1 : 0,
			nile: curve(t, [[0, -1], [0.18, -1], [1.0, 0]]),
			rise: curve(t, [[0.18, -30], [0.5, 46], [0.95, 20], [1.4, 24], [2.1, 0]]),
			reach: curve(t, [[0.18, -0.04], [0.5, 0.12], [1.0, 0.04], [2.0, 0]]),
			arm: curve(t, [[0.18, -9], [0.5, 5], [1.0, 0], [2.0, 0]]),
			head: curve(t, [[0.2, 0], [0.5, -5], [0.95, 5], [1.08, -5], [1.21, 5], [1.34, -4], [1.5, 0]]),
			headY: curve(t, [[0.2, 8], [0.5, -9], [1.0, 4], [1.5, 0]]),
			cloth: curve(t, [[0.8, 0], [0.98, 11], [1.11, -11], [1.24, 10], [1.4, -6], [1.7, 0]]),
			earL: curve(t, [[0.8, 0], [0.98, -9], [1.11, 8], [1.24, -8], [1.5, 0]]),
			earR: curve(t, [[0.8, 0], [0.98, 9], [1.11, -8], [1.24, 8], [1.5, 0]]),
			tip: curve(t, [[0.2, 0], [0.6, 22], [1.1, -16], [1.6, 12], [2.2, 0]]),
			smile: curve(t, [[0.18, 2], [0.5, 6], [1.6, 4], [2.1, 0]]),
			lid: curve(t, [[0.8, 0], [0.9, 1], [1.4, 1], [1.52, 0]]),
			glow: curve(t, [[0.2, 0], [0.5, 1], [1.5, 0.6], [2.1, 0]]),
		}),
	},
	/** Falls in with the gates, lands at 0.56 s, springs up once from 0.74 to 1.2 s. */
	drop: {
		seconds: 1.9,
		pose: (t: number): Moment => ({
			air: curve(t, [[0.5, 1], [0.58, 0], [0.74, 0], [0.82, 1], [1.12, 1], [1.21, 0]]),
			rise: curve(t, [[0, 44], [0.5, 54], [0.66, -34], [0.72, -30], [0.86, 50], [1.05, 26], [1.18, 34], [1.3, -24], [1.55, 5], [1.85, 0]]),
			hips: curve(t, [[0, -6], [0.3, 8], [0.56, 0], [0.68, 6], [0.95, -6], [1.3, 5], [1.7, 0]]),
			leg: curve(t, [[0, 10], [0.25, -8], [0.44, 11], [0.56, 0], [0.74, 0], [0.92, 13], [1.08, -7], [1.2, 0]]),
			pawL: curve(t, [[0, -34], [0.2, -18], [0.4, -34], [0.56, 0], [0.74, 0], [0.9, -36], [1.06, -20], [1.2, 0]]),
			pawR: curve(t, [[0, -18], [0.2, -34], [0.42, -22], [0.56, 0], [0.76, 0], [0.94, -34], [1.08, -16], [1.2, 0]]),
			arm: curve(t, [[0, 6], [0.5, 6], [0.66, -9], [0.9, 6], [1.3, -5], [1.7, 0]]),
			reach: curve(t, [[0, 0.1], [0.5, 0.1], [0.66, -0.03], [0.9, 0.09], [1.3, -0.02], [1.7, 0]]),
			head: curve(t, [[0, -4], [0.5, -3], [0.68, 4], [0.95, -4], [1.32, 3], [1.8, 0]]),
			headY: curve(t, [[0, -8], [0.52, -8], [0.69, 17], [0.9, -8], [1.32, 11], [1.7, 0]]),
			earL: curve(t, [[0, 11], [0.52, 11], [0.68, -14], [0.9, 8], [1.1, 9], [1.32, -9], [1.6, 0]]),
			earR: curve(t, [[0, -11], [0.52, -11], [0.68, 14], [0.9, -8], [1.1, -9], [1.32, 9], [1.6, 0]]),
			tail: curve(t, [[0, -8], [0.5, -7], [0.7, 14], [0.95, -6], [1.3, 12], [1.85, 0]]),
			tip: curve(t, [[0, -24], [0.5, -26], [0.74, 24], [1.0, -20], [1.36, 18], [1.85, 0]]),
			cloth: curve(t, [[0, -9], [0.5, -9], [0.7, 9], [0.95, -7], [1.3, 6], [1.7, 0]]),
			smile: curve(t, [[0, 4], [0.5, 5], [0.7, 2], [0.9, 6], [1.3, 5], [1.8, 0]]),
			lid: curve(t, [[0.54, 0], [0.62, 1], [0.7, 1], [0.8, 0]]),
		}),
	},
	/** Wiggles down, leaps at 0.32 s into the game and lands at 0.92 s. */
	leap: {
		seconds: 1.75,
		pose: (t: number): Moment => ({
			air: curve(t, [[0.3, 0], [0.4, 1], [0.84, 1], [0.93, 0]]),
			rise: curve(t, [[0, 0], [0.2, -32], [0.28, -34], [0.44, 57], [0.65, 24], [0.86, 46], [1.02, -34], [1.3, 9], [1.7, 0]]),
			hips: curve(t, [[0, 0], [0.1, -13], [0.2, 13], [0.29, -8], [0.5, 7], [0.75, -5], [1.02, 8], [1.35, -3], [1.7, 0]]),
			bend: curve(t, [[0, 0], [0.25, 10], [0.48, -16], [0.72, 2], [0.88, 12], [1.05, 6], [1.6, 0]]),
			leg: curve(t, [[0.28, 0], [0.42, 9], [0.56, 15], [0.74, -4], [0.86, -9], [0.93, 0]]),
			pawL: curve(t, [[0.28, 0], [0.42, -36], [0.6, -26], [0.74, -36], [0.92, 0]]),
			pawR: curve(t, [[0.3, 0], [0.46, -37], [0.64, -20], [0.78, -30], [0.93, 0]]),
			arm: curve(t, [[0, 0], [0.24, -9], [0.46, 6], [0.84, 5], [1.02, -8], [1.5, 0]]),
			reach: curve(t, [[0, 0], [0.24, -0.04], [0.46, 0.12], [0.84, 0.08], [1.02, -0.03], [1.5, 0]]),
			key: curve(t, [[0, 0], [0.26, -8], [0.5, 8], [0.88, 4], [1.04, -16], [1.3, 5], [1.7, 0]]),
			head: curve(t, [[0, 0], [0.24, 4], [0.48, -5], [0.85, 2], [1.04, 4], [1.6, 0]]),
			headY: curve(t, [[0, 0], [0.24, 15], [0.46, -9], [0.84, -6], [1.04, 18], [1.35, -2], [1.7, 0]]),
			earL: curve(t, [[0, 0], [0.24, -12], [0.45, -14], [0.7, 6], [0.86, 11], [1.04, -13], [1.4, 0]]),
			earR: curve(t, [[0, 0], [0.24, 12], [0.45, 14], [0.7, -6], [0.86, -11], [1.04, 13], [1.4, 0]]),
			tail: curve(t, [[0, 0], [0.25, -6], [0.48, 16], [0.84, -7], [1.06, 13], [1.7, 0]]),
			tip: curve(t, [[0, 0], [0.25, -18], [0.5, 25], [0.86, -24], [1.1, 20], [1.7, 0]]),
			cloth: curve(t, [[0, 0], [0.25, 5], [0.46, 9], [0.84, -9], [1.05, 8], [1.6, 0]]),
			smile: curve(t, [[0, 0], [0.2, 2], [0.45, 6], [1.1, 6], [1.6, 0]]),
			lid: curve(t, [[0.88, 0], [0.98, 1], [1.12, 1], [1.24, 0]]),
		}),
	},
} satisfies Record<string, { seconds: number; pose: (t: number) => Moment }>;
/** Seconds into the `nile` and `evil` acts when the burst covers her (for `nile`, the intro video). */
export const COVERED = 0.2;
export type Act = keyof typeof ACTS;
export type Scene = 'nile' | 'dance' | 'god' | 'evil' | null;

/** How fast what is left of the previous movement dies away (per second): about 95% gone in 0.3 s. */
const EASE = 16;

/** What she is doing now, shared by the splash and the game so the cat in both is the same one. */
export function createSefi(random: () => number = Math.random) {
	/** Variants not seen yet, per reaction: all of them come by before one repeats, and never twice in a row. */
	const unseen: Partial<Record<MascotReaction, number[]>> = {},
		seen: Partial<Record<MascotReaction, number>> = {};
	const pick = (name: MascotReaction) => {
		let left = unseen[name];
		if (!left?.length) left = unseen[name] = VARIANTS[name].map((_, i) => i);
		const fresh = left.filter((i) => i !== seen[name]),
			next = fresh[Math.floor(random() * fresh.length)];
		left.splice(left.indexOf(next), 1);
		return (seen[name] = next);
	};
	let reaction: MascotReaction | null = null,
		variant = 0,
		act: Act | null = null,
		actAt = 0,
		watch = false,
		watchAt = 0,
		watchBelow = false,
		scene: Scene = null,
		startedAt = 0,
		idleSince = -Infinity,
		shiftAt = -Infinity,
		last = -Infinity,
		pose: Pose = { ...REST },
		speed: Pose = { ...REST };
	const shift = { ...REST },
		shiftSpeed = { ...REST };
	const target = (s: number): Pose => {
		const out = reaction
				? addTo(breathing(s), reactionPose(reaction, variant, s - startedAt))
				: idlePose(s, watch && !scene ? Infinity : idleSince, (scene && SCENE_BEATS[scene]) || IDLE_BEATS);
		if (scene === 'god') {
			out.rays = Math.max(out.rays, 0.3);
			addTo(out, soaring(s));
		}
		if (scene === 'dance') {
			out.rays = Math.max(out.rays, 0.42);
			if (!reaction) addTo(out, dancing(s));
		}
		if (scene) out[scene] = 1;
		if (scene === 'evil') out.gloom = 1;
		if (watch && (!reaction || reaction === 'spin' || reaction === 'keys')) {
			if (!reaction) out.lookX = out.lookY = 0;
			addTo(out, watching(s - watchAt, watchBelow));
		}
		return act && s - actAt < ACTS[act].seconds ? addTo(out, ACTS[act].pose(s - actAt)) : out;
	};
	const at = (s: number): Pose => {
		const out = target(s),
			t = s - shiftAt,
			fade = Math.exp(-EASE * t);
		if (fade > 1e-4)
			for (const c of CHANNELS) out[c] += (shift[c] + (shiftSpeed[c] + EASE * shift[c]) * t) * fade;
		return out;
	};
	return {
		get reaction() {
			return reaction;
		},
		/** Which of its VARIANTS is playing. */
		get variant() {
			return variant;
		},
		/** Seconds into the reaction. */
		elapsed: (s: number) => s - startedAt,
		done: (s: number) => !!reaction && s - startedAt >= REACTIONS[reaction].seconds,
		/** Pose at `s` seconds, inside the designer's safe ranges. */
		pose(s: number): Pose {
			if (s > last) {
				const next = at(s),
					dt = s - last;
				// After a pause (hidden tab) there is no meaningful speed.
				for (const c of CHANNELS) {
					let step = next[c] - pose[c];
					// A finished flip counts as 0 again: whole turns are not movement.
					if (c === 'flip') step -= 360 * Math.round(step / 360);
					speed[c] = dt < 0.1 ? step / dt : 0;
				}
				pose = next;
				last = s;
			}
			const out = { ...pose };
			for (const c in LIMITS) {
				const [lo, hi] = LIMITS[c as Channel]!;
				out[c as Channel] = clamp(out[c as Channel], lo, hi);
			}
			return out;
		},
		/** Take over with `next` (null: back to the idle) from wherever she is; `as` asks for one variant. */
		play(next: MascotReaction | null, s: number, as?: number) {
			if (next === reaction && !next) return;
			const way = next ? (as ?? pick(next)) : 0;
			change(s, () => {
				reaction = next;
				variant = way;
				if (next) startedAt = s;
				else idleSince = s;
			});
		},
		/** Eyes on the board while a round runs; on the player again after it. */
		watch(on: boolean, s: number, below = false) {
			if (on === watch) return;
			change(s, () => {
				watch = on;
				if (on) {
					watchAt = s;
					watchBelow = below;
				}
				else idleSince = s;
			});
		},
		/** Her scene, if any: Super (nile), Normal (dance) or Hidden (god) bonus, or DEGEN mode (evil). */
		enter(next: Scene, s: number) {
			if (next !== scene) change(s, () => (scene = next));
		},
		/** A splash jump that began at `from` (it may already be under way at `s`). */
		perform(name: Act, from: number, s = from) {
			change(s, () => {
				act = name;
				actAt = from;
				// No key toss in the middle of it.
				idleSince = from + ACTS[name].seconds;
			});
		},
	};
	/** Switch to another movement; every channel keeps the position and speed it had. */
	function change(s: number, apply: () => void) {
		const fresh = last === -Infinity || s - last > 0.5;
		apply();
		if (fresh) {
			shiftAt = -Infinity;
			return;
		}
		const from = target(s),
			ahead = target(s + 0.004);
		for (const c of CHANNELS) {
			let gap = pose[c] - from[c];
			// A spinning key finishes the shorter way round.
			if (c === 'flip') gap -= 360 * Math.round(gap / 360);
			// The colour of a burst is right from its first frame.
			if (c === 'gloom') gap = 0;
			shift[c] = gap;
			shiftSpeed[c] = c === 'gloom' ? 0 : speed[c] - (ahead[c] - from[c]) / 0.004;
		}
		// The flip is counted in whole turns, so the pose it is measured from moves with it.
		pose.flip = from.flip + shift.flip;
		shiftAt = s;
	}
}
export type Sefi = ReturnType<typeof createSefi>;
export const sefi = createSefi();

/* ---- Pose to triangles ---- */

type Point = readonly [number, number];
/** Affine: x' = a x + c y + e, y' = b x + d y + f. */
type Matrix = readonly [number, number, number, number, number, number];
const apply = (m: Matrix, x: number, y: number): Point => [
	m[0] * x + m[2] * y + m[4],
	m[1] * x + m[3] * y + m[5],
];
/** Turn and scale about `pivot`, which lands on `to`. */
function joint(pivot: Point, to: Point, degrees: number, sx = 1, sy = 1): Matrix {
	const r = (degrees * Math.PI) / 180,
		c = Math.cos(r),
		s = Math.sin(r);
	return [
		c * sx,
		s * sx,
		-s * sy,
		c * sy,
		to[0] - c * sx * pivot[0] + s * sy * pivot[1],
		to[1] - s * sx * pivot[0] - c * sy * pivot[1],
	];
}
const turn = (p: Point, about: Point, degrees: number): Point => {
	const r = (degrees * Math.PI) / 180,
		c = Math.cos(r),
		s = Math.sin(r),
		x = p[0] - about[0],
		y = p[1] - about[1];
	return [about[0] + c * x - s * y, about[1] + s * x + c * y];
};

/** Rotation origins (Figma "Pivots") and where each part's image sits in the rig space. */
export const PIVOT = {
	body: [512, 1000],
	head: [530, 560],
	earL: [450, 215],
	earR: [735, 225],
	earring: [797, 235],
	arm: [345, 640],
	/** Middle of the fist, where the key is held. */
	grip: [265, 456],
	tail: [790, 905],
	tailTip: [835, 720],
	leg: [540, 715],
	pawL: [414, 928],
	pawR: [714, 965],
} as const;
export const PLACE = {
	tail: [749, 497],
	arm: [191, 354],
	fist: [191, 354],
	ear_L: [362, 1],
	ear_R: [647, 52],
	body: [302, 543],
	leg: [388, 689],
	paw_L: [302, 898],
	paw_R: [561, 915],
	head: [306, 129],
	collar: [388, 500],
	earring: [776, 228],
	blink_half: [380, 262],
	blink_closed: [366, 260],
	wink: [516, 260],
	white_L: [395, 281],
	white_R: [527, 329],
	iris_L: [424, 293],
	iris_R: [570, 334],
	ember_L: [424, 293],
	ember_R: [570, 334],
	s1: [432, 383],
	s2: [432, 382],
	s3: [432, 381],
	s4: [432, 380],
	s5: [432, 380],
	smile: [432, 380],
	t1: [432, 381],
	t2: [432, 381],
	t3: [432, 381],
	tl: [432, 381],
	tr: [432, 381],
	sad: [430, 388],
} as const;
/** Middle and half size of pupil and light, in the rig space (EYES in tools/build-mascot-rig.py, + the head's place). */
const EYES = {
	L: { pupil: [461, 336, 14.5, 25], shine: [452.5, 317.3, 7.2, 8.4], iris: [455, 335.5] },
	R: { pupil: [612, 371, 18.5, 25.5], shine: [600.5, 354, 8, 8.3], iris: [609, 374.5] },
} as const;
/** Brow middle lines in head.png: as drawn (BROWS in the build script, same points) and sad. */
const BROWS = {
	L: {
		rest: [[111, 127.5], [120, 121], [131, 113], [143, 107.5], [155, 106], [163, 109], [169, 117], [174, 127], [179, 138], [184, 148], [186, 158]],
		sad: [[108, 141], [115, 136], [123, 132], [131, 128], [139, 124], [147, 120], [155, 116], [163, 112], [171, 109], [179, 108], [187, 109]],
	},
	R: {
		rest: [[243, 176], [255, 176], [268, 173], [281, 169], [294, 166], [306, 165], [318, 167], [329, 172], [339, 179], [347, 186], [352, 192]],
		sad: [[243, 149], [254, 149], [265, 151], [276, 155], [287, 160], [298, 166], [309, 172], [320, 178], [331, 185], [341, 193], [349, 201]],
	},
} as const;
/** The key image stands upright; in the paw it leans 10.97 degrees to the left. Grip and middle, inside it. */
const KEY_LEAN = -10.97,
	// Just past the key's end: the whole key shows, teeth included, and only its tip is in the fist. Any deeper
	// and the teeth stick out below the paw like a broken-off piece (user 2026-12-23).
	KEY_GRIP: Point = [85, 303],
	KEY_MIDDLE: Point = [85, 145];

export type Particle = {
	kind: 'star' | 'dust';
	/** Where on the key a star sits; dust: how far from her it circles, and the height it starts at. */
	x: number;
	y: number;
	vy: number;
	size: number;
	turn: number;
	spin: number;
	born: number;
	life: number;
};
/**
 * Her shoulders' width apart, where the wings grow from: the gold ones of a win, and her own of the Hidden
 * bonus. `root` is that point in the art of the left wing.
 */
const WINGS = {
	wing: { left: [440, 700], right: [622, 700], root: [0.93, 0.93], scale: 1.586, angle: 17 },
	god_wing: { left: [470, 640], right: [600, 640], root: [0.97, 0.45], scale: 1.36, angle: 12 },
} as const;

export type FaceLayer = keyof typeof PLACE;
/** One eye layer and one mouth layer at most, over the head's own open eyes and closed smile. */
export function faceLayers(pose: Pose): FaceLayer[] {
	const layers: FaceLayer[] = [];
	if (pose.lid > 0.66) layers.push('blink_closed');
	else if (pose.wink > 0.5) layers.push('wink');
	// The half lid slants like a scowl: never on a sad face.
	else if (pose.lid > 0.25 && pose.brow < 0.3) layers.push('blink_half');
	const smile = Math.round(pose.smile);
	if (pose.tongue > 0.5)
		layers.push(
			pose.tongue < 1.5
				? 't1'
				: pose.tongue < 2.5
					? 't2'
					: pose.lick < -0.4
						? 'tl'
						: pose.lick > 0.4
							? 'tr'
							: 't3',
		);
	else if (pose.sad > 0.5) layers.push('sad');
	else if (smile > 0) layers.push((['s1', 's2', 's3', 's4', 's5', 'smile'] as const)[smile - 1]);
	return layers;
}

export type Frame = keyof typeof RIG_FRAMES;
/** Receives one textured grid at a time, bottom to top. `additive` light brightens what is under it. */
export type Draw = (
	frame: Frame,
	columns: number,
	rows: number,
	place: (u: number, v: number) => Point,
	alpha?: number,
	additive?: boolean,
) => void;

/** `mark` is called where the cat herself starts and ends between the effects behind and before her. */
export function drawSefi(draw: Draw, pose: Pose, particles: readonly Particle[], now: number, mark: () => void = () => {}) {
	const sx = 1 + pose.squash * 0.8,
		sy = 1 - pose.squash;
	const body = joint(PIVOT.body, PIVOT.body, pose.lean, sx, sy);
	// Head and arm ride on the body but take only part of its squash: she should not look flattened.
	const soft = (k: number): Point => [1 + (sx - 1) * k, 1 + (sy - 1) * k];
	const on = (m: Matrix, p: Point) => apply(m, p[0], p[1]);
	// The body gives like a cat's: nothing at the paws, a little at the haunches, all of it from the chest up.
	const bodyPoint = (x: number, y: number): Point => {
		const h = clamp((925 - y) / 315, 0, 1),
			w = h * h * (2.2 - 1.2 * h),
			mid = Math.sin(Math.PI * h),
			slim = 1 - 0.0011 * pose.rise * mid;
		return apply(body, 535 + (x - 535) * slim + pose.bend * w + pose.hips * mid, y - pose.rise * w);
	};
	const neck = bodyPoint(...PIVOT.head);
	const head = joint(PIVOT.head, [neck[0], neck[1] + pose.headY], pose.lean + pose.head, ...soft(0.4));
	const turnHead = pose.lean + pose.head;
	const earL = joint(PIVOT.earL, on(head, PIVOT.earL), turnHead + pose.earL, ...soft(0.4)),
		earR = joint(PIVOT.earR, on(head, PIVOT.earR), turnHead + pose.earR, ...soft(0.4));
	const shoulder = bodyPoint(...PIVOT.arm),
		armTurn = pose.lean + pose.arm,
		armScale = soft(0.4);
	// Arm: swing at the shoulder, stretched along the line shoulder to paw.
	const reach: Point = [PIVOT.grip[0] - PIVOT.arm[0], PIVOT.grip[1] - PIVOT.arm[1]],
		reachLength = Math.hypot(...reach),
		along: Point = [reach[0] / reachLength, reach[1] / reachLength];
	const armPoint = (x: number, y: number): Point => {
		let dx = x - PIVOT.arm[0],
			dy = y - PIVOT.arm[1];
		const far = dx * along[0] + dy * along[1],
			more = far > 0 ? far * pose.reach : 0;
		dx = (dx + along[0] * more) * armScale[0];
		dy = (dy + along[1] * more) * armScale[1];
		return turn([shoulder[0] + dx, shoulder[1] + dy], shoulder, armTurn);
	};
	const tailBase = bodyPoint(...PIVOT.tail);
	const tailPoint = (x: number, y: number): Point => {
		// Two soft bones: the whole tail from its base, the upper half again from the middle. It rides on
		// the hips, not on the chest beside it.
		const ride = (at: Point): Point => {
				const p = on(body, at),
					base = on(body, PIVOT.tail);
				return [p[0] + tailBase[0] - base[0], p[1] + tailBase[1] - base[1]];
			},
			from = ride([x, y]),
			mid = ride(PIVOT.tailTip),
			root = 1 - clamp((y - 780) / 150, 0, 1),
			up = clamp((860 - y) / 300, 0, 1),
			bent = turn(from, mid, pose.tip * up * up * (3 - 2 * up));
		return turn(bent, tailBase, pose.tail * (0.35 + 0.65 * root));
	};
	const grip = armPoint(...PIVOT.grip),
		keyTurn = KEY_LEAN + pose.lean + pose.arm + pose.key;
	/** A point of the upright key image, in the rig space. The key is metal: turned and moved, never scaled. */
	const keyPoint = (x: number, y: number): Point => {
		const flipped = turn([x, y], KEY_MIDDLE, pose.flip),
			held = turn([flipped[0] - KEY_GRIP[0], flipped[1] - KEY_GRIP[1]], [0, 0], keyTurn);
		return [grip[0] + pose.keyX + held[0], grip[1] + pose.keyY + held[1]];
	};

	const part = (name: keyof typeof PLACE, to: Matrix | ((x: number, y: number) => Point), columns = 1, rows = 1, alpha = 1) => {
		const [x, y] = PLACE[name],
			[, , w, h] = RIG_FRAMES[name];
		draw(name, columns, rows, (u, v) =>
			typeof to === 'function' ? to(x + u * w, y + v * h) : apply(to, x + u * w, y + v * h),
			alpha,
		);
	};
	const sprite = (frame: Frame, x: number, y: number, w: number, h: number, degrees = 0, alpha = 1, additive = false) =>
		draw(
			frame,
			1,
			1,
			(u, v) => {
				const p = turn([(u - 0.5) * w, (v - 0.5) * h], [0, 0], degrees);
				return [x + p[0], y + p[1]];
			},
			alpha,
			additive,
		);

	const flash = () => {
		if (pose.flash < 0.01) return;
		const f = pose.flash;
		const dark = pose.gloom > 0.5;
		sprite(dark ? 'smoke' : 'mist', 500, 440, 1230 * (0.6 + 0.4 * f), 1230 * (0.6 + 0.4 * f), 0, f);
		for (const [x, y, size] of [[500, 490, 1130], [470, 300, 900], [640, 720, 670], [400, 740, 630]] as const)
			sprite(dark ? 'gloom' : 'foam', x, y, size * (0.65 + 0.35 * f), size * (0.65 + 0.35 * f), 0, f);
		// As it falls the water flies off in drops.
		if (pose.away < 0.5 && f < 0.97)
			for (let i = 0; i < 26; i++) {
				const angle = (i / 26) * TAU + chance(i, 21) * 0.4,
					out = 60 + 260 * chance(i, 24) + (1 - f) * (160 + 420 * chance(i, 22)),
					big = 34 + 46 * chance(i, 23);
				sprite(dark ? 'smoke' : 'drop', 500 + Math.cos(angle) * out, 520 + Math.sin(angle) * out * 0.9 + 160 * (1 - f) ** 2, big, big, 0, Math.min(1, f * 2.5));
			}
	};
	if (pose.away > 0.5) {
		flash();
		return;
	}
	/** Lotuses drift round her on the water and droplets rise past her: half of them behind, half in front. */
	const nile = (behind: boolean) => {
		const k = pose.nile;
		if (k < 0.01) return;
		if (behind) {
			const swell = 1 + 0.03 * Math.sin(now * 1.7);
			sprite('mist', 535, 560, 1150 * swell, 1150 * swell, 0, 0.6 * k);
			sprite('ring', 535, 500, 820 * swell, 820 * swell, now * 12, 0.95 * k);
			sprite('ring', 535, 500, 600 / swell, 600 / swell, -now * 18, 0.7 * k);
			for (let i = 0; i < 3; i++) {
				const p = (now / 3.3 + i / 3) % 1,
					wide = 420 + 620 * p;
				sprite('ripple', 535, 975, wide, wide * 0.2, 0, 0.9 * k * Math.sin(Math.PI * Math.sqrt(p)));
			}
		}
		for (let i = 0; i < 4; i++) {
			const angle = now * 0.42 + (i * TAU) / 4,
				depth = Math.sin(angle);
			if (depth < 0 !== behind) continue;
			const size = (136 + 30 * depth) * (0.4 + 0.6 * k);
			sprite('lotus', 535 + Math.cos(angle) * 415, 945 + depth * 62 + 7 * Math.sin(now * 1.9 + i * 2), size, size * 0.69, 5 * Math.sin(now * 1.3 + i), k);
		}
		for (let i = 0; i < 18; i++) {
			if (i % 3 === 0 === behind) continue;
			const time = now / (2.6 + 1.6 * chance(i, 11)) + chance(i, 12),
				turnNo = Math.floor(time),
				p = time - turnNo,
				side = chance(turnNo * 19 + i, 13) * 2 - 1,
				size = 17 + 26 * chance(turnNo * 19 + i, 14);
			sprite('drop', 535 + side * 430 + 16 * Math.sin(now * 2.2 + i), 985 - p * (430 + 420 * chance(i, 15)), size, size, 0, k * Math.min(1, p * 8, (1 - p) * 3));
		}
	};
	/** Normal bonus: gold stars drift up round her. */
	const dance = (behind: boolean) => {
		if (pose.dance < 0.01) return;
		for (let i = 0; i < 16; i++) {
			if (i % 4 === 0 === behind) continue;
			const time = now / (2.4 + 1.5 * chance(i, 51)) + chance(i, 52),
				turnNo = Math.floor(time),
				p = time - turnNo,
				side = chance(turnNo * 17 + i, 53) * 2 - 1,
				size = (26 + 34 * chance(turnNo * 17 + i, 54)) * (0.75 + 0.25 * Math.sin(now * 9 + i * 2)),
				alpha = pose.dance * Math.min(1, p * 6, (1 - p) * 3),
				x = 535 + side * 430 + 14 * Math.sin(now * 2 + i),
				y = 960 - p * (420 + 420 * chance(i, 55));
			sprite('glow', x, y, size * 2.2, size * 2.2, 0, 0.7 * alpha, true);
			sprite('star', x, y, size, size, now * 40 + i * 30, alpha);
		}
	};
	/** DEGEN mode: smoke curls up round her, eye orbs circle at her shoulders, lightning cracks. */
	const evil = (behind: boolean) => {
		const k = pose.evil;
		if (k < 0.01) return;
		if (behind) {
			sprite('smoke', 535, 540, 1200, 1200, 0, 0.75 * k);
			for (let i = 0; i < 16; i++) {
				const time = now / (2.8 + 1.4 * chance(i, 31)) + chance(i, 32),
					p = time % 1,
					angle = (i / 16) * TAU + p * 2.4,
					out = 250 + 190 * p;
				sprite('smoke', 535 + Math.cos(angle) * out, 900 - p * 640 + Math.sin(angle) * 70, 190 + 170 * p, 190 + 170 * p, 0, 0.7 * k * Math.sin(Math.PI * p));
			}
			sprite('smoke', 535, 975, 1040 + 50 * Math.sin(now * 2.3), 190, 0, k);
			// Two cracks of lightning every few seconds, never at the same place.
			const n = Math.floor(now / 1.9),
				t = now - n * 1.9;
			for (let i = 0; i < 2; i++) {
				const since = t - i * 0.13;
				if (since < 0 || since > 0.2) continue;
				const side = chance(n, 41 + i) < 0.5 ? -1 : 1;
				sprite('bolt', 535 + side * (330 + 90 * chance(n, 43 + i)), 330 + 330 * chance(n, 45 + i), 170 * side, 420, side * -14, k * (since < 0.05 || since > 0.09 ? 1 : 0.35));
			}
		}
		for (let i = 0; i < 3; i++) {
			const angle = now * 0.95 + (i * TAU) / 3,
				depth = Math.sin(angle);
			if (depth < 0 !== behind) continue;
			const size = 96 + 24 * depth,
				x = 535 + Math.cos(angle) * 400,
				y = 800 + depth * 85 + 14 * Math.sin(now * 2.1 + i * 2);
			for (let j = 3; j > 0; j--) {
				const late = angle - j * 0.13;
				sprite('smoke', 535 + Math.cos(late) * 400, 800 + Math.sin(late) * 85, size * (1.5 - j * 0.25), size * (1.5 - j * 0.25), 0, 0.6 * k);
			}
			sprite('smoke', x, y, size * 2.3, size * 2.3, 0, 0.9 * k);
			sprite('orb', x, y, size, size, 8 * Math.sin(now * 1.7 + i), k);
		}
	};
	if (pose.god > 0.01) {
		const k = Math.min(1, pose.god),
			size = 0.7 + 0.3 * pose.god;
		sprite('glow', 530, 400, 1150, 1150, 0, 0.45 * k, true);
		sprite('halo', 530, 430, 800 * size, 800 * size, now * 7, 0.95 * k);
	}
	evil(true);
	dance(true);
	nile(true);
	if (pose.rays > 0.01) {
		const size = 1240 * (0.75 + 0.25 * pose.rays);
		sprite('rays', 530, 430, size, size, now * 14, 0.85 * pose.rays);
		sprite('rays', 530, 430, size * 0.8, size * 0.8, 11 - now * 9, 0.6 * pose.rays);
		sprite('glow', 530, 430, 1000, 1000, 0, 0.55 * pose.rays, true);
	}
	if (pose.god > 0.01) {
		// The sun follows her head a little.
		const at = apply(head, 505, 300),
			size = 520 * (0.6 + 0.4 * pose.god) * (1 + 0.012 * Math.sin(now * 2.4));
		sprite('glow', at[0], at[1], size * 1.7, size * 1.7, 0, 0.6 * Math.min(1, pose.god), true);
		sprite('disc', at[0], at[1], size, size, 0, Math.min(1, pose.god * 2));
	}
	const dustAt = (behind: boolean) => {
		for (const p of particles) {
			const t = now - p.born;
			if (p.kind !== 'dust' || t < 0 || t > p.life) continue;
			const angle = p.turn + p.spin * t;
			if (Math.sin(angle) < 0 !== behind) continue;
			const x = 535 + Math.cos(angle) * p.x,
				y = p.y + p.vy * t + Math.sin(angle) * p.x * 0.16,
				fade = Math.min(1, t * 5, (p.life - t) * 2.5),
				twinkle = 0.65 + 0.35 * Math.sin(now * 11 + p.turn * 9);
			sprite('glow', x, y, p.size * 2, p.size * 2, 0, fade);
			sprite('star', x, y, p.size * twinkle, p.size * twinkle, 0, fade);
		}
	};
	if (pose.air < 0.99) sprite('shadow', 540, 985, 560 * sx, 78, 0, 0.5 * (1 - pose.air));
	dustAt(true);
	// Hers of the Hidden bonus stand in for the gold ones of a win.
	const wings = (frame: keyof typeof WINGS, open: number) => {
		if (open < 0.02) return;
		const { left, right, root, scale, angle } = WINGS[frame],
			[, , w, h] = RIG_FRAMES[frame],
			spread = Math.min(1, open),
			size = scale * (0.25 + 0.75 * open);
		for (const side of [-1, 1] as const) {
			const [ax, ay] = side < 0 ? left : right,
				from = bodyPoint(ax, ay);
			draw(
				frame,
				5,
				5,
				(u, v) => {
					// Feather tips lag the beat.
					const x = (u - root[0]) * w * size,
						y = (v - root[1]) * h * size,
						far = Math.hypot(x, y) / 600,
						p = turn([x, y], [0, 0], angle + pose.lean - (1 - spread) * 40 + pose.beat * (0.4 + 0.8 * far));
					return [from[0] - side * p[0], from[1] + p[1]];
				},
				clamp(spread * 4, 0, 1),
			);
		}
	};
	wings('wing', pose.wings * (1 - Math.min(1, pose.god)));
	wings('god_wing', pose.god);
	const light = keyPoint(...KEY_MIDDLE);
	if (pose.glow > 0.01) {
		const pulse = 1 + 0.06 * Math.sin(now * 9);
		sprite('glow', light[0], light[1] - 30, 430 * pulse, 430 * pulse, 0, 0.75 * pose.glow, true);
	}
	mark();
	part('tail', tailPoint, 4, 18);
	part('arm', armPoint, 3, 8);
	{
		const [, , w, h] = RIG_FRAMES.key;
		draw('key', 1, 1, (u, v) => keyPoint(u * w, v * h));
	}
	// Her fingers close over the key.
	part('fist', armPoint, 2, 4);
	part('ear_L', earL);
	part('ear_R', earR);
	part('body', bodyPoint, 6, 12);
	const limb = (name: 'leg' | 'paw_L' | 'paw_R', about: Point, degrees: number, rows: number) =>
		part(
			name,
			(x, y) => {
				// The leg bends along its length and its paw flops a little further; hind paws turn at the heel.
				const down = name === 'leg' ? clamp((y - about[1]) / 230, 0, 1.25) : 1;
				return bodyPoint(...turn([x, y], about, degrees * down));
			},
			rows > 1 ? 3 : 1,
			rows,
		);
	limb('paw_L', PIVOT.pawL, pose.pawL, 1);
	limb('paw_R', PIVOT.pawR, pose.pawR, 1);
	limb('leg', PIVOT.leg, pose.leg, 10);
	// Eyes lie behind the head and show through the openings between its lids.
	if (pose.lid <= 0.66)
		for (const side of ['L', 'R'] as const) {
			const eye = EYES[side],
				// An eyeball: the pupil travels a little further than the iris, the light on it less.
				spot = (frame: 'pupil' | 'shine', x: number, y: number, rx: number, ry: number, k: number) =>
					draw(frame, 1, 1, (u, v) =>
						// The disc fills 58 of the image's 64 px.
						apply(head, x + pose.lookX * k + (u * 2 - 1) * rx * (64 / 58), y + pose.lookY * k + (v * 2 - 1) * ry * (64 / 58)),
					);
			part(`white_${side}`, head);
			const moved = (x: number, y: number) => apply(head, x + pose.lookX, y + pose.lookY);
			part(`iris_${side}`, moved);
			// Goddess: both eyes the gold of her left one.
			if (pose.god > 0.01 && side === 'R') {
				const [, , w, h] = RIG_FRAMES.iris_R;
				draw('iris_L', 1, 1, (u, v) => moved(PLACE.iris_R[0] + u * w, PLACE.iris_R[1] + v * h), Math.min(1, pose.god));
			}
			if (pose.evil > 0.01) part(`ember_${side}`, moved, 1, 1, pose.evil);
			const [px, py, prx, pry] = eye.pupil,
				wide = 1 + pose.pupil,
				slit = Math.max(pose.evil, Math.min(1, pose.god));
			// Evil and goddess: slits.
			spot('pupil', px, py, prx * wide * (1 - 0.66 * slit), pry * (1 + pose.pupil * 0.5) * (1 + 0.16 * slit), 1.06);
			const [lx, ly, lrx, lry] = eye.shine,
				big = 1 + 0.3 * pose.wet;
			spot('shine', lx, ly, lrx * big, lry * big, 0.88);
			if (pose.wet > 0.02) {
				const r = pose.wet * (5 + 0.7 * Math.sin(now * 13));
				spot('shine', px + 7 + 0.8 * Math.sin(now * 9), py + 15, r, r * 0.85, 0.94);
				spot('shine', px - 4, py + 20 + 0.6 * Math.sin(now * 11), r * 0.45, r * 0.45, 0.94);
			}
		}
	// The headdress ends swing; face, jaw and neck do not.
	part(
		'head',
		(x, y) => {
			const side = x < 440 ? 1 - clamp((x - 395) / 45, 0, 1) : clamp((x - 585) / 45, 0, 1),
				low = clamp((y - 480) / 170, 0, 1);
			return apply(head, x + pose.cloth * side * low * low, y);
		},
		10,
		12,
	);
	for (const layer of faceLayers(pose)) part(layer, head);
	for (const side of ['L', 'R'] as const) {
		const { rest, sad } = BROWS[side],
			half = RIG_FRAMES[`brow_${side}`][3] / 2,
			dot = (i: number): Point => [
				PLACE.head[0] + rest[i][0] + (sad[i][0] - rest[i][0]) * pose.brow,
				PLACE.head[1] + rest[i][1] + (sad[i][1] - rest[i][1]) * pose.brow - pose.browY,
			],
			line = rest.map((_, i) => dot(i)),
			steps = line.length - 1;
		draw(`brow_${side}`, steps, 1, (u, v) => {
			const i = Math.round(u * steps),
				a = line[Math.max(0, i - 1)],
				b = line[Math.min(steps, i + 1)],
				long = Math.hypot(b[0] - a[0], b[1] - a[1]),
				off = (v * 2 - 1) * half;
			return apply(head, line[i][0] - ((b[1] - a[1]) / long) * off, line[i][1] + ((b[0] - a[0]) / long) * off);
		});
	}
	part('collar', joint(PIVOT.head, neck, pose.lean + pose.head * 0.25, sx, sy));
	// The earring hangs: it keeps pointing down while the ear turns.
	part('earring', joint(PIVOT.earring, on(earR, PIVOT.earring), (turnHead + pose.earR) * 0.25 - pose.cloth * 0.8));
	mark();
	// Her eyes burn a little past the lids.
	if (pose.evil > 0.01 && pose.lid <= 0.66)
		for (const side of ['L', 'R'] as const) {
			const at = apply(head, EYES[side].iris[0] + pose.lookX, EYES[side].iris[1] + pose.lookY);
			sprite('fire', at[0], at[1], 190, 190, 0, pose.evil * (0.5 + 0.1 * Math.sin(now * 5)), true);
		}
	dustAt(false);
	evil(false);
	dance(false);
	nile(false);
	flash();
	for (const p of particles)
		if (p.kind === 'star') {
			const t = (now - p.born) / p.life;
			if (t < 0 || t > 1) continue;
			const [x, y] = keyPoint(p.x, p.y),
				size = p.size * Math.sin(Math.PI * Math.min(1, t ** 0.7));
			sprite('star', x, y, size, size, p.turn + p.spin * t);
		}
}

/** Particles for one burst. `n` makes each burst different but repeatable. */
export function burst(spark: Spark, born: number, n: number): Particle[] {
	return Array.from({ length: spark.count }, (_, i) => {
		const r = (salt: number) => chance(n * 31 + i, salt);
		if (spark.kind === 'star') {
			// Around the head of the key.
			const angle = ((i + r(1) * 0.8) / spark.count) * TAU + n;
			return {
				kind: 'star',
				x: KEY_MIDDLE[0] + Math.cos(angle) * (45 + 40 * r(2)),
				y: 85 + Math.sin(angle) * (40 + 35 * r(3)),
				vy: 0,
				size: 55 + 65 * r(4),
				turn: r(5) * 60,
				spin: 50,
				born: born + i * 0.05,
				life: 0.3 + 0.14 * r(6),
			};
		}
		return {
			kind: 'dust',
			x: 300 + 210 * r(1),
			y: 960 - 260 * r(2),
			vy: -190 - 230 * r(3),
			size: 20 + 34 * r(4) * r(4),
			turn: (i / spark.count) * TAU + r(5),
			spin: 1.5 + 0.9 * r(6),
			born: born + r(7) * 0.35,
			life: 1.5 + 0.7 * r(8),
		};
	});
}
