/**
 * Living backgrounds (user 2026-12-22; review: "The background is too static"). Pure layout and motion
 * for gpuSceneLife.ts: where the sky, river, palms and lamps are in each picture (tools/restyle/build-scenes.py)
 * and how everything moves. Units are picture pixels: 2400 wide in landscape, 1080 in portrait.
 */
import outlines from './sceneOutlines.json' with { type: 'json' };
export type SceneName = 'base' | 'normal' | 'super' | 'hidden';
export type SceneArt = { name: SceneName; portrait: boolean };
export const SCENE_ROOT = './assets/the-gates/scenes/';
export const sceneSource = (name: SceneName, portrait: boolean) =>
	`${SCENE_ROOT}${name}${portrait ? '-portrait' : ''}.webp`;
export function sceneArt(src: string): SceneArt | null {
	const match = /scenes\/(base|normal|super|hidden)(-portrait)?\.webp$/.exec(src);
	return match ? { name: match[1] as SceneName, portrait: !!match[2] } : null;
}
export type Drift = 'dust' | 'wisps' | 'petals' | 'embers';
export type SceneLife = {
	width: number;
	height: number;
	/** Open sky between the columns; clouds and birds are clipped to it. */
	sky: number[];
	/** Clouds and birds stay in this band. */
	skyBand: [number, number];
	/** River surface, clipped to banks and columns. */
	water: number[];
	sun: { x: number; y: number; r: number };
	/** Crown boxes: [left, top, right, bottom, trunk-foot y]. */
	palms: [number, number, number, number, number][];
	/** Fire bowls standing on the terrace wall: [x, y, height]. */
	lamps: [number, number, number][];
	/** River y the boats sail along; none where the river is hidden. */
	boats: { y: number; from: number; to: number } | null;
	stars: boolean;
	cloud: { tint: number; alpha: number };
	bird: number;
	glint: number;
	glow: number;
	drift: Drift;
};
const landscapeSky = (name: SceneName) =>
	outlines[name].sky.flatMap(([x, y]) => [x * 2400, (y * 2400) / outlines[name].aspect]);
