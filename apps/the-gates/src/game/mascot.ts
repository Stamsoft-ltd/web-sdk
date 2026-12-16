/**
 * Sefi, the sphinx-cat mascot: seamless 30 fps loops with real alpha, sitting on the temple
 * floor right of the board in the desktop layout. One clip for the base game (6 s, the v3
 * cat with key, 2026-12-07) and a one-shot transformation per bonus tier: Normal (evil),
 * Super (water) and Hidden / Mystery (god).
 *
 * It plays as a DOM <video> rather than a Pixi texture: the base canvas only redraws on
 * demand, and a looping texture would force a full scene render every video frame.
 */
export const MASCOT_ROOT = './assets/the-gates/mascot/';
export type MascotClip = 'base' | 'bigwin' | 'evil' | 'evilloop' | 'god' | 'godloop' | 'water' | 'waterloop';

/**
 * The base clip's handoff uses a 480x480 @2x frame, cropped to its all-frame motion bounds. Boxes are stage units in the desktop 1200x680 layout, right of the
 * board frame (ends ~x976) and above the HUD (~y580).
 * Base (v3 idle): the handoff's own placement, 1:1. Its 240x240 @1x frame sits at (960, 336)
 * with the feet at (1078, 555); crop 374x422 at (46,20) @2x is drawn 0.5 units per @2x px
 * (= 187x211) at (983, 346), the handoff's content bounds x983-1168 y346-555.
 */
/**
 * Bonus intros (evil / water / god, 7 s each) play this much faster (user, 2026-12-07: "takes
 * too much time"): ~4 s. Their loops start on the intro's last frame, so the handover holds.
 */
