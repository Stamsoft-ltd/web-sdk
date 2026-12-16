/**
 * Buy menu geometry from Figma 11593:106252: two 525x166 feature cards over three
 * 346x326 bonus cards, 12px gaps, the 228x64 bet stepper underneath.
 * Mystery Extreme adds a fourth bonus card, so the feature cards stretch to half the
 * bonus row (704px, the width portrait already used) to keep both rows flush.
 */
export const BUY_GAP = 12;
/**
 * Buy menu v2 (Figma 11869:54573, 2026-12-08): every card wears the gold frame_1 rim, 10 units
 * outside its face (the card sizes below are the faces).
 */
export const BUY_RIM = 10;
export const BUY_WIDE_CARD = { width: 525, height: 166 };
export const BUY_TALL_CARD = { width: 346, height: 326 };
export const BUY_STEPPER = { width: 228, height: 64 };
/** Room the overlay keeps clear around the menu. */
export const BUY_MARGIN = 24;
/** The screen close button sits in the top-right corner: keep clear of it on one axis. */
export const BUY_CLOSE_CLEARANCE = 60;
export const BUY_MAX_SCALE = 1.6;
export const BUY_BONUS_COUNT = 4;
/** Two feature cards (rims included) span the bonus row: 2 x (366) + 12 - 2 x 10. */
export const BUY_FEATURE_WIDTH = (BUY_TALL_CARD.width + BUY_RIM * 2) * 2 + BUY_GAP - BUY_RIM * 2;
const WIDE_OUTER = BUY_WIDE_CARD.height + BUY_RIM * 2,
	TALL_OUTER = { width: BUY_TALL_CARD.width + BUY_RIM * 2, height: BUY_TALL_CARD.height + BUY_RIM * 2 };

export type BuyLayout = 'landscape' | 'portrait';
export type BuyFit = { layout: BuyLayout; width: number; height: number; scale: number };

/** 2 feature cards in one row, the 4 bonus cards in the next. */
const landscape = {
	width: TALL_OUTER.width * BUY_BONUS_COUNT + BUY_GAP * (BUY_BONUS_COUNT - 1),
	height: WIDE_OUTER + TALL_OUTER.height + BUY_STEPPER.height + 48 + BUY_GAP * 3,
};
/** Narrow screens: feature cards stacked full width, bonus cards 2 + 2. */
const portrait = {
	width: TALL_OUTER.width * 2 + BUY_GAP,
	height: WIDE_OUTER * 2 + TALL_OUTER.height * 2 + BUY_STEPPER.height + 48 + BUY_GAP * 5,
};

export function fitBuyMenu(viewportWidth: number, viewportHeight: number): BuyFit {
	let best: BuyFit | undefined;
	for (const [marginX, marginY] of [
		[BUY_CLOSE_CLEARANCE, BUY_MARGIN],
		[BUY_MARGIN, BUY_CLOSE_CLEARANCE],
	]) {
		const availableWidth = Math.max(0, viewportWidth - marginX * 2);
		const availableHeight = Math.max(0, viewportHeight - marginY * 2);
		for (const [layout, size] of [
			['landscape', landscape],
			['portrait', portrait],
		] as const) {
			const scale = Math.min(
				BUY_MAX_SCALE,
				availableWidth / size.width,
				availableHeight / size.height,
			);
			if (!best || scale > best.scale + 1e-9) best = { layout, ...size, scale };
		}
	}
	return best!;
}
