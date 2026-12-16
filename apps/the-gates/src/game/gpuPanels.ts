/** Read-only book presentation. All panel artwork/copy is retained Pixi; no HTML side HUD. */
import { playGameSound } from './audio';
import { gameArrivalFrame } from './entryMotion';
import { CanvasSource, Container, Graphics, Text, Sprite, NineSliceSprite, Texture, FillGradient } from 'pixi.js';
import type { GpuEngine } from './gpuRenderer';
import { tumbleFlightTiming, tumbleDestination, tumbleFlightPoint } from './tumbleFlight';
import type { Position } from './contract';
import { loadAssetImage } from './imageAssets';
import { statPanelLayout } from './panelLayout';
import { STAT_PANEL, PIP_ON, PIP_OFF } from './art';
import { visualRect } from './visualRect';
export type PanelState = {
	speed?: 'normal' | 'fast' | 'turbo';
	width: number;
	reduced?: boolean;
	positions?: Position[];
	bonusWin?: string;
	bonus: boolean;
	multiplierActive: boolean;
	progress: number;
	multiplier: number;
	freeSpin: number;
	totalFs: number;
	remaining: number;
	caption: string;
	inline: string;
	translate: (key: string) => string;
};
function label(size: number, fill: number | FillGradient = 0xffffff) {
	const node = new Text({
		text: '',
		style: {
			fontFamily: 'GatesCartoon, sans-serif',
			fontSize: size,
			fill,
			align: 'center',
			stroke: { color: 0x061a3a, width: 2.5, join: 'round' },
			padding: 0,
			trim: true,
		},
	});
	node.anchor.set(0.5);
	return node;
}
function fit(node: Text, value: string, x: number, y: number, width: number, size: number) {
	node.text = value;
	node.style.fontSize = size;
	node.position.set(x, y);
	node.scale.set(1);
	node.scale.set(Math.min(1, width / Math.max(1, node.width)));
}
/**
 * frame_1's rim art is 966 px wide, but a 197-wide stat panel draws it at 0.43: the straight top
 * and bottom slices were squeezed ~2.7x across, which makes the GPU sample them from a smaller
 * (blurrier) mip level than the corners, so the edges read soft and pale between sharp corners
 * (user 2026-12-10, "visual issue"). The middle is uniform along its length, so a 460-px copy
 * (left 380 + right 80) keeps edge and corner minification alike.
 */
