/**
 * Bonus screens v8 (Figma 11948:6133 "Bonus popups · win-screen style", 2026-12-09): "YOU WON
 * <TIER> BONUS" in the win-screen look: tier-coloured wings either side of the blue hexagon
 * banner, YOU WON on top, the tier word above the banner, BONUS on it and the frame_1 plate
 * below. The same layers dress the bonus summary (BONUS COMPLETE + total win, drawn live).
 * Built by tools/restyle/build-bonus-v7.py at each Figma box @2x (1200x670 stage). Boxes are in
 * Figma draw order (first = bottom): Super and Normal put the wings under everything, Hidden
 * lays its wings over the banner. The plate sits at the bottom of the stack in every tier.
 */
import { winLayerFrame, winLayerPivot, type LayerFrame } from './winLayers.ts';
import type { ArtTier } from './art.ts';

export const BONUS_LAYER_ROOT = './assets/the-gates/bonus-v7/';
export type BonusLayerName =
	| 'wing-left'
	| 'wing-right'
	| 'text-you-won'
	| 'text-tier'
	| 'banner'
	| 'text-bonus'
	| 'spins-plate';
export type BonusLayer = { name: BonusLayerName; x: number; y: number; width: number; height: number };
type Box = [BonusLayerName, number, number, number, number];
const layers = (boxes: Box[]): BonusLayer[] =>
	boxes.map(([name, x, y, width, height]) => ({ name, x, y, width, height }));
const YOU_WON: Box = ['text-you-won', 435, 62, 330, 68];
const BANNER: Box = ['banner', 302, 261.59, 600, 233.82];
const BONUS: Box = ['text-bonus', 390, 300, 420, 150];
const PLATE: Box = ['spins-plate', 391, 486, 420, 90];

export const BONUS_LAYERS: Record<ArtTier, BonusLayer[]> = {
	normal: layers([
		PLATE,
		['wing-left', 164, 203, 279, 288],
		['wing-right', 760, 205, 279, 288],
		YOU_WON,
		['text-tier', 301, 159, 599, 168],
		BANNER,
		BONUS,
	]),
	super: layers([
		PLATE,
		['wing-left', 163, 207, 267, 276],
		['wing-right', 770, 209, 267, 276],
		YOU_WON,
		['text-tier', 328, 156, 545, 153],
		BANNER,
		BONUS,
	]),
	hidden: layers([
		PLATE,
		YOU_WON,
		BANNER,
		['wing-left', 174, 215, 237.23, 260],
		['wing-right', 790, 215, 237.23, 260],
		['text-tier', 321, 160, 550, 155],
		BONUS,
	]),
};
const SHARED = new Set<BonusLayerName>(['text-you-won', 'banner', 'text-bonus', 'spins-plate']);
export const bonusLayerSrc = (tier: ArtTier, name: BonusLayerName) =>
	SHARED.has(name) ? `${BONUS_LAYER_ROOT}${name}.webp` : `${BONUS_LAYER_ROOT}${tier}/${name}.webp`;
/** Literal file list for the packager and warm-up. */
export const BONUS_LAYER_FILES = [
	...new Set(
		(Object.keys(BONUS_LAYERS) as ArtTier[]).flatMap((tier) =>
			BONUS_LAYERS[tier].map((layer) => bonusLayerSrc(tier, layer.name)),
		),
	),
];

/**
 * Motion: the win-screen choreography. "YOU WON" drops in first, the tier word follows it down,
 * BONUS rises from below like WIN, and the spins plate pops in like the amount plate.
 */
export function bonusLayerFrame(name: BonusLayerName, age: number, reduced = false): LayerFrame {
	switch (name) {
		case 'text-you-won':
			return winLayerFrame('text-tier', age + 120, reduced);
		case 'text-tier':
			return winLayerFrame('text-tier', age - 60, reduced);
		case 'text-bonus':
			return winLayerFrame('text-win', age, reduced);
		case 'spins-plate':
			return winLayerFrame('amount-plate', age, reduced);
		default:
			return winLayerFrame(name, age, reduced);
	}
}
export const bonusLayerPivot = (name: BonusLayerName) =>
	winLayerPivot(name === 'wing-left' || name === 'wing-right' ? name : 'glow');
