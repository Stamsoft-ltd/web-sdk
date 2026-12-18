import { PORTRAIT_LAYOUT } from './panelLayout.ts';

/** Native frame opening, measured without editing the source PNG (1494 × 1052). */
/**
 * Board v2 (Figma 11869:52608 base game, 2026-12-08). The board host stays the old 777x574 box at
 * (209, 9) so the rest of the stage keeps its places; everything below is measured from it.
 * The frame art ("Ornate Gold and Blue Gemstone Frame", 11869:55362) is 771x595 at (217, -9),
 * so it reaches above and inside the host box.
 */
export const BOARD_FRAME_BOX = {
	left: (217 - 209) / 777,
	top: (-9 - 9) / 574,
	width: 771 / 777,
	height: 595 / 574,
};
/** Reel bed (Group 265 / Rectangle 355): 689.26x475.33 at (257.70, 56.50), radius 17.3, 3.844 black rim. */
export const BOARD_WINDOW = {
	left: (257.702 - 209) / 777,
	top: (56.499 - 9) / 574,
	width: 689.26 / 777,
	height: 475.334 / 574,
};
export const BOARD_BED = { radius: 17.3, rim: 3.844, fill: 0x0d223f } as const;
/**
 * The 6x5 symbol grid (Frame 427321662): 673x448 at (267, 69). The design's 4-unit gap is cut to 2
 * (user 2026-12-08: "spacing between should be reduced"); the cards grow into it.
 */
export const BOARD_CELLS = {
	left: (267 - 209) / 777,
	top: (69 - 9) / 574,
	width: 673 / 777,
	height: 448 / 574,
	gapX: 2 / 777,
	gapY: 2 / 574,
};

/**
 * Below this scale the 1200x680 desktop stage is unreadable (its 9px HUD labels fall under ~6px), so a
 * short or small landscape window — Stake's Popout S/L included — gets the 800x360 compact stage
 * (R-10/R-13, review 2026-12-17; replaces "short desktop windows never switch").
 */
export const DESKTOP_MIN_SCALE = 0.7;
const desktopScale = (w: number, h: number) => Math.min(w / 1200, (h - 14) / 680);

/** Desktop source + requested portrait / right-sidebar landscape adaptations. */
export function fitFigmaLayout(
	viewportWidth: number,
	viewportHeight: number,
	mobileDevice = false,
) {
	const portrait = viewportWidth / Math.max(1, viewportHeight) < 1;
	const compact =
		!portrait &&
		(mobileDevice || desktopScale(viewportWidth, viewportHeight) < DESKTOP_MIN_SCALE);
	const width = portrait ? 360 : compact ? 800 : 1200;
	const height = portrait ? PORTRAIT_LAYOUT.height : compact ? 360 : 680;
	const scale = Math.max(0, Math.min(viewportWidth / width, (viewportHeight - 14) / height));
	const introHeight = portrait ? 740 : compact ? 340 : height;
	const introScale = Math.max(0, Math.min(scale, (viewportHeight - 14) / introHeight));
	return { portrait, compact, width, height, scale, introScale };
}
