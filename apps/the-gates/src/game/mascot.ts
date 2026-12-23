/**
 * Sefi, the sphinx-cat mascot, right of the board in the desktop layout. She is drawn live
 * from her parts (mascotRig.ts, SefiRig.svelte) everywhere but in the intro of the Super bonus: a one-shot
 * video clip with real alpha (water), after which the live cat takes over again.
 *
 * The clip plays as a DOM <video> rather than a Pixi texture: the base canvas only redraws on demand.
 */
export const MASCOT_ROOT = './assets/the-gates/mascot/';
export type MascotClip = 'base' | BonusClip;
/** Clips that are videos. */
export type BonusClip = 'water';

/**
 * Boxes are stage units in the desktop 1200x680 layout at the size of the first handoffs (idle
 * frame 240x240 at (960, 336), feet (1078, 555)); scaledMascotBox draws them all bigger about the
 * feet. The base box is the idle handoff of 2026-12-22: a 960x960 px frame at 0.25 units per px, so a
 * crop at (x, y) sits at (960 + x/4, 336 + y/4).
 */
/**
 * The bonus intro (7 s) plays this much faster (user, 2026-12-07: "takes too much time"): ~4 s.
 */
export const BONUS_INTRO_RATE = 1.75;
export const MASCOT_CLIPS = {
	/** Her still when the live cat can't draw (no WebGL): crop 750x846 at (90, 38) of the idle frame. */
	base: {
		still: 'sefi-idle-still.webp',
		video: { width: 750, height: 846 },
		box: { left: 982.5, top: 345.5, width: 187.5, height: 211.5 },
	},
	/**
	 * Super bonus: "Gifts of the Nile" water handoff (Sefi_Mascot_v3_Water_Bonus): a 7 s one-shot
	 * over the whole 1200x670 canvas at (0, 0), starting from the v3 idle pose; @2x 2400x1340 frames scaled
	 * 0.8 to 1920x1072. The key is thrown away, a water spout lifts the cat over the reels with lotuses and
	 * a hieroglyph ring, then it rides back and lands with no key, paw down; last frame held.
	 */
	water: {
		webm: 'sefi-water.webm',
		still: 'sefi-water-still.webp',
		mp4: 'sefi-water-stacked.mp4',
		video: { width: 1920, height: 1072 },
		box: { left: 0, top: 0, width: 1200, height: 670 },
		once: true,
		rate: BONUS_INTRO_RATE,
	},
} as const;
/** One-shot clips play from frame 0 in place (no hop) and hold their last frame. */
export const mascotOnce = (clip: MascotClip) => 'once' in MASCOT_CLIPS[clip];
/**
 * Phone portrait (360-wide stage): the base clip stands in the sky right of the logo
 * (logo ends ~x248, y114) with its paws on the board's gold rim (y168-172; at the outer edge, y166, she seemed
 * to fly: user 2026-12-23), drawn
 * 0.144 units per video px (= 108x122), the most that fits between the logo and the stage edge. In portrait bonuses the FREE SPINS / TOTAL WIN cards take that
 * strip, so there is no bonus Sefi there.
 */
export const MASCOT_PORTRAIT_BOX = { left: 252, top: 52, width: 108, height: 122 } as const;
/**
 * How big the desktop cat is drawn, about the feet, relative to the first handoffs' boxes above.
 * Base game: 1.6x. The 2026-12-22 handoffs place her at 2x with the feet at (1077, 572); the user
 * found that too big, and her paws hung on the wall above the floor ("flying"): 21 lower. Her key now reaches the board frame but not the symbols. Bonuses: 1.2x with the feet on the bar's top edge
 * (user 2026-12-10 / 12-11): the FREE SPINS / TOTAL WIN cards need the room above her. The bonus intro card covers the change.
 * Clips that swap with each other share one transform, so they line up frame to frame. She draws
 * over the bar (Mascot.svelte z-index).
 */
export const MASCOT_PLACE = {
	base: { scale: 1.6, x: 1080, y: 593 },
	bonus: { scale: 1.2, x: 1070, y: 584 },
} as const;
const FEET = { x: 1078, y: 555 };
export function scaledMascotBox(clip: MascotClip, place: keyof typeof MASCOT_PLACE = clip === 'base' ? 'base' : 'bonus') {
	const { box } = MASCOT_CLIPS[clip],
		{ scale, x, y } = MASCOT_PLACE[place];
	return {
		left: x + (box.left - FEET.x) * scale,
		top: y + (box.top - FEET.y) * scale,
		width: box.width * scale,
		height: box.height * scale,
	};
}
/**
 * Portrait bonus (user 2026-12-10: "on portrait use the animations we have also in bonuses"): the
 * cat stands in the corner right of the logo, on the gold rim of the FREE SPINS / TOTAL WIN cards (from y 108); the Super
 * intro is a full-stage desktop clip and is skipped. Desktop units scaled 0.44 with x 1200 at 358 and the feet (y 555) at 110, the cat clears the logo (ends ~x 248).
 */
