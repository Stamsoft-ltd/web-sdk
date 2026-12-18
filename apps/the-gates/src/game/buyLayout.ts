/**
 * Buy menu v3 geometry (Figma 12012:6134, 2026-12-17): one 1128x642 gold-rimmed panel with the
 * title and its own close button on top, two 532x118 feature cards, four 262x284 bonus cards and
 * the 1080x124 DEGEN strip. Portrait stacks the same cards into a 580-wide panel.
 */
export const BUY_PANEL = { width: 1128, height: 642 };
export const BUY_PANEL_PORTRAIT = { width: 580, height: 1212 };
export const BUY_FEATURE_CARD = { width: 532, height: 118 };
export const BUY_BONUS_CARD = { width: 262, height: 284 };
export const BUY_DEGEN_STRIP = { width: 1080, height: 124 };
export const BUY_BONUS_COUNT = 4;
/** Room the overlay keeps clear around the panel (its close button is inside it). */
export const BUY_MARGIN = 24;
/** List layout only: the screen close button sits in the top-right corner; keep clear of it on one axis. */
export const BUY_CLOSE_CLEARANCE = 60;
export const BUY_MAX_SCALE = 1.6;

export type BuyLayout = 'landscape' | 'portrait' | 'list';
/**
 * Below this zoom the sheet's smallest copy (the 10px Mystery Extreme disclosure) drops under ~7px
 * on screen, so phones and Stake's popouts get the 'list' layout instead: unscaled rows that scroll
 * (R-13 rule 5, review 2026-12-17: Popout S rendered the sheet at 0.19, copy at ~2px).
 */
export const BUY_MIN_SCALE = 0.74;
export const BUY_LIST_MAX_WIDTH = 520;
export type BuyFit = { layout: BuyLayout; width: number; height: number; scale: number };

export function fitBuyMenu(viewportWidth: number, viewportHeight: number): BuyFit {
	const availableWidth = Math.max(0, viewportWidth - BUY_MARGIN * 2);
	const availableHeight = Math.max(0, viewportHeight - BUY_MARGIN * 2);
	let best: BuyFit | undefined;
	for (const [layout, size] of [
		['landscape', BUY_PANEL],
		['portrait', BUY_PANEL_PORTRAIT],
	] as const) {
		const scale = Math.min(BUY_MAX_SCALE, availableWidth / size.width, availableHeight / size.height);
		if (!best || scale > best.scale + 1e-9) best = { layout, ...size, scale };
	}
	if (best!.scale >= BUY_MIN_SCALE) return best!;
	// The close button owns a corner: keep clear of it along the longer axis.
	const wide = viewportWidth >= viewportHeight;
	const marginX = wide ? BUY_CLOSE_CLEARANCE : BUY_MARGIN;
	const marginY = wide ? BUY_MARGIN : BUY_CLOSE_CLEARANCE;
	return {
		layout: 'list',
		width: Math.max(0, Math.min(BUY_LIST_MAX_WIDTH, viewportWidth - marginX * 2)),
		height: Math.max(0, viewportHeight - marginY * 2),
		scale: 1,
	};
}
