/** Entry presentation only; never owns wallet, wagers, or outcomes. */
export const WELCOME_ROTATION_MS = 3000;
export const WELCOME_CARDS = [
	{ value: 'CASCADING WINS', text: 'INTRO CASCADING COPY' },
	{ value: 'INTRO MAX WIN TITLE', text: 'INTRO MAX WIN COPY' },
	{ value: 'THREE BONUS MODES', text: 'INTRO BONUS MODES COPY' },
] as const;

/**
 * Splash v4 (Figma 11988:15053 "Splash screen v2", user 2026-12-11) on its 1200x670 stage: three
 * temple gates with their art panels drawn in (the middle one with the max-win medallion's bulbs round
 * the live "25,000×"), board symbols cascading on the left gate, the tilted Key on the right;
 * since 2026-12-22 the pictures play (gpuSplashLife.ts) in front of the living base-game terrace;
 * gold titles and copy under each panel, the logo above, the continue plate below and Sefi in the
 * bottom-right corner. Boxes are the Figma nodes' own; art built by tools/restyle/build-splash-v4.py.
 */
export const SPLASH_ROOT = './assets/the-gates/splash-v4/';
type SplashArt = { src: string; x: number; y: number; width: number; height: number };
export type SplashCard = {
	frame: string;
	box: { x: number; y: number; width: number; height: number };
	/** A separate panel layer under the illustration (v3); v4 gates carry their panel. */
	panel?: SplashArt;
	illus?: SplashArt;
	textX: number;
	titleY: number;
	copyY: number;
	figure?: { text: string; y: number };
};
export const SPLASH_GATES: readonly SplashCard[] = [
	{
		frame: 'gate-left',
		box: { x: 31, y: 174, width: 365, height: 405 },
		textX: 210,
		titleY: 392,
		copyY: 432,
	},
	{
		frame: 'gate-center',
		box: { x: 354, y: 159, width: 388, height: 430 },
		illus: { src: 'illus-maxwin', x: 405, y: 164, width: 281, height: 277 },
		textX: 545,
		titleY: 392,
		copyY: 432,
		figure: { text: '25,000×', y: 276 },
	},
	{
		frame: 'gate-right',
		box: { x: 701, y: 174, width: 365, height: 405 },
		illus: { src: 'illus-key', x: 789.1, y: 232.99, width: 182.589, height: 162.79 },
		textX: 880,
		titleY: 392,
		copyY: 432,
	},
];
/** The gates' picture windows, in each gate's own space (measured in the gate art). */
export const SPLASH_WINDOWS = [
	{ left: 85.5, right: 273, top: 67, bottom: 210.5 },
	{ left: 87.5, right: 295.5, top: 67.5, bottom: 220 },
	{ left: 85.5, right: 273, top: 67, bottom: 210.5 },
] as const;
/** Cascade gate: the design's three spots [x, y, icon width] and the trios that tumble through them. */
export const SPLASH_CASCADE = {
	spots: [
		[130, 112, 98],
		[225, 113.5, 98],
		[175, 168.5, 98],
	],
	sets: [
		['RED_GEM', 'BLUE_GEM', 'GREEN_GEM'],
		['GUARDIAN_MASK', 'SACRED_EYE', 'SUN_MEDALLION'],
		['PURPLE_GEM', 'AMBER_GEM', 'CRYSTAL_ORB'],
	],
} as const;
/** Every splash v4 file, for the loading warm-up and the package list. */
export const SPLASH_FILES = [
	...new Set([
		'continue-plate',
		...SPLASH_GATES.flatMap((g) => [
			g.frame,
			...(g.panel ? [g.panel.src] : []),
			...(g.illus ? [g.illus.src] : []),
		]),
	]),
].map((name) => `${SPLASH_ROOT}${name}.webp`);
export const SPLASH_TITLE = { size: 25, width: 270 } as const;
export const SPLASH_COPY = { size: 15, width: 220 } as const;
/** The logo art's ink box inside the design's logo node (417,6 265x199, object-cover). */
export const SPLASH_LOGO = { x: 421, y: 30, width: 257, height: 149 } as const;
export const SPLASH_PLATE = { x: 401, y: 578, width: 288, height: 70, size: 19, fillY: -5.5 } as const;
/**
 * Sefi's corner on the splash. The live base-game video plays here and flies to its in-game box
 * when the player continues (user, 2026-12-07). Matched to the v4 design still's INK (1009,440 to
 * 1169,626 in its 220 node at 980,425): same ink height, feet line and centre (the video frames
 * Sefi differently from the still), so the box is the video's height-limited square.
 */
export const SPLASH_MASCOT = { x: 990, y: 434, width: 193, height: 193 } as const;
/** Portrait shows one gate at a time, this wide, under the logo. */
export const SPLASH_PORTRAIT_GATE = { x: 30, y: 172, width: 300 } as const;

export function welcomeSlide(index: number, direction: number) {
	const count = WELCOME_CARDS.length;
	return (((index + direction) % count) + count) % count;
}

export function welcomeSwipe(dx: number, dy: number) {
	return Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.2 ? (dx < 0 ? 1 : -1) : 0;
}

export function fitWelcome(width: number, height: number) {
	const portrait = width < height;
	const compact = !portrait && height < 540;
	// Landscape (wide or compact) shows the whole Figma stage; portrait its own 360x600 column.
	const frameWidth = portrait ? 360 : 1200;
	const frameHeight = portrait ? 600 : 670;
	return {
		portrait,
		compact,
		width: frameWidth,
		height: frameHeight,
		scale: Math.max(0.01, Math.min(width / frameWidth, height / frameHeight, 1.6)),
	};
}

export function startWelcomeRotation(
	advance: () => void,
	clock: Pick<typeof globalThis, 'setInterval' | 'clearInterval'> = globalThis,
) {
	const timer = clock.setInterval(advance, WELCOME_ROTATION_MS);
	return () => clock.clearInterval(timer);
}
