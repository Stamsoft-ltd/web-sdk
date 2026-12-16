/**
 * Gate portal v6 (Figma 11901:24242 "Multiplier +25× · v6 style", 2026-12-08): the gold ring with
 * blue inlays and four symbol gems over a dark ray disc replaces the old lifebuoy rim + swirl in
 * every gate (base and bonus tiers). A "+N×" award sits on the design's blue plaque; the value
 * is drawn live (the design's text layer is not shipped).
 *
 * Boxes are design units in the 320x320 layer frame, centred on (160, 160). The ring spans 310
 * units where the rig's lifebuoy spanned 340, so one design unit is drawn MULT_RING_SCALE rig units.
 */
export const MULT_RING_ROOT = './assets/the-gates/multiplier-v6/';
export type MultRingLayer = 'disc' | 'ring' | 'gems' | 'sparkles';
export const MULT_RING_LAYERS: Record<MultRingLayer | 'plaque', [number, number, number, number]> = {
	disc: [41, 41, 238.5, 238.5],
	ring: [7, 10.5, 310, 309.5],
	gems: [7, 8, 308, 308.5],
	plaque: [65, 121.5, 192, 84.5],
	sparkles: [41.5, 9.5, 235, 269],
};
export const MULT_RING_CENTER = 160;
export const MULT_RING_SCALE = 340 / 310;
/** Draw order inside the portal: disc under the ring, gems on it, sparkles last. */
export const MULT_RING_ORDER: MultRingLayer[] = ['disc', 'ring', 'gems', 'sparkles'];
export const MULT_RING_FILES = [...MULT_RING_ORDER, 'plaque'].map((n) => `${MULT_RING_ROOT}${n}.webp`);
/** Board removal portal (boardPortal.ts): the old swirl restyled to this palette, under the v6
 *  ring (a copy without its centre shade), gems and sparkles. Built by build-board-vortex.py. */
export type BoardPortalLayer = 'vortex' | 'ring' | 'gems' | 'sparkles';
export const BOARD_PORTAL_FILES: Record<BoardPortalLayer, string> = {
	vortex: './assets/the-gates/board-portal/vortex.webp',
	ring: './assets/the-gates/board-portal/ring.webp',
	gems: `${MULT_RING_ROOT}gems.webp`,
	sparkles: `${MULT_RING_ROOT}sparkles.webp`,
};
export const BOARD_PORTAL_ORDER: BoardPortalLayer[] = ['vortex', 'ring', 'gems', 'sparkles'];
/** Plaque nine-slice insets (@2x texture px): keeps its rounded ends when it stretches. */
export const MULT_PLAQUE_SLICE = 46;

/** Box centre relative to the portal centre, and size, in rig units. */
export function multRingBox(name: MultRingLayer | 'plaque') {
	const [x, y, w, h] = MULT_RING_LAYERS[name];
	return {
		x: (x + w / 2 - MULT_RING_CENTER) * MULT_RING_SCALE,
		y: (y + h / 2 - MULT_RING_CENTER) * MULT_RING_SCALE,
		width: w * MULT_RING_SCALE,
		height: h * MULT_RING_SCALE,
	};
}

/**
 * The portal's own life while it is open: the ray disc turns slowly (one turn every 24 s, the
 * old swirl's job) and the sparkles twinkle. Reduced motion: still.
 */
export function multiplierRingFrame(age: number, reduced = false) {
	if (reduced) return { discRotation: 0, sparkles: 1 };
	const s = Math.max(0, age) / 1000;
	return {
		discRotation: (s / 24) * Math.PI * 2,
		sparkles: 0.55 + 0.45 * Math.abs(Math.sin(s * Math.PI * 0.9)),
	};
}