export const MASCOT_PORTRAIT_BONUS = { scale: 0.44, right: 358, feet: 110 } as const;
export function portraitBonusBox(box: { left: number; top: number; width: number; height: number }) {
	const { scale, right, feet } = MASCOT_PORTRAIT_BONUS;
	return {
		left: right + (box.left - 1200) * scale,
		top: feet + (box.top - 555) * scale,
		width: box.width * scale,
		height: box.height * scale,
	};
}
/** Where the live cat stands in the bonuses: the base box, placed like the bonus clips. */
export function liveBonusBox(layoutWidth: number) {
	const { box } = MASCOT_CLIPS.base;
	return layoutWidth === 360 ? portraitBonusBox(box) : scaledMascotBox('base', 'bonus');
}
export function mascotBox(clip: MascotClip, layoutWidth: number) {
	return layoutWidth === 360 && clip === 'base'
		? MASCOT_PORTRAIT_BOX
		: scaledMascotBox(clip);
}
/** Shipped: the live cat's texture, her still (no WebGL), and the bonus clips. */
export const MASCOT_FILES = [
	'sefi-rig.webp',
	MASCOT_CLIPS.base.still,
	...Object.values(MASCOT_CLIPS).flatMap((clip) => ('webm' in clip ? [clip.webm, clip.mp4, clip.still] : [])),
	'provenance.json',
];

/**
 * Every engine but Safari plays the VP9-alpha WebM. Safari gets a stacked-alpha H.264 MP4
 * (colour over alpha, drawn by stackedVideo.ts): its HEVC-alpha path drew Sefi washed out with a
 * ragged glow (user 2026-12-10). Chrome on macOS claims hvc1/mp4 support too, so pick by engine.
 */
export const mascotStacked = (src: string) => src.endsWith('-stacked.mp4');
export function mascotSource(userAgent: string, clip: BonusClip) {
	const safari =
		/Safari/.test(userAgent) && !/Chrome|Chromium|CriOS|FxiOS|Edg|Firefox|Android/.test(userAgent);
	return `${MASCOT_ROOT}${safari ? MASCOT_CLIPS[clip].mp4 : MASCOT_CLIPS[clip].webm}`;
}

/**
 * Still fallback: if the video errors, autoplay is refused (iOS Low Power Mode), or no frame
 * has decoded this long after Sefi is due, a transparent WebP of the clip's pose shows in the
 * same box: the opening pose for loops, the held end pose for one-shots.
 */
export const MASCOT_FALLBACK_MS = 2500;
export const mascotStill = (clip: MascotClip) => `${MASCOT_ROOT}${MASCOT_CLIPS[clip].still}`;

/** Counted from when the clip is due (Continue click, or the bonus scene taking over). */
export const MASCOT_ENTRY_DELAY_MS = 800;
export const MASCOT_ENTRY_MS = 760;

/**
 * Which Sefi is on stage: only where the stage has room for it, after the splash.
 * Super starts with the water video; in the Normal bonus the live cat dances, in the Hidden one she is a
 * sun goddess (god). Her evil
 * self belongs to DEGEN mode (user 2026-12-23), see sefiScene in Game.svelte.
 */
export function mascotClip(state: {
	layoutWidth: number;
	bonus: boolean;
	entered: boolean;
	tier?: string | null;
}): MascotClip | 'dance' | 'god' | null {
	// Portrait: beside the logo, smaller in bonuses (portraitBonusBox).
	if (!state.entered || (state.layoutWidth !== 1200 && state.layoutWidth !== 360)) return null;
	if (!state.bonus) return 'base';
	return state.tier === 'normal' ? 'dance' : state.tier === 'hidden' ? 'god' : 'water';
}

/** Playback speed for a clip (1 unless the clip sets `rate`). */
export function mascotRate(clip: MascotClip) {
	const config = MASCOT_CLIPS[clip];
	return 'rate' in config ? config.rate : 1;
}
