/**
 * Win screens v7 (Figma section 11932:158358 "Win screens", 2026-12-09): the bonus-won look on
 * every win tier. Tier-coloured wings either side of the blue hexagon banner, the shared WIN mark
 * on it, the tier word above and the frame_1 plate below with the live amount. Layers were built
 * by tools/restyle/build-wins-v7.py at their Figma boxes @2x (1200x670 stage). Boxes are listed
 * in each tier's Figma draw order (first = bottom): Wild, Legendary and Max tuck the tier word
 * under the banner, the others lay it on top. The banner and plate are the bonus-v7 files; Sweet
 * alone has its own (sky-tinted) banner. The stage dim (Figma: black 60%) is drawn in code.
 */
export const WIN_STAGE = { width: 1200, height: 670 } as const;
export const WIN_LAYER_ROOT = './assets/the-gates/wins-v7/';
const SHARED_ROOT = './assets/the-gates/bonus-v7/';
export const WIN_AMOUNT_PLATE = `${SHARED_ROOT}spins-plate.webp`;
/** Figma frame 427321262: black at 60% over the whole game. */
export const WIN_DIM_ALPHA = 0.6;
export type WinArtKey = 'sweet' | 'wild' | 'epic' | 'mythic' | 'legendary' | 'max';
export type WinLayerName =
	| 'amount-plate'
	| 'wing-left'
	| 'wing-right'
	| 'banner'
	| 'text-tier'
	| 'text-win';
export type WinLayer = { name: WinLayerName; x: number; y: number; width: number; height: number };
type Box = [WinLayerName, number, number, number, number];
const PLATE: Box = ['amount-plate', 391, 486, 420, 90];
const BANNER: Box = ['banner', 302, 261.59, 600, 233.82];
const WIN: Box = ['text-win', 390, 300, 420, 150];
const WINGS: Box[] = [
	['wing-left', 163, 207, 267, 276],
	['wing-right', 770, 209, 267, 276],
];
/** Plate and wings first, then the words on/around the banner in Figma's order. */
const tier = (title: Box, under: boolean, wings = WINGS, win = WIN): WinLayer[] =>
	[PLATE, ...wings, ...(under ? [title, BANNER, win] : [BANNER, win, title])].map(
		([name, x, y, width, height]) => ({ name, x, y, width, height }),
	);

export const WIN_LAYERS: Record<WinArtKey, WinLayer[]> = {
	sweet: tier(['text-tier', 318, 114, 564, 235], false),
	wild: tier(['text-tier', 333, 118, 527, 220], true, WINGS, ['text-win', 407, 306, 393, 141]),
	epic: tier(['text-tier', 342, 121, 509, 212], false),
	mythic: tier(['text-tier', 277, 112, 640, 250], false),
	legendary: tier(['text-tier', 203, 85, 798, 285], true),
	max: tier(['text-tier', 243, 48, 733, 327], true, [
		['wing-left', 73, 65, 398, 412],
		['wing-right', 714, 55, 401, 414],
	]),
};
export const winLayerSrc = (art: WinArtKey, name: WinLayerName) =>
	name === 'amount-plate'
		? WIN_AMOUNT_PLATE
		: name === 'banner'
			? art === 'sweet'
				? `${WIN_LAYER_ROOT}sweet/banner.webp`
				: `${SHARED_ROOT}banner.webp`
			: name === 'text-win'
				? `${WIN_LAYER_ROOT}text-win.webp`
				: `${WIN_LAYER_ROOT}${art}/${name}.webp`;
/** Literal file list for the packager and warm-up. */
export const WIN_LAYER_FILES = [
	...new Set(
		(Object.keys(WIN_LAYERS) as WinArtKey[]).flatMap((art) =>
			WIN_LAYERS[art].map((layer) => winLayerSrc(art, layer.name)),
		),
	),
];
/**
 * Coins burst from the banner's two hexagon tips (stage units), where v6 had its gems.
 * The tips are the banner box's ends at its vertical centre, pulled in to the drawn point.
 */
export const WIN_COIN_ORIGINS = [
	{ x: 302 + 30, y: 261.59 + 233.82 / 2, side: -1 },
	{ x: 902 - 30, y: 261.59 + 233.82 / 2, side: 1 },
] as const;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (p: number) => 1 - (1 - p) ** 3;
/** Overshoots ~10% then settles: entrances that land with weight. */
const easeBack = (p: number) => {
	const c = 1.70158;
	return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2;
};
const phase = (age: number, delay: number, duration: number) => clamp((age - delay) / duration);