export const BONUS_INTRO_RATE = 1.75;
export const MASCOT_CLIPS = {
	base: {
		webm: 'sefi-v3.webm',
		still: 'sefi-v3-still.webp',
		mp4: 'sefi-v3-stacked.mp4',
		video: { width: 374, height: 422 },
		box: { left: 983, top: 346, width: 187, height: 211 },
	},
	/**
	 * Base-game win reaction: "Big Win" handoff (Sefi_Mascot_v3_Big_Win), the whole motion sped up
	 * to 2.83 s instead of cut (user 2026-12-08: the cut's cross-fade looked squished): every 2nd
	 * frame (0..208, then 209) encoded at 37.5 fps, so playback rate stays 1. Handoff: a 7 s one-shot in a
	 * 480x560 @1x frame at (720, 96) that contains the idle frame at (240, 240), feet at
	 * (1078, 555); frame 0 and frame 209 both equal idle frame 0. Encoded from @2x cropped to the
	 * all-frame bounds (940x1074 at 20,46), drawn 0.5 units per @2x px: (730, 119) 470x537.
	 * It cross-fades in over the idle, then the idle restarts at frame 0 under its last frame.
	 */
	bigwin: {
		webm: 'sefi-bigwin.webm',
		still: 'sefi-bigwin-still.webp',
		mp4: 'sefi-bigwin-stacked.mp4',
		video: { width: 940, height: 1074 },
		box: { left: 730, top: 119, width: 470, height: 537 },
		once: true,
	},
	/**
	 * Normal bonus: "Evil bonus" handoff (Sefi_Mascot_v3_Evil_Bonus). A 7 s one-shot drawn over
	 * the whole 1200x670 canvas at (0, 0): frame 0 is the v3 idle pose at the base spot, the key
	 * turns evil and is thrown away, the cat grows over the reels in a dark laughing form, then
	 * hops back in place with no key, paw down. The last frame is held for the rest of the
	 * bonus. @2x 2400x1340 frames scaled 0.8 to 1920x1072.
	 */
	evil: {
		webm: 'sefi-evil.webm',
		still: 'sefi-evil-still.webp',
		mp4: 'sefi-evil-stacked.mp4',
		video: { width: 1920, height: 1072 },
		box: { left: 0, top: 0, width: 1200, height: 670 },
		once: true,
		rate: BONUS_INTRO_RATE,
	},
	/**
	 * Normal bonus, after `evil` ends: "Evil Bonus Loop" handoff (Sefi_Mascot_v3_Evil_Bonus_Loop),
	 * a seamless 6 s loop; frame 0 equals evil's last frame. Full-canvas @2x frames cropped to the
	 * all-frame bounds (516x470 at 1884,676): (942, 338) 258x235. Same hand-over as `godloop`.
	 */
	evilloop: {
		webm: 'sefi-evilloop.webm',
		still: 'sefi-evilloop-still.webp',
		mp4: 'sefi-evilloop-stacked.mp4',
		video: { width: 516, height: 470 },
		box: { left: 942, top: 338, width: 258, height: 235 },
		seamless: true,
	},
	/**
	 * Hidden bonus (both Mystery buys): "Egyptian God" handoff (_Sefi_Mascot_v3_God_Bonus), same
	 * format as `evil`. The cat throws the key away, grows over the reels as a winged god, then
	 * lands back in place with wings and no key; last frame held.
	 */
	god: {
		webm: 'sefi-god.webm',
		still: 'sefi-god-still.webp',
		mp4: 'sefi-god-stacked.mp4',
		video: { width: 1920, height: 1072 },
		box: { left: 0, top: 0, width: 1200, height: 670 },
		once: true,
		rate: BONUS_INTRO_RATE,
	},
	/**
	 * Hidden bonus, after `god` ends: "God Bonus Loop" handoff (Sefi_Mascot_v3_God_Bonus_Loop),
	 * a seamless 6 s loop of the winged cat at its idle spot. Full-canvas frames at (0, 0); frame 0
	 * equals god's last frame. Encoded from @2x cropped to the all-frame bounds (512x574 at
	 * 1888,632), drawn 0.5 units per @2x px: (944, 316) 256x287. Cuts in under the held god
	 * frame, no hop.
	 */
	godloop: {
		webm: 'sefi-godloop.webm',
		still: 'sefi-godloop-still.webp',
		mp4: 'sefi-godloop-stacked.mp4',
		video: { width: 512, height: 574 },
		box: { left: 944, top: 316, width: 256, height: 287 },
		seamless: true,
	},
	/**
	 * Super bonus: "Gifts of the Nile" water handoff (Sefi_Mascot_v3_Water_Bonus), same format as
	 * `evil`. The key is thrown away, a water spout lifts the cat over the reels with lotuses and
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
	/**
	 * Super bonus, after `water` ends: "Water Bonus Loop" handoff (Sefi_Mascot_v3_Water_Bonus_Loop),
	 * a seamless 6 s loop (coin fountain, coin rain, a drop on the head); frame 0 equals water's
	 * last frame. Full-canvas @2x frames cropped to the all-frame bounds (488x696 at 1908,446):
	 * (954, 223) 244x348. Same hand-over as `godloop`.
	 */
	waterloop: {
		webm: 'sefi-waterloop.webm',
		still: 'sefi-waterloop-still.webp',
		mp4: 'sefi-waterloop-stacked.mp4',
		video: { width: 488, height: 696 },
		box: { left: 954, top: 223, width: 244, height: 348 },
		seamless: true,
	},
} as const;
/** One-shot clips play from frame 0 in place (no hop) and hold their last frame. */
export const mascotOnce = (clip: MascotClip) => 'once' in MASCOT_CLIPS[clip];
/** Continues another clip's last frame: shows at once, with no hop or fade. */
export const mascotSeamless = (clip: MascotClip) => 'seamless' in MASCOT_CLIPS[clip];
/**
 * Phone portrait (360-wide stage): the base clip stands in the sky right of the logo
 * (logo ends ~x248, y114) with its feet (crop y418) on the board's top edge (y166), drawn
 * 0.2888 units per @2x px (= 108x122), the most that fits between the logo and the stage edge. In portrait bonuses the FREE SPINS / TOTAL WIN cards take that
 * strip, so there is no bonus Sefi there.
 */
export const MASCOT_PORTRAIT_BOX = { left: 252, top: 45, width: 108, height: 122 } as const;
/**
 * Desktop cat 20% bigger (user 2026-12-10). Every clip scales by the same factor about the idle
 * feet (1078, 555), so idle → big win → bonus intro → loop still line up frame to frame. The feet
 * land 10 units right (1088) so the bigger idle box (974..1198) stays clear of the board frame
 * and inside the stage. MASCOT_CLIPS keep the handoffs' own 1:1 placements.
 */
