/**
 * What each symbol does when it pays, and (smaller) now and then while the board rests (user 2026-12-22;
 * review: "Poor animations" — every symbol used to share one 7% pulse). Pure maths over icon pixels:
 * the icons are 440x360, and gpuClusterSymbols.ts bends a mesh of them with `bend`.
 */
import type { SymbolName } from './contract';
export const ICON = { width: 440, height: 360 } as const;
/** Eye parts, measured on icons/eye.webp. */
export const EYE = {
	iris: { x: 223.5, y: 167.5, r: 41 },
	opening: [
		135, 166, 163, 151, 188, 138, 201, 133, 245, 133, 253, 138, 276, 153, 304, 171, 286, 176, 266, 190,
		246, 202, 222, 210, 196, 209, 170, 203, 149, 194, 139, 178,
	],
} as const;
/** The sun's disc (rays turn behind it) and the fire orb's glass, measured on their icons. */
export const SUN_DISC = { x: 222, y: 185, r: 98 } as const;
export const ORB_GLASS = { x: 220, y: 169, r: 82 } as const;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ramp = (v: number, a: number, b: number) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};
export type Gesture = {
	scaleX: number;
	scaleY: number;
	rotation: number;
	x: number;
	y: number;
	/** Point the whole icon scales and turns about, icon px. */
	pivot: [number, number];
	/** Additive copy of the icon, 0..1. */
	flash: number;
	/** Wing angle in radians, outward and up (scarab, fire orb). */
	flap: number;
	/** Side-to-side jelly, icon px at the crown. */
	jelly: number;
	/** Petals opening, fraction of radius (Wild). */
	bloom: number;
	/** Eye: iris offset px and lid 0 open .. 1 shut. */
	look: number;
	lid: number;
	/** Sun rays. */
	rays: number;
	/** Flame wave strength inside the orb, px. */
	flame: number;
	phase: number;
};
const still = (): Gesture => ({
	scaleX: 1, scaleY: 1, rotation: 0, x: 0, y: 0, pivot: [220, 180], flash: 0, flap: 0, jelly: 0,
	bloom: 0, look: 0, lid: 0, rays: 0, flame: 0, phase: 0,
});
/** `p` 0..1 through the gesture; `k` 1 for a win, less for a resting symbol. Rests at both ends. */
export function symbolGesture(name: SymbolName, p: number, k = 1): Gesture {
	const g = still();
	if (p <= 0 || p >= 1) return g;
	const e = ramp(p, 0, 0.14) * (1 - ramp(p, 0.82, 1)),
		beat = (n: number) => Math.sin(p * Math.PI * 2 * n),
		win = k >= 1;
	g.phase = p;
	g.flash = e * k * (0.2 + 0.2 * Math.max(0, beat(2)));
	switch (name) {
		case 'GUARDIAN_MASK': {
			const flap = Math.abs(beat(win ? 2 : 1.5));
			g.flap = e * k * 0.5 * flap;
			g.y = -e * k * 16 * flap;
			g.scaleX = g.scaleY = 1 + e * k * 0.06;
			break;
		}
		case 'CRYSTAL_ORB': {
			g.flap = e * k * 0.42 * Math.abs(beat(1.5));
			g.flame = e * (4 + 5 * k);
			g.scaleX = g.scaleY = 1 + e * k * 0.09 * (0.6 + 0.4 * beat(3));
			g.flash = e * k * (0.25 + 0.25 * Math.abs(beat(2.5)));
			break;
		}
		case 'SACRED_EYE': {
			g.look = 26 * (ramp(p, 0.06, 0.18) * -1 + ramp(p, 0.36, 0.52) * 2 - ramp(p, 0.74, 0.9));
			g.lid = Math.max(0, 1 - Math.abs(p - 0.29) / 0.075, 1 - Math.abs(p - 0.68) / 0.075);
			g.scaleX = g.scaleY = 1 + e * k * 0.09;
			break;
		}
		case 'SUN_MEDALLION': {
			// A win spins the rays a whole turn; a resting sun rocks one ray and back, so nothing jumps.
			g.rays = win ? Math.PI * 2 * ramp(p, 0.02, 0.98) : Math.sin(p * Math.PI) * 0.7;
			g.scaleX = g.scaleY = 1 + e * k * (0.07 + 0.05 * beat(2));
			g.pivot = [222, 185];
			break;
		}
		case 'RUNE_CHALICE': {
			g.pivot = [217, 40];
			g.rotation = k * 0.3 * Math.sin(p * Math.PI * 4) * (1 - p) * ramp(p, 0, 0.1);
			g.scaleX = g.scaleY = 1 + e * k * 0.06;
			break;
		}
		case 'KEY': {
			g.pivot = [226, 60];
			g.rotation = k * 0.24 * Math.sin(p * Math.PI * 4) * (1 - p) * ramp(p, 0, 0.1);
			break;
		}
		case 'RED_GEM': {
			// Lub-dub, twice.
			const q = (p * 2) % 1,
				thump = Math.exp(-(((q - 0.16) / 0.075) ** 2)) + 0.7 * Math.exp(-(((q - 0.42) / 0.085) ** 2));
			g.scaleX = 1 + e * k * 0.22 * thump;
			g.scaleY = 1 + e * k * 0.17 * thump;
			g.flash = e * k * 0.45 * thump;
			break;
		}
		case 'BLUE_GEM': {
			// A water drop: hops, squashes on contact, wobbles.
			const hop = Math.max(0, Math.sin(Math.min(1, p / 0.42) * Math.PI)),
				after = Math.max(0, p - 0.42);
			g.pivot = [220, 320];
			g.y = -k * 22 * hop;
			g.scaleY = 1 + k * (0.1 * hop - 0.2 * Math.exp(-after * 9) * Math.cos(after * 44) * (after > 0 ? 1 : 0));
			g.scaleX = 2 - g.scaleY;
			g.jelly = e * k * 12 * beat(2.5);
			break;
		}
		case 'GREEN_GEM': {
			// Turns once about its upright axis like a cut stone on a stand.
			const turn = win ? Math.PI * 2 * ramp(p, 0.06, 0.82) : 0.75 * Math.sin(p * Math.PI * 2) * e,
				c = Math.cos(turn);
			g.scaleX = Math.sign(c || 1) * Math.max(0.06, Math.abs(c)) * (1 + e * k * 0.08);
			g.scaleY = 1 + e * k * 0.08;
			g.flash = e * (k * 0.12 + 0.6 * (1 - Math.abs(c)));
			break;
		}
		case 'PURPLE_GEM': {
			// Rolls aside and back; one roll each way matches the distance.
			g.x = k * 44 * Math.sin(p * Math.PI * 2) * e;
			g.rotation = g.x / 52;
			g.scaleX = g.scaleY = 1 + e * k * 0.08;
			break;
		}
		case 'AMBER_GEM': {
			const hops = win ? 2 : 1,
				q = (p * hops) % 1,
				hop = Math.sin(q * Math.PI);
			g.pivot = [220, 302];
			g.y = -k * 30 * hop * e;
			g.scaleY = 1 + e * k * (0.12 * hop - 0.13 * (1 - Math.min(1, hop * 3)));
			g.scaleX = 2 - g.scaleY;
			g.rotation = k * 0.09 * Math.sin(p * Math.PI * 2 * hops) * e;
			break;
		}
		case 'WILD': {
			g.bloom = e * k * (0.1 + 0.07 * beat(2));
			g.scaleX = g.scaleY = 1 + e * k * 0.05;
			g.flash = e * k * (0.18 + 0.3 * Math.abs(beat(2)));
			break;
		}
	}
	return g;
}
/** Moves one icon vertex for the bending parts of a gesture (wings, jelly, petals). */
export function bend(name: SymbolName, g: Gesture, x: number, y: number): [number, number] {
	if (g.flap && (name === 'GUARDIAN_MASK' || name === 'CRYSTAL_ORB')) {
		const [sx, sy, reach] = name === 'GUARDIAN_MASK' ? [158, 215, 40] : [142, 205, 46],
			left = x < ICON.width / 2,
			px = left ? sx : ICON.width - sx,
			out = left ? px - x : x - px;
		if (out > 0 && y > 60 && y < 300) {
			const a = g.flap * Math.min(1, out / reach) * (left ? 1 : -1),
				dx = x - px,
				dy = y - sy;
			return [px + dx * Math.cos(a) - dy * Math.sin(a), sy + dx * Math.sin(a) + dy * Math.cos(a)];
		}
	}
	if (g.jelly) {
		const up = clamp((320 - y) / 280);
		return [x + g.jelly * up * up, y];
	}
	if (g.bloom && name === 'WILD') {
		// Petals only: the WILD plaque (y > 262) stays put and readable.
		const hold = 1 - ramp(y, 215, 262),
			dx = x - 220,
			dy = y - 162,
			wave = 1 + 0.5 * Math.sin(Math.atan2(dy, dx) * 3 + g.phase * 14);
		return [x + dx * g.bloom * hold * wave, y + dy * g.bloom * hold * wave];
	}
	return [x, y];
}

/** Resting board: every IDLE_EVERY ms another symbol stirs for IDLE_MS. */
export const IDLE_EVERY = 620;
export const IDLE_MS = 1500;
export const IDLE_STRENGTH = 0.5;
export function idleGestures(now: number, count = 30) {
	const active = new Map<number, number>(),
		slot = Math.floor(now / IDLE_EVERY);
	for (let n = slot; n > slot - Math.ceil(IDLE_MS / IDLE_EVERY) - 1; n--) {
		const p = (now - n * IDLE_EVERY) / IDLE_MS;
		if (p <= 0 || p >= 1) continue;
		// A stride co-prime with 30 plus a slow shuffle: never the same cell twice in a row.
		active.set((((n * 11 + Math.floor(n / 30) * 7) % count) + count) % count, p);
	}
	return active;
}