/** Entrance timings (ms from the screen opening). */
export const WIN_ENTRY = {
	dim: [0, 320],
	banner: [120, 460],
	tier: [200, 620],
	win: [360, 620],
	wings: [420, 700],
	plate: [700, 380],
} as const;

export type LayerFrame = {
	x: number;
	y: number;
	scaleX: number;
	scaleY: number;
	rotation: number;
	alpha: number;
};
const rest: LayerFrame = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, alpha: 1 };

/** The stage dim's opacity at `age`: fades in with the screen. */
export const winDimAlpha = (age: number, reduced = false) =>
	WIN_DIM_ALPHA * (reduced ? clamp(age / 160) : easeOut(phase(age, WIN_ENTRY.dim[0], WIN_ENTRY.dim[1])));

/**
 * One layer's offset from its Figma pose at `age` ms: the entrance, then a gentle idle loop.
 * Offsets are in stage units; rotation in radians about the layer's pivot (see `winLayerPivot`).
 * Reduced motion: the Figma pose, fading in.
 */
export function winLayerFrame(name: WinLayerName, age: number, reduced = false): LayerFrame {
	if (reduced) return { ...rest, alpha: clamp(age / 160) };
	const t = age / 1000;
	const at = (key: keyof typeof WIN_ENTRY) => phase(age, WIN_ENTRY[key][0], WIN_ENTRY[key][1]);
	switch (name) {
		case 'banner': {
			// Unrolls from its centre, then breathes a little.
			const p = at('banner');
			const b = 1 + 0.012 * Math.sin(t * 2.4) * p;
			return { ...rest, alpha: clamp(p * 3), scaleX: (0.15 + 0.85 * easeBack(p)) * b, scaleY: (0.85 + 0.15 * easeOut(p)) * b };
		}
		case 'text-tier': {
			// Drops in from above the stage, lands with a squash, then floats.
			const p = at('tier');
			return { ...rest, alpha: clamp(p * 4), y: -560 * (1 - easeBack(p)) + 3 * Math.sin(t * 2.2) * p, scaleX: 1 + 0.02 * Math.sin(t * 2.2) * p, scaleY: 1 + 0.02 * Math.sin(t * 2.2) * p };
		}
		case 'text-win': {
			// Rises from below the stage, then beats.
			const p = at('win');
			const pulse = 1 + 0.035 * Math.max(0, Math.sin(t * 3.2)) * p;
			return { ...rest, alpha: clamp(p * 4), y: 620 * (1 - easeBack(p)), scaleX: pulse, scaleY: pulse };
		}
		case 'wing-left':
		case 'wing-right': {
			// Unfold from folded against the banner, then flap slowly.
			const side = name === 'wing-left' ? -1 : 1;
			const p = at('wings');
			const flap = 0.07 * Math.sin(t * 3) * clamp(p * 2);
			const s = 0.35 + 0.65 * easeBack(p);
			return { ...rest, alpha: clamp(p * 3), rotation: side * (-0.9 * (1 - easeBack(p)) + flap), scaleX: s, scaleY: s };
		}
		case 'amount-plate': {
			const p = at('plate');
			const s = 0.6 + 0.4 * easeBack(p);
			return { ...rest, alpha: clamp(p * 2.5), scaleX: s, scaleY: s };
		}
	}
}

/**
 * Pivot inside each layer box (0-1) for scale/rotation: wings hinge where they meet the banner,
 * everything else from its own centre.
 */
export function winLayerPivot(name: WinLayerName | 'glow') {
	if (name === 'wing-left') return { x: 0.92, y: 0.8 };
	if (name === 'wing-right') return { x: 0.08, y: 0.8 };
	return { x: 0.5, y: 0.5 };
}

/** Contain the stage in the viewport (portrait keeps the central 940 units, wings may crop). */
export function winStageFit(width: number, height: number) {
	const visible = width < height ? 940 : WIN_STAGE.width;
	const scale = Math.min(width / visible, height / WIN_STAGE.height);
	return {
		scale,
		x: width / 2 - (WIN_STAGE.width / 2) * scale,
		y: height / 2 - (WIN_STAGE.height / 2) * scale,
	};
}