const rect = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, x1, y0, x1, y1, x0, y1];
const LOOK = {
	base: { cloud: { tint: 0xffe6d6, alpha: 0.85 }, bird: 0x23305e, glint: 0x9fd4ff, glow: 0xffe2a0, drift: 'dust', stars: false },
	normal: { cloud: { tint: 0xe7a6ea, alpha: 0.55 }, bird: 0x2a1458, glint: 0xd9a8ff, glow: 0xffc4ee, drift: 'wisps', stars: true },
	super: { cloud: { tint: 0xffffff, alpha: 0.75 }, bird: 0x5a6fa8, glint: 0xffffff, glow: 0xfff3cf, drift: 'petals', stars: false },
	hidden: { cloud: { tint: 0xffb27a, alpha: 0.55 }, bird: 0x4a1420, glint: 0xffd9a0, glow: 0xffd27a, drift: 'embers', stars: false },
} as const;
const LANDSCAPE: Record<SceneName, Omit<SceneLife, keyof (typeof LOOK)['base']>> = {
	base: {
		width: 2400,
		height: 1340,
		sky: landscapeSky('base'),
		skyBand: [40, 470],
		water: [206, 938, 910, 920, 872, 888, 1906, 888, 1866, 920, 2400, 933, 2400, 1024, 206, 1024],
		sun: { x: 1671, y: 838, r: 136 },
		palms: [
			[222, 704, 342, 860, 860],
			[568, 754, 674, 884, 884],
			[2222, 712, 2334, 880, 880],
		],
		lamps: [[400, 1034, 170], [2334, 1034, 170]],
		boats: { y: 985, from: 40, to: 2560 },
	},
	normal: {
		width: 2400,
		height: 1350,
		sky: landscapeSky('normal'),
		skyBand: [60, 420],
		water: [378, 762, 874, 760, 790, 736, 1660, 736, 1572, 758, 2024, 764, 2024, 832, 378, 832],
		sun: { x: 1424, y: 698, r: 94 },
		palms: [
			[388, 604, 466, 716, 716],
			[638, 636, 704, 724, 724],
			[1836, 612, 1902, 716, 716],
		],
		// On the floor in front of the wall: at the wall the MULTIPLIER panel hid the flame.
		lamps: [[400, 1040, 170], [1990, 1040, 170]],
		boats: null,
	},
	super: {
		width: 2400,
		height: 1350,
		sky: landscapeSky('super'),
		skyBand: [60, 600],
		water: rect(378, 906, 2024, 1006),
		sun: { x: 1206, y: 900, r: 86 },
		palms: [],
		lamps: [[430, 1014, 140], [1972, 1014, 140]],
		boats: null,
	},
	hidden: {
		width: 2400,
		height: 1350,
		sky: landscapeSky('hidden'),
		skyBand: [60, 470],
		water: [166, 852, 816, 848, 740, 828, 1720, 828, 1644, 846, 2236, 852, 2236, 966, 166, 966],
		sun: { x: 1448, y: 775, r: 122 },
		palms: [
			[176, 668, 268, 790, 790],
			[484, 700, 566, 808, 808],
			[1982, 670, 2076, 790, 790],
		],
		lamps: [[300, 974, 150], [2110, 974, 150]],
		boats: { y: 918, from: 0, to: 2400 },
	},
};
const PORTRAIT: typeof LANDSCAPE = {
	base: {
		width: 1080, height: 2052, sky: rect(0, 0, 1080, 1180), skyBand: [60, 620],
		water: rect(0, 1358, 1080, 1570), sun: { x: 896, y: 1290, r: 210 }, palms: [], lamps: [],
		boats: { y: 1490, from: -200, to: 1280 },
	},
	normal: {
		width: 1080, height: 2052, sky: rect(0, 0, 1080, 960), skyBand: [60, 620],
		water: rect(0, 1097, 1080, 1246), sun: { x: 845, y: 1042, r: 150 }, palms: [], lamps: [],
		boats: { y: 1200, from: -200, to: 1280 },
	},
	super: {
		width: 1080, height: 1779, sky: rect(0, 0, 1080, 1290), skyBand: [60, 560],
		water: rect(0, 1296, 1080, 1484), sun: { x: 540, y: 1292, r: 150 }, palms: [], lamps: [],
		boats: { y: 1420, from: -200, to: 1280 },
	},
	hidden: {
		width: 1080, height: 2010, sky: rect(0, 0, 1080, 1040), skyBand: [60, 620],
		water: rect(0, 1222, 1080, 1436), sun: { x: 834, y: 1143, r: 184 }, palms: [], lamps: [],
		boats: { y: 1360, from: -200, to: 1280 },
	},
};
export const sceneLife = ({ name, portrait }: SceneArt): SceneLife => ({
	...(portrait ? PORTRAIT : LANDSCAPE)[name],
	...LOOK[name],
});

/** Repeatable 0..1 noise: the same scene always lays out the same way. */
export const seeded = (n: number) => {
	const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
	return v - Math.floor(v);
};
export const wrap = (value: number, span: number) => ((value % span) + span) % span;

