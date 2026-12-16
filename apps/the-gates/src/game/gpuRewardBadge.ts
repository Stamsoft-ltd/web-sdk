import { Container, FillGradient, Text, type Graphics } from 'pixi.js';
import type { rewardVisual } from './rewardVisual';

/**
 * Distinct silhouettes retain the operation cue even without colour or motion. The "+N×"
 * rounded badge is the design's blue plaque (a nine-slice sprite, Figma 11901:24242), so only
 * the "×N" diamond is drawn here.
 */
export function drawRewardBadge(
	graphics: Graphics,
	visual: ReturnType<typeof rewardVisual>,
	width: number,
	height: number,
) {
	graphics.clear();
	if (visual.badge !== 'diamond') return;
	const w = width / 2 + 18,
		h = height / 2 + 10;
	const points = [-w - 16, 0, -w + 2, -h, w - 2, -h, w + 16, 0, w - 2, h, -w + 2, h];
	// Same build as the "+N×" plaque: dark outer edge, coloured rim, blue face.
	graphics
		.poly(points)
		.fill({ color: visual.background, alpha: 0.98 })
		.stroke({ color: 0x14101f, width: 9, join: 'round' })
		.poly(points)
		.stroke({ color: visual.accent, width: 4, join: 'round' });
}

/**
 * Reward value lettering. Face: Lilita One ('GatesMultiplier'), the font Figma's live multiplier
 * texts use (11636:20526 "+5×", user 2026-12-16 "the font of +5x … this is from figma"). Look:
 * the v6 multiplier lettering (11901:24248, a flattened image): a cream gradient face edged by a
 * fine dark line, a gold gradient rim, and a thick dark outline with a soft drop shadow. Pixi
 * strokes once per Text, so each look is its own copy, every outline under every rim under every
 * face.
 *
 * Centring (user 2026-12-16 "text is not centered vertically"): in Lilita One "+", "×" and the
 * digits share one midline, so a single lift centres the whole value. The plaque's blue face sits
 * above its texture's centre (the texture carries a drop shadow below), so the lift is fitted by
 * pixel measurement of the rendered lettering against the face (within 1px, 2026-12-16).
 */
export const REWARD_FONT = 'GatesMultiplier';
export const REWARD_LABEL_LIFT = 0.1;
const OUTLINE = 0x14101f;
/** Linear blend of two 0xRRGGBB colours (t = 0 → a, 1 → b). */
function mix(a: number, b: number, t: number) {
	const ch = (c: number, s: number) => (c >> s) & 255;
	return [16, 8, 0].reduce((out, s) => out | (Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s), 0);
}
/** Top-to-bottom gradient over the Text's own box. */
function vertical(stops: [number, number][]) {
	return new FillGradient({
		type: 'linear',
		start: { x: 0, y: 0 },
		end: { x: 0, y: 1 },
		colorStops: stops.map(([offset, color]) => ({ offset, color })),
		textureSpace: 'local',
	});
}
type Layer = 'back' | 'rim' | 'face';
export class RewardLabel extends Container {
	private value = '';
	private fill = 0xfbefd3;
	private outline = 0xe8ac48;
	readonly back: Text;
	readonly rim: Text;
	readonly face: Text;
	constructor(
		text = '',
		private readonly fontSize = 64,
	) {
		super();
		this.value = text;
		this.back = this.layer('back', text);
		this.rim = this.layer('rim', text);
		this.face = this.layer('face', text);
	}
	private layer(layer: Layer, text: string) {
		const t = new Text({ text, style: this.style(layer) });
		t.anchor.set(0.5);
		t.y = -REWARD_LABEL_LIFT * this.fontSize;
		this.addChild(t);
		return t;
	}
	private style(layer: Layer) {
		const size = this.fontSize,
			// padding 0 on every layer: pixi 8.8.1 offsets padded glyphs from their anchor (seen on
			// the gradient layers and the plain outline alike).
			base = { fontFamily: REWARD_FONT, fontSize: size, align: 'center' as const, padding: 0 };
		if (layer === 'back')
			return {
				...base,
				fill: OUTLINE,
				stroke: { color: OUTLINE, width: size * 0.31, join: 'round' as const },
				dropShadow: { color: 0x000000, alpha: 0.45, blur: 3, distance: size * 0.06, angle: Math.PI / 2 },
			};
		if (layer === 'rim')
			return {
				...base,
				fill: this.outline,
				stroke: {
					fill: vertical([
						[0, mix(this.outline, 0xffffff, 0.5)],
						[0.5, this.outline],
						[1, mix(this.outline, 0x000000, 0.25)],
					]),
					width: size * 0.2,
					join: 'round' as const,
				},
			};
		return {
			...base,
			fill: vertical([
				[0, mix(this.fill, 0xffffff, 0.7)],
				[0.55, this.fill],
				[1, mix(this.fill, this.outline, 0.45)],
			]),
			// The fine dark line between face and rim.
			stroke: { color: mix(this.outline, 0x000000, 0.55), width: size * 0.025, join: 'round' as const },
		};
	}
	get text() {
		return this.value;
	}
	set text(value: string) {
		if (this.value === value) return;
		this.value = value;
		this.back.text = this.rim.text = this.face.text = value;
	}
	setColors(fill: number, outline: number) {
		if (this.fill === fill && this.outline === outline) return;
		this.fill = fill;
		this.outline = outline;
		this.rim.style = this.style('rim');
		this.face.style = this.style('face');
	}
}