export const MASCOT_SCALE = 1.2;
/**
 * On the bar (user 2026-12-11, after a floor placement: "can the cat be over the bottom bar" →
 * "sit on top of the bar"): feet on the Press Play plate's top edge (y 580), at the bar's right
 * end. x 1070 is as far left as she goes: the key she holds up reaches ~104 units left of her feet
 * and must clear the board frame (right edge ~968). Draws over the bar (Mascot.svelte z-index).
 */
const FEET = { x: 1078, y: 555 },
	FEET_DRAWN = { x: 1070, y: 584 };
export function scaledMascotBox(box: { left: number; top: number; width: number; height: number }) {
	return {
		left: FEET_DRAWN.x + (box.left - FEET.x) * MASCOT_SCALE,
		top: FEET_DRAWN.y + (box.top - FEET.y) * MASCOT_SCALE,
		width: box.width * MASCOT_SCALE,
		height: box.height * MASCOT_SCALE,
	};
}
/**
 * Portrait bonus (user 2026-12-10: "on portrait use the animations we have also in bonuses"): the
 * tier's loop plays straight away (the intros are full-stage desktop clips) in the corner right of
 * the logo, standing on the FREE SPINS / TOTAL WIN cards (y 106). One transform for every loop, so
 * the cat is the same size in each: the loops' all-frame ink spans x 944-1200 y 226-566 in desktop
 * units; scaled 0.44 with x 1200 at 358 and the feet (y 555) at 106, the cat clears the logo
 * (ends ~x 248) and only the water loop's coin spout rises past the stage top.
 */
export const MASCOT_PORTRAIT_BONUS = { scale: 0.44, right: 358, feet: 106 } as const;
export function portraitBonusBox(box: { left: number; top: number; width: number; height: number }) {
	const { scale, right, feet } = MASCOT_PORTRAIT_BONUS;
	return {
		left: right + (box.left - 1200) * scale,
		top: feet + (box.top - 555) * scale,
		width: box.width * scale,
		height: box.height * scale,
	};
}
const PORTRAIT_LOOPS = new Set<MascotClip>(['evilloop', 'godloop', 'waterloop']);
export function mascotBox(clip: MascotClip, layoutWidth: number) {
	if (layoutWidth === 360 && PORTRAIT_LOOPS.has(clip)) return portraitBonusBox(MASCOT_CLIPS[clip].box);
	return layoutWidth === 360 && clip === 'base'
		? MASCOT_PORTRAIT_BOX
		: scaledMascotBox(MASCOT_CLIPS[clip].box);
}
export const MASCOT_FILES = [
	...Object.values(MASCOT_CLIPS).flatMap((clip) => [clip.webm, clip.mp4, clip.still]),
	'provenance.json',
];

/**
 * Every engine but Safari plays the VP9-alpha WebM. Safari gets a stacked-alpha H.264 MP4
 * (colour over alpha, drawn by stackedVideo.ts): its HEVC-alpha path drew Sefi washed out with a
 * ragged glow (user 2026-12-10). Chrome on macOS claims hvc1/mp4 support too, so pick by engine.
 */
export const mascotStacked = (src: string) => src.endsWith('-stacked.mp4');
export function mascotSource(userAgent: string, clip: MascotClip = 'base') {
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
 * Desktop bonuses: evil for Normal, god for Hidden, water for Super.
 */
export function mascotClip(state: {
	layoutWidth: number;
	bonus: boolean;
	entered: boolean;
	tier?: string | null;
}): MascotClip | null {
	if (!state.entered) return null;
	if (state.layoutWidth === 1200)
		return !state.bonus
			? 'base'
			: state.tier === 'normal'
				? 'evil'
				: state.tier === 'hidden'
					? 'god'
					: 'water';
	// Portrait: the idle Sefi beside the logo in base; in bonuses the tier's clip (the Game shows
	// only its loop there, see portraitBonusBox).
	if (state.layoutWidth === 360)
		return !state.bonus
			? 'base'
			: state.tier === 'normal'
				? 'evil'
				: state.tier === 'hidden'
					? 'god'
					: 'water';
	return null;
}

/** Playback speed for a clip (1 unless the clip sets `rate`). */
export function mascotRate(clip: MascotClip) {
	const config = MASCOT_CLIPS[clip];
	return 'rate' in config ? config.rate : 1;
}