/** Clouds drift right and wrap; nearer ones are bigger and faster. t in seconds. */
export function cloudAt(i: number, t: number, life: SceneLife) {
	const near = i % 2 === 0,
		scale = (near ? 0.85 : 0.5) * (0.85 + seeded(i + 3) * 0.4) * (life.width < 1200 ? 0.62 : 1),
		width = 640 * scale,
		span = life.width + width * 2,
		[top, bottom] = life.skyBand;
	return {
		x: wrap((0.08 + i * 0.382) * span + t * (near ? 26 : 13), span) - width,
		y: top + (bottom - top) * ((i * 0.37 + 0.12) % 1),
		scale,
		alpha: near ? 1 : 0.7,
	};
}
/** One flock crosses, then the sky rests. Null while no birds are out. */
export const FLOCK_EVERY = 44;
export const FLOCK_CROSS = 36;
/** Loose and uneven, not a tight V (user 2026-12-22: "too quick and we should spread them"). */
export const FLOCK_SPOTS = [
	[0, 0],
	[-170, -74],
	[-255, 62],
	[-430, -28],
	[-540, 96],
] as const;
export function flockAt(t: number, life: SceneLife) {
	const turn = Math.floor(t / FLOCK_EVERY),
		p = (t - turn * FLOCK_EVERY) / FLOCK_CROSS;
	if (p >= 1) return null;
	const right = turn % 2 === 0,
		[top, bottom] = life.skyBand,
		y = top + (bottom - top) * (0.25 + 0.6 * seeded(turn + 40));
	return {
		x: -640 + (life.width + 1280) * (right ? p : 1 - p),
		y: y - Math.sin(p * Math.PI) * 60,
		direction: right ? 1 : -1,
	};
}
/** Wing beat with short glides, -1 (down) .. 1 (up). */
export const wingBeat = (t: number, i: number) => {
	const phase = t * 6.4 + i * 1.7,
		glide = Math.max(0, Math.sin(t * 0.9 + i * 0.6));
	return Math.sin(phase) * (1 - 0.75 * glide) + 0.25 * glide;
};
/** Crown sway in picture px at the crown's top; gusts roll through the row of palms. */
export const palmSway = (t: number, i: number) =>
	(Math.sin(t * 1.25 + i * 0.9) * 0.65 + Math.sin(t * 2.9 + i * 2.1) * 0.35) *
	(5 + 4 * Math.max(0, Math.sin(t * 0.33 + i * 0.4)));

/** Position, size, alpha of one airborne particle, in fractions of the picture. */
export function driftAt(kind: Drift, i: number, t: number) {
	const a = seeded(i * 3 + 1),
		b = seeded(i * 3 + 2),
		c = seeded(i * 3 + 3),
		life = kind === 'petals' ? 11 + c * 6 : kind === 'embers' ? 5 + c * 4 : 8 + c * 6,
		p = wrap(t / life + b, 1),
		fade = Math.min(1, p * 6, (1 - p) * 5);
	if (kind === 'petals')
		return {
			x: wrap(a + p * 0.16 + Math.sin(p * 9 + i) * 0.018, 1),
			y: -0.04 + p * 1.08,
			size: 0.7 + c * 0.6,
			rotation: p * 9 + i,
			flip: Math.cos(p * 14 + i),
			alpha: fade * 0.95,
		};
	const rise = kind === 'embers' ? 0.75 : kind === 'wisps' ? 0.28 : 0.16;
	return {
		x: wrap(a + Math.sin(p * 6 + i) * (kind === 'embers' ? 0.012 : 0.022) + p * 0.03, 1),
		y: (kind === 'dust' ? 0.25 + b * 0.8 : kind === 'wisps' ? 0.35 + b * 0.7 : 1.02) - p * rise,
		size: 0.6 + c * 0.9,
		rotation: 0,
		flip: 1,
		alpha: fade * (kind === 'dust' ? 0.55 : 0.55 + 0.45 * Math.sin(t * (3 + c * 4) + i)),
	};
}

/** Sparks over a fire bowl: rise, drift and burn out. `life` 0..1. */
export function emberAt(t: number, i: number, lamp: number) {
	const clock = t / (1.3 + seeded(i + lamp * 9) * 1.4) + seeded(i * 3 + lamp * 7),
		life = clock % 1,
		side = seeded(Math.floor(clock) * 5 + i + lamp * 31) - 0.5;
	return {
		x: side * 40 + Math.sin(life * 5 + i * 2) * 10,
		y: -20 - life * 135,
		size: 1.6 * (1 - life) ** 0.6 * Math.min(1, life * 8),
		life,
	};
}
