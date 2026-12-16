/** Shared logical-stage geometry for HTML controls and Pixi stat cards. */
export const PORTRAIT_LAYOUT = {
	width: 360,
	height: 628,
	boardTop: 166,
	boardHeight: 247,
	bonusTop: 106,
	cardHeight: 48,
	boardCardGap: 8,
	hudTop: 487,
	hudHeight: 75,
	metricsTop: 580,
	metricsHeight: 45,
	controlGap: 18,
} as const;
export type PanelBox = { x: number; y: number; width: number; height: number };
const box = (x: number, y: number, width: number, height: number): PanelBox => ({
	x,
	y,
	width,
	height,
});
/** No screen-pixel heuristics: the same stage scale drives DOM and canvas layout. */
export function statPanelLayout(width: number, boardBottom: number, bonus: boolean) {
	const portrait = width === 360,
		compact = width === 800;
	if (portrait) {
		const y = boardBottom + PORTRAIT_LAYOUT.boardCardGap;
		return {
			portrait,
			compact,
			tumbles: box(8, y, 165, PORTRAIT_LAYOUT.cardHeight),
			multiplier: box(187, y, 165, PORTRAIT_LAYOUT.cardHeight),
			freeSpins: box(8, PORTRAIT_LAYOUT.bonusTop, 165, PORTRAIT_LAYOUT.cardHeight),
			totalWin: box(187, PORTRAIT_LAYOUT.bonusTop, 165, PORTRAIT_LAYOUT.cardHeight),
		};
	}
	if (compact) {
		const height = bonus ? 40 : 64;
		return {
			portrait,
			compact,
			tumbles: box(10, bonus ? 84 : 90, 130, height),
			multiplier: box(10, bonus ? 130 : 163, 130, height),
			freeSpins: box(10, 176, 130, 40),
			totalWin: box(10, 222, 130, 40),
		};
	}
	return {
		portrait,
		compact,
		// Board v2 (Figma 11869:52608): the two frame_1 210x130 instances, stacked edge to edge
		// (the design has MULTIPLIER 1 unit right; kept in one column under the logo).
		tumbles: box(13, 154, 197, 120),
		multiplier: box(13, 274, 197, 120),
		// Raised in bonus so the bonus Sefi has room to stand (and flip) under TOTAL WIN; up 58 more
		// for the 20% bigger cat (user 2026-12-10), whose ears now reach y ~308.
		freeSpins: box(1000, 60, 175, 115),
		totalWin: box(1000, 182, 175, 115),
	};
}