export const PANEL_RIM_WIDTH = 460;
function narrowRim(image: HTMLImageElement) {
	const canvas = document.createElement('canvas'),
		right = 80,
		height = image.naturalHeight;
	canvas.width = PANEL_RIM_WIDTH;
	canvas.height = height;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('Texture preparation unavailable');
	const left = PANEL_RIM_WIDTH - right;
	context.drawImage(image, 0, 0, left, height, 0, 0, left, height);
	context.drawImage(image, image.naturalWidth - right, 0, right, height, left, 0, right, height);
	return new Texture({
		source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, scaleMode: 'linear' }),
	});
}
/** Bottom of the board frame's visible rim, as a fraction of the board host height (1200 stage: 512 of 554). */
export const CAPTION_FRAME_INK = 512 / 554;
export function createGpuPanels(
	engine: GpuEngine,
	stage: HTMLElement,
	board: HTMLElement,
	error: (error: unknown) => void,
) {
	const root = new Container(),
		panels = new Container(),
		tumbles = new Container(),
		multiplier = new Container(),
		fs = new Container();
	const makeFrame = () => {
		const frame = new Container();
		frame.addChild(new Graphics());
		return frame;
	};
	const tumbleFrame = makeFrame(),
		multiplierFrame = makeFrame(),
		fsFrame = makeFrame();
	const titleGold = new FillGradient({
		start: { x: 0, y: 0 },
		end: { x: 0, y: 1 },
		colorStops: [
			{ offset: 0, color: 0xffef72 },
			{ offset: 0.48, color: 0xffcf12 },
			{ offset: 1, color: 0xf38a00 },
		],
	});
	const tumbleLabel = label(20, titleGold),
		multiLabel = label(20, titleGold),
		multiValue = label(30);
	const bonusTotal = new Container(),
		bonusTotalFrame = makeFrame(),
		bonusTotalLabel = label(13, titleGold),
		bonusTotalValue = label(24);
	bonusTotal.addChild(bonusTotalFrame, bonusTotalLabel, bonusTotalValue);
	panels.addChild(bonusTotal);
	const fsLabel = label(18, titleGold),
		fsValue = label(28);
	// "Tumble win $x" / "Spin win $x": gold title text like the panels, sat in the strip between the
	// board frame and the Press Play bar (user 2026-12-10: "should be better visible"; it was 12 px
	// white at a fixed offset that fell under the bar on taller windows).
	const caption = label(22, titleGold),
		inline = label(27, 0xffe033),
		orbs = new Graphics();
	const orbValues = Array.from({ length: 3 }, () => {
		const gem = new Sprite(Texture.EMPTY);
		gem.anchor.set(0.5);
		return gem;
	});
	const wisp = new Graphics();
	root.addChild(panels, caption, inline, wisp);
	panels.addChild(tumbles, multiplier, fs);
	tumbles.addChild(tumbleFrame, tumbleLabel, orbs, ...orbValues);
	multiplier.addChild(multiplierFrame, multiLabel, multiValue);
	fs.addChild(fsFrame, fsLabel, fsValue);
	let dead = false;
	const PANEL_RIM = 34.286;
	const panelFill = new FillGradient({
		start: { x: 0, y: 0 },
		end: { x: 0, y: 1 },
		colorStops: [
			{ offset: 0, color: 0x215cc7 },
			{ offset: 1, color: 0x0a246b },
		],
	});
	const mobileGold = new FillGradient({
		start: { x: 0, y: 0 },
		end: { x: 0, y: 1 },
		colorStops: [
			{ offset: 0, color: 0xfff176 },
			{ offset: 0.45, color: 0xffd300 },
			{ offset: 1, color: 0xf38b00 },
		],
	});
	// Ornamental native frames are desktop-only; mobile keeps its compact generated rim.
	const panel = (target: Container, width: number, height: number) => {
		const mobile = state?.width === 360 || state?.width === 800;
		const background = target.children[0] as Graphics;
		const frame = target.children[1] as NineSliceSprite | undefined;
		if (frame) frame.visible = !mobile;
		if (mobile) {
			const rim = Math.min(1, height / 77);
			background
				.clear()
				.roundRect(0, 0, width, height, 17 * rim)
				.fill(0x092e60)
				.stroke({ color: 0x061a33, width: 7 * rim, alignment: 0.5 })
				.roundRect(3 * rim, 3 * rim, width - 6 * rim, height - 6 * rim, 15 * rim)
				.stroke({ fill: mobileGold, width: 5 * rim, alignment: 0.5 })
				.roundRect(8 * rim, 8 * rim, width - 16 * rim, height - 16 * rim, 11 * rim)
				.stroke({ color: 0x0c61f4, width: 3 * rim });
			return;
		}
		// frame_1 (Figma 11865:23632 at 197x120): 34.29-unit rim slices, the blue fill inset 8.57
		// with radius 18.86. The rim texture is 2x (80 px slices).
		const rim = PANEL_RIM * Math.min(1, height / 120),
			scale = rim / 80;
		background
			.clear()
			.roundRect(rim * 0.25, rim * 0.25, width - rim * 0.5, height - rim * 0.5, rim * 0.55)
			.fill(panelFill);
		if (frame) {
			frame.scale.set(scale);
			frame.width = width / scale;
			frame.height = height / scale;
		}
	};
	let pipOn = Texture.EMPTY,
		pipOff = Texture.EMPTY;
	void Promise.all([loadAssetImage(STAT_PANEL), loadAssetImage(PIP_ON), loadAssetImage(PIP_OFF)])
		.then(([frame, on, off]) => {
			if (dead) return;
			const texture = narrowRim(frame);
			for (const target of [tumbleFrame, multiplierFrame, fsFrame, bonusTotalFrame])
				target.addChild(
					new NineSliceSprite({
						texture,
						leftWidth: 80,
						rightWidth: 80,
						topHeight: 80,
						bottomHeight: 80,
					}),
				);
			pipOn = engine.texture(on);
			pipOff = engine.texture(off);
			engine.layout();
		})
		.catch((reason) => {
			if (!dead) error(reason);
		});
	let state: PanelState | undefined;
	let flight: {
		target: number;
		started: number;
		positions: Position[];
		flightMs: number;
		arrivalMs: number;
		sounded?: boolean;
	} | null = null;
	const endpoints = () => {
		const origin = engine.origin,
			bounds = visualRect(board);
		const cells = flight?.positions ?? [];
		const col = cells.length ? cells.reduce((n, p) => n + p.reel + 0.5, 0) / cells.length / 6 : 0.5;
		const row = cells.length ? cells.reduce((n, p) => n + p.row + 0.5, 0) / cells.length / 5 : 0.5;
		const target = orbValues[(flight?.target ?? 1) - 1];
		return {
			from: {
				x: bounds.left - origin.left + bounds.width * col,
				y: bounds.top - origin.top + bounds.height * row,
			},
			to: tumbles.visible
				? {
						x: panels.x + (tumbles.x + target.x) * panels.scale.x,
						y: panels.y + (tumbles.y + target.y) * panels.scale.y,
					}
				: {
						x: bounds.left - origin.left + bounds.width * 0.5,
						y: bounds.top - origin.top - 14 * panels.scale.x,
					},
		};
	};
	const layout = () => {
		if (!state) return;
		const bounds = visualRect(stage),
			boardBounds = visualRect(board),
			origin = engine.origin;
		const scale = bounds.width / state.width;
		panels.position.set(bounds.left - origin.left, bounds.top - origin.top);
		panels.scale.set(scale);
		tumbles.visible = true;
		multiplier.visible = true;
		// Gate rewards may carry a default totalFs outside bonuses. Visibility follows the visible scene only.
		fs.visible = state.bonus;
		const geometry = statPanelLayout(
				state.width,
				(boardBounds.bottom - bounds.top) / scale,
				fs.visible,
			),
			{ portrait, compact } = geometry,
			tb = geometry.tumbles,
			mb = geometry.multiplier,
			sb = geometry.freeSpins,
			wb = geometry.totalWin,
			short = compact && fs.visible,
			titleSize = portrait ? 11 : compact ? (short ? 9 : 11) : 20,
			valueSize = portrait ? 17 : compact ? (short ? 14 : 21) : 30,
			gap = portrait || compact ? 3 : 7;
		// The frame's well, in card px: desktop's blue fill sits a quarter rim in from the edge;
		// the drawn mobile rim is 9.5 deep at 77px tall.
		const well = (height: number) => {
			if (portrait || compact) {
				const rim = 9.5 * Math.min(1, height / 77) + 1;
				return [rim, height - rim] as const;
			}
			const inset = PANEL_RIM * Math.min(1, height / 120) * 0.25;
			return [inset, height - inset] as const;
		};
		// Title over value as one block, centred in the well (trimmed text: height = ink).
		const stack = (height: number, titleH: number, valueH: number) => {
			const [top, bottom] = well(height),
				y = (top + bottom) / 2 - (titleH + gap + valueH) / 2;
			return { title: y + titleH / 2, value: y + titleH + gap + valueH / 2 };
		};
		const placeCard = (
			title: Text,
			titleText: string,
			value: Text,
			valueText: string,
			box: { width: number; height: number },
			size = titleSize,
			vSize = valueSize,
		) => {
			fit(title, titleText, box.width / 2, 0, box.width - 24, size);
			fit(value, valueText, box.width / 2, 0, box.width - 24, vSize);
			const y = stack(box.height, title.height, value.height);
			title.y = y.title;
			value.y = y.value;
		};
		tumbles.position.set(tb.x, tb.y);
		multiplier.position.set(mb.x, mb.y);
		panel(tumbleFrame, tb.width, tb.height);
		panel(multiplierFrame, mb.width, mb.height);
		// Desktop pips: Figma 11869:52738, 36.3 on a 50.35 pitch.
		const orbRadius = portrait ? 8 : compact ? (short ? 6 : 9) : 36.3 / 2.6;
		fit(
			tumbleLabel,
			state.translate('TUMBLES').toUpperCase(),
			tb.width / 2,
			0,
			tb.width - 24,
			titleSize,
		);
		const tumbleStack = stack(tb.height, tumbleLabel.height, orbRadius * 2 + 2);
		tumbleLabel.y = tumbleStack.title;
		multiLabel.visible = true;
		placeCard(
			multiLabel,
			state.translate('MULTIPLIER').toUpperCase(),
			multiValue,
			`${state.multiplier}×`,
			mb,
		);
		orbs.clear();
		for (let i = 0; i < 3; i++) {
			const x = tb.width / 2 + (i - 1) * (portrait ? 23 : compact ? 25 : 50.35),
				y = tumbleStack.value,
				lit =
					(flight && performance.now() - flight.started < flight.flightMs
						? flight.target - 1
						: state.progress) >=
					i + 1;
			// Board v2 pips (Figma 11869:52739 / 52744): ring + gem, the unlit one at 25%.
			const size = orbRadius * 2.6;
			orbValues[i].texture = lit ? pipOn : pipOff;
			orbValues[i].position.set(x, y);
			orbValues[i].width = size;
			orbValues[i].height = size;
		}
		fs.position.set(sb.x, sb.y);
		panel(fsFrame, sb.width, sb.height);
		placeCard(
			fsLabel,
			state.translate('FREE SPINS').toUpperCase(),
			fsValue,
			`${state.freeSpin} / ${state.totalFs}`,
			sb,
			portrait || compact ? titleSize : 18,
			portrait || compact ? valueSize : 28,
		);
		bonusTotal.visible = fs.visible;
		bonusTotal.position.set(wb.x, wb.y);
		panel(bonusTotalFrame, wb.width, wb.height);
		placeCard(
			bonusTotalLabel,
			state.translate('TOTAL WIN').toUpperCase(),
			bonusTotalValue,
			state.bonusWin ?? '',
			wb,
			portrait || compact ? titleSize : 15,
			portrait || compact ? valueSize : 24,
		);
		engine.rewardTargets.set('multiplier', {
			x: panels.x + (multiplier.x + multiValue.x) * scale,
			y: panels.y + (multiplier.y + multiValue.y) * scale,
			width: (mb.width - 24) * scale,
			height: (portrait ? 18 : compact ? 20 : 40) * scale,
		});
		engine.rewardTargets.set('spins', {
			x: panels.x + (fs.x + fsValue.x) * scale,
			y: panels.y + (fs.y + fsValue.y) * scale,
			width: (sb.width - 24) * scale,
			height: (portrait ? 18 : compact ? 20 : 40) * scale,
		});
		caption.visible = !portrait && !compact && !!state.caption;
		if (caption.visible) {
			// The frame's gold rim ends at CAPTION_FRAME_INK of the board host's height (measured in
			// game); the bar's visible plate starts below. Centre the caption in that strip.
			const frameBottom = boardBounds.top + boardBounds.height * CAPTION_FRAME_INK,
				plate = [...board.ownerDocument.querySelectorAll<HTMLElement>('.pp-plate')].find(
					(e) => e.offsetParent,
				),
				plateTop = plate ? visualRect(plate).top : frameBottom + 40 * scale,
				gap = Math.max(12 * scale, plateTop - frameBottom);
			caption.style.stroke = { color: 0x140d1f, width: 4 * scale, join: 'round' };
			fit(
				caption,
				state.caption,
				boardBounds.left - origin.left + boardBounds.width / 2,
				(frameBottom + plateTop) / 2 - origin.top,
				Math.max(1, boardBounds.width * 0.7),
				Math.min(24 * scale, gap * 0.62),
			);
		}
		inline.visible = !!state.inline;
		fit(
			inline,
			state.inline,
			boardBounds.left - origin.left + boardBounds.width / 2,
			boardBounds.top - origin.top + boardBounds.height * 0.84,
			boardBounds.width * 0.8,
			27 * scale,
		);
	};
	const stop = engine.register({
		root,
		underlay: true,
		priority: 2,
		layout,
		draw: (_dt, now) => {
			wisp.clear();
			const entry = engine.entry,
				arrival = gameArrivalFrame(entry ? now - entry.startedAt : 99999, entry?.reduced);
			root.y = -engine.app.screen.height * arrival.offset;
			root.alpha = arrival.alpha;
			if (!flight) return !arrival.done;
			const elapsed = now - flight.started,
				progress = Math.min(1, elapsed / flight.flightMs);
			const { from, to } = endpoints();
			if (elapsed >= flight.flightMs) {
				if (!flight.sounded) {
					flight.sounded = true;
					if (elapsed - flight.flightMs < 120) playGameSound('wisp-arrive');
				}
				const fade = Math.max(0, 1 - (elapsed - flight.flightMs) / flight.arrivalMs);
				layout();
				wisp
					.circle(to.x, to.y, (12 + (1 - fade) * 18) * panels.scale.x)
					.stroke({ color: 0xffda32, width: 3 * panels.scale.x, alpha: fade });
				if (!fade) {
					flight = null;
					return false;
				}
			} else {
				for (let i = 0; i < 24; i++) {
					const t = progress - i * 0.012;
					if (t < 0) break;
					const p = tumbleFlightPoint(from, to, t),
						fade = (1 - i / 24) * Math.min(1, progress * 8);
					wisp
						.circle(p.x, p.y, (12 - i * 0.34) * panels.scale.x)
						.fill({ color: 0xffd52c, alpha: fade * 0.35 });
				}
				const p = tumbleFlightPoint(from, to, progress);
				wisp
					.circle(p.x, p.y, 26 * panels.scale.x)
					.fill({ color: 0xffcf21, alpha: 0.12 })
					.circle(p.x, p.y, 14 * panels.scale.x)
					.fill({ color: 0xffe360, alpha: 0.45 })
					.circle(p.x, p.y, 6 * panels.scale.x)
					.fill(0xffffe0);
			}
			return true;
		},
	});
	return {
		update(next: PanelState) {
			const target = state ? tumbleDestination(state.progress, next.progress) : null;
			if (!target && state && next.progress < state.progress) flight = null;
			if (target && !next.reduced)
				flight = {
					target,
					started: performance.now(),
					positions: [...(next.positions ?? [])],
					flightMs: tumbleFlightTiming(next.speed).flight,
					arrivalMs: tumbleFlightTiming(next.speed).arrival,
				};
			if (next.reduced) {
				flight = null;
				if (target) playGameSound('wisp-arrive');
			}
			state = next;
			engine.layout();
		},
		resize: () => engine.layout(),
		destroy() {
			engine.rewardTargets.delete('multiplier');
			engine.rewardTargets.delete('spins');
			dead = true;
			stop();
			titleGold.destroy();
			mobileGold.destroy();
		},
	};
}
