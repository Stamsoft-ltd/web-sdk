import { loadClusterSymbols, type ClusterSymbol } from './gpuClusterSymbols';
import { CLUSTER_GESTURE_MS, clusterClock } from './symbolClusterMotion';
import { idleGestures } from './symbolGesture';
import type { Speed } from './uiPolicy';
import { PORTAL_CLOSE_MS, portalPalette } from './portalClose';
import { applyPortalClose, drawPortalClose } from './portalCloseVfx';
import { winGemBoardShake } from './winGemMotion';
import { tumbleLabelAnchors } from './tumbleLabels';
import { gameArrivalFrame } from './entryMotion';
import type { Win } from './contract';
import {
	KEY_LAND_MS,
	keyHeartbeat,
	keyLandFrame,
	scatterKeyFrame,
	isCelebratingScatter,
	type ScatterCelebration,
} from './scatterCelebration';
import { wildSparkleFrame } from './wildSparkle';
import {
	playGameSound,
	stopGameSounds,
	TEASE_LANDING_SECONDS,
	TEASE_STEPS,
} from './audio';
import { createReelAudioTracker } from './reelAudio';
import { Container, Graphics, FillGradient, Sprite, Text } from 'pixi.js';
import type { Board, SymbolName } from './contract';
import { BOARD_FRAME, MOTION_ROOT, SYMBOL_TILE_SIZE } from './art';
import { loadAssetImage } from './imageAssets';
import { scatterOverFrame } from './scatterFit';
import { boardGeometry } from './boardGeometry';
import { BOARD_BED, BOARD_FRAME_BOX } from './figmaLayout';
import { payingSymbolGlow } from './symbolGlow';
import { loadRig } from './spine';
import {
	cellMotion,
	sampleTileTravel,
	landingProgress,
	mysteryTeaseReel,
	mysteryCardVisible,
	teaseGlow,
	teaseWindows,
	type Wave,
} from './motion';
import { portalRemovalTracks, PORTAL_SECONDS } from './portalAnimation';
import { BOARD_PORTAL_FILES, BOARD_PORTAL_ORDER, attachBoardPortal } from './boardPortal';
import type { GpuEngine, GpuPose } from './gpuRenderer';
import { visualRect } from './visualRect';
export type BoardView = {
	motionSpeed?: Speed;
	scatterCelebration?: null | ScatterCelebration;
	wins?: Win[];
	multiplier?: number;
	multiplierActive?: boolean;
	formatAmount?: (amount: number) => string;
	board: Board;
	offsets: number[][];
	sticky: string[];
	winning: string[];
	removed: string[];
	phase: string;
	wave: Wave;
	startedAt: number;
	roundId: string;
	revealId: number;
	palette: string;
	reduced: boolean;
	paused: boolean;
	mobile: boolean;
};
type Tile = {
	cluster?: ClusterSymbol;
	/** Pinned to the cell: the current symbol's card, plus the previous ones fading out. */
	cards: Container;
	card?: Container;
	fading: { view: Container; at: number }[];
	root: Container;
	pad: Graphics;
	fx: Graphics;
	pose?: GpuPose;
	name?: SymbolName;
	request: string;
	revision: number;
	removal: string;
	x: number;
	y: number;
	width: number;
	height: number;
	pitch: number;
};
/** Cross-fade when a cell's card changes to the next symbol's colour. */
export const CARD_FADE_MS = 220;
const resting = (state: BoardView) =>
	['idle', 'settling'].includes(state.phase) && !state.reduced && !state.paused;
export function createGpuBoard(
	engine: GpuEngine,
	host: HTMLElement,
	ready: (value: boolean) => void,
	failed: (error: unknown) => void,
) {
	const root = new Container(),
		mask = new Graphics(),
		background = new Graphics(),
		frame = new Sprite();
	const field = new Container();
	// Landed Keys/Wilds bypass the frame. Moving symbols share the same masked-field guard.
	const keyLayer = new Container();
	const labels: Text[] = [];
	const payouts = new Container();
	// Amounts must cover even landed Keys/Wilds in the over-frame layer.
	field.sortableChildren = true;
	root.addChild(background, field, mask, frame, keyLayer, payouts);
	field.mask = mask;
	payouts.mask = mask;
	const mobileGold = new FillGradient({
		start: { x: 0, y: 0 },
		end: { x: 0, y: 1 },
		colorStops: [
			{ offset: 0, color: 0xedbd4f },
			{ offset: 0.5, color: 0xfdcb02 },
			{ offset: 1, color: 0xf67f00 },
		],
	});
	let frameReady = false;
	let clusterArt: Awaited<ReturnType<typeof loadClusterSymbols>> | undefined;
	let payingKey = '',
		payingAge = 0;
	const updateReady = () =>
		ready(
			!!state &&
				!!clusterArt &&
				(state.mobile || frameReady) &&
				tiles.every((t) => !t.name || !!t.pose),
		);
	void loadAssetImage(BOARD_FRAME)
		.then((image) => {
			if (dead) return;
			frame.texture = engine.texture(image);
			frameReady = true;
			geometry();
			updateReady();
			engine.invalidate();
		})
		.catch((error) => {
			if (!dead) {
				failed(error);
				console.error('Pixi board frame unavailable', error);
			}
		});
	// Mystery tease glow (motion.ts teaseWindows): over the empty reel the Keys are waiting on.
	const teaseFx = new Graphics();
	// Tease sound per waiting reel (once per wave), timed so its swell peaks on that reel's contact.
	let teaseWave = '',
		teaseSounding = false;
	const teaseSounded = new Set<number>();
	teaseFx.zIndex = 10;
	field.addChild(teaseFx);
	const tiles: Tile[] = Array.from({ length: 30 }, () => {
		const root = new Container(),
			pad = new Graphics(),
			fx = new Graphics(),
			cards = new Container();
		root.addChild(pad);
		field.addChild(fx);
		fx.zIndex = 11;
		// Cards sit under every moving symbol and never travel with it.
		cards.zIndex = -1;
		field.addChild(cards, root);
		return {
			cards,
			fading: [],
			root,
			pad,
			fx,
			request: '',
			revision: 0,
			removal: '',
			x: 0,
			y: 0,
			width: 0,
			height: 0,
			pitch: 0,
		};
	});
	let state: BoardView,
		dead = false,
		dirty = true;
	const clusterReady = loadClusterSymbols().then((art) => {
		if (dead) {
			art.destroy();
			return undefined;
		}
		clusterArt = art;
		updateReady();
		engine.invalidate();
		return art;
	});
	// Per-symbol promise consumers report errors; observe the shared request too.
	void clusterReady.catch((error) => {
		if (!dead) failed(error);
	});
	// Removal portal layers (boardPortal.ts), shared by every cell.
	const portalReady = Promise.all(
		BOARD_PORTAL_ORDER.map((name) => loadAssetImage(BOARD_PORTAL_FILES[name])),
	).then(
		(images) =>
			Object.fromEntries(
				BOARD_PORTAL_ORDER.map((name, i) => [name, engine.texture(images[i])]),
			) as Parameters<typeof attachBoardPortal>[1],
	);
	void portalReady.catch((error) => {
		if (!dead) failed(error);
	});
	let baseY = 0,
		baseX = 0;
	const geometry = () => {
		if (!state || dead) return;
		dirty = true;
		const origin = engine.origin,
			bounds = visualRect(host);
		const width = Math.max(1, host.clientWidth),
			height = Math.max(1, host.clientHeight);
		baseY = bounds.top - origin.top;
		baseX = bounds.left - origin.left;
		root.position.set(baseX, baseY);
		root.scale.set(bounds.width / width, bounds.height / height);
		const { field: opening, border, cells } = boardGeometry(width, height, state.mobile);
		background.clear();
		if (state.mobile)
			background
				.roundRect(1.5, 1.5, width - 3, height - 3, 17.5)
				.fill(mobileGold)
				.stroke({ width: 3, color: 0x021d42 });
		const bedRadius = state.mobile ? 10.5 : (BOARD_BED.radius * width) / 777;
		// Desktop bed: Figma 11869:52627 (#0d223f, 3.844 black rim, centred on the edge).
		const rim = state.mobile ? border : (BOARD_BED.rim * width) / 777;
		background
			.roundRect(
				opening.x + rim / 2,
				opening.y + rim / 2,
				opening.width - rim,
				opening.height - rim,
				bedRadius,
			)
			.fill(state.mobile ? 0x0e2444 : BOARD_BED.fill);
		if (rim) background.stroke({ width: rim, color: state.mobile ? 0x071b2d : 0x000000 });
		// Figma "reel inner shadow": inset 0 0 28px 6px rgba(0,0,0,.7), as stacked soft rims.
		const shade = (28 * width) / 777;
		for (let i = 0; i < 7; i++) {
			const inset = (i + 0.5) * (shade / 7);
			background
				.roundRect(
					opening.x + inset,
					opening.y + inset,
					Math.max(1, opening.width - inset * 2),
					Math.max(1, opening.height - inset * 2),
					Math.max(1, bedRadius - inset / 2),
				)
				.stroke({ width: shade / 7 + 0.5, color: 0x000000, alpha: 0.7 * (1 - i / 7) ** 2 * 0.55 });
		}
		mask
			.clear()
			.roundRect(
				opening.x + border,
				opening.y + border,
				opening.width - border * 2,
				opening.height - border * 2,
				state.mobile ? 9 : bedRadius,
			)
			.fill(0xffffff);
		frame.visible = !state.mobile && frameReady;
		frame.position.set(width * BOARD_FRAME_BOX.left, height * BOARD_FRAME_BOX.top);
		if (frameReady) {
			frame.width = width * BOARD_FRAME_BOX.width;
			frame.height = height * BOARD_FRAME_BOX.height;
		}
		cells.forEach((cell, index) => {
			Object.assign(tiles[index], cell);
			engine.rewardTargets.set(`cell:${Math.floor(index / 5)}:${index % 5}`, {
				x: root.x + (cell.x + cell.width / 2) * root.scale.x,
				y: root.y + (cell.y + cell.height / 2) * root.scale.y,
				width: cell.width * root.scale.x,
				height: cell.height * root.scale.y,
			});
		});
		paint();
	};
	function paint() {
		if (!state) return;
		// Cards are pinned per cell (tile.cards), so the cell pad stays empty.
		for (const tile of tiles) {
			tile.root.zIndex = tile.name === 'KEY' || tile.name === 'WILD' ? 10 : 0;
			tile.pad.clear();
		}
	}
	const landedReels = createReelAudioTracker();
	let fallWave = '';
	// Key landings (scatterCelebration.ts keyLandFrame): when each Key of the current drop lands,
	// and its place in the spin's Key count (1st, 2nd, 3rd...), fixed once per drop wave.
	let keyWave = '',
		keyFxUntil = 0;
	const keyLands = new Map<string, { at: number; order: number; chimed: boolean }>();
	const remove = engine.register({
		root,
		underlay: true,
		layout: geometry,
		draw: (dt, now) => {
			if (!state) return false;
			const entry = engine.entry,
				arrival = gameArrivalFrame(entry ? now - entry.startedAt : 99999, entry?.reduced);
			const impact = winGemBoardShake(
				engine.boardImpactAt === null ? 99999 : now - engine.boardImpactAt,
				state.reduced,
			);
			root.x = baseX + impact.x;
			root.y = baseY - (engine.app.screen.height + host.clientHeight) * arrival.offset + impact.y;
			root.alpha = arrival.alpha;
			if (state.phase === 'dropping' && !state.paused) {
				const fallId = `${state.roundId}:${state.revealId}:${state.startedAt}`;
				// One "Symbols Falling" per drop, at the first reel contact (its clatter spans the rest).
				const landed = landedReels(
					fallId,
					state.wave,
					state.offsets,
					state.sticky,
					now - state.startedAt,
					state.reduced,
				);
				if (landed.length && fallWave !== fallId) {
					fallWave = fallId;
					playGameSound('fall', { group: 'reel' });
				}
			}
			if (state.phase === 'dropping') {
				const waveId = `${state.roundId}:${state.revealId}:${state.startedAt}`;
				if (keyWave !== waveId) {
					keyWave = waveId;
					keyLands.clear();
					// Keys already resting on the board count first; the falling ones by contact time.
					let resting = 0;
					const falling: { cell: string; at: number }[] = [];
					state.board.forEach((column, reel) =>
						column.forEach((cell, row) => {
							if (cell?.name !== 'KEY') return;
							const offset = state!.offsets[reel]?.[row] ?? 0;
							if (!offset) return void resting++;
							const c = cellMotion(state!.wave, reel, row, offset);
							falling.push({ cell: `${reel}:${row}`, at: state!.startedAt + c.delay + c.duration });
						}),
					);
					falling.sort((a, b) => a.at - b.at);
					falling.forEach((k, i) =>
						keyLands.set(k.cell, { at: k.at, order: resting + i + 1, chimed: false }),
					);
					keyFxUntil = falling.length ? falling[falling.length - 1].at + KEY_LAND_MS : 0;
				}
			}
			// Suspense: 2+ landed Keys beat together mid-round until a bonus triggers or it settles.
			const keysOnBoard =
				['dropping', 'removing', 'winning'].includes(state.phase) && !state.scatterCelebration
					? state.board
							.flatMap((column, reel) =>
								column.map((cell, row) =>
									cell?.name === 'KEY' && (keyLands.get(`${reel}:${row}`)?.at ?? 0) <= now ? 1 : 0,
								),
							)
							.reduce<number>((a, b) => a + b, 0)
					: 0;
			const heartbeat = state.paused ? 0 : keyHeartbeat(now, keysOnBoard, state.reduced);
			if (
				!dirty &&
				arrival.done &&
				!state.scatterCelebration &&
				// A landing Key finishes its moment even after the drop settles.
				now >= keyFxUntil &&
				// A sticky Wild keeps its stars drifting (wildSparkle.ts).
				!(state.sticky.length && !state.reduced && !state.paused) &&
				(state.paused ||
					state.reduced ||
					!['spinning', 'dropping', 'removing', 'winning', 'gate'].includes(state.phase))
			) {
				// At rest nothing travels: only the symbols taking their turn to stir are touched.
				if (!resting(state)) return !impact.done;
				const active = idleGestures(now);
				tiles.forEach((tile, index) => tile.cluster?.stir(active.get(index) ?? 0));
				return true;
			}
			dirty = false;
			const amounts =
				state.phase === 'removing' &&
				(state.reduced || now - state.startedAt >= cellMotion(state.wave, 0, 0, 0).duration * 0.78)
					? tumbleLabelAnchors(state.wins ?? [])
					: [];
			while (labels.length < amounts.length) {
				const label = new Text({
					text: '',
					style: {
						fontFamily: 'GatesCartoon',
						fontSize: 32,
						fill: 0xffffff,
						stroke: { color: 0x021d42, width: 5, join: 'round' },
						align: 'center',
					},
				});
				label.anchor.set(0.5);
				labels.push(label);
				payouts.addChild(label);
			}
			labels.forEach((label, i) => {
				const entry = amounts[i];
				label.visible = !!entry;
				if (!entry) return;
				const tile = tiles[entry.position.reel * 5 + entry.position.row];
				const base = state.formatAmount?.(entry.rawAmount) ?? String(entry.rawAmount / 100);
				label.text =
					base + (state.multiplierActive && state.multiplier! > 1 ? ` × ${state.multiplier}` : '');
				label.position.set(tile.x + tile.width / 2, tile.y + tile.height * 0.55);
				label.scale.set(1);
				label.scale.set(Math.min(1, (tile.width * 2.1) / Math.max(1, label.width)));
			});
			if (payingKey && ['winning', 'gate'].includes(state.phase))
				payingAge = clusterClock(
					payingAge,
					dt * 1000,
					state.motionSpeed ?? state.wave.speed,
					state.paused || state.reduced || state.phase === 'gate',
				);
			let moving = !arrival.done || !impact.done;
			teaseFx.clear();
			const teaseId = `${state.roundId}:${state.revealId}:${state.startedAt}`;
			if (teaseWave !== teaseId) {
				teaseWave = teaseId;
				teaseSounded.clear();
				teaseSounding = false;
			}
			const teasing =
				state.phase === 'dropping' && !state.reduced && !state.paused
					? teaseWindows(state.wave, state.offsets)
					: [];
			// A skip cuts the windows: fade the build-up instead of letting it peak on nothing.
			// (A natural end keeps its tail: the swell decays after the last landing.)
			if (teaseSounding && state.wave.cut !== null) {
				teaseSounding = false;
				stopGameSounds('tease');
			}
			for (const [step, window] of teasing.entries()) {
				const elapsed = now - state.startedAt,
					tone = TEASE_STEPS[Math.min(step, TEASE_STEPS.length - 1)],
					start = window.to - (TEASE_LANDING_SECONDS / tone.rate) * 1000;
				if (!teaseSounded.has(window.reel) && elapsed >= start && elapsed < window.to) {
					teaseSounded.add(window.reel);
					teaseSounding = true;
					playGameSound('tease', { group: 'tease', rate: tone.rate, gain: tone.gain });
				}
			}
			if (teasing.length)
				for (const window of teasing) {
					const elapsed = now - state.startedAt,
						glow = teaseGlow(elapsed, window);
					if (glow <= 0) continue;
					moving = true;
					const top = tiles[window.reel * 5],
						bottom = tiles[window.reel * 5 + 4],
						x = top.x + 2,
						y = top.y + 2,
						w = top.width - 4,
						h = bottom.y + bottom.height - top.y - 4;
					// User 2026-12-18: the old 14% glow read as "no teaser". Unmistakable now:
					// spotlight (dim the rest, Keys stay lit above this layer), beam, spinning streaks, frame.
					const g = Math.min(1, glow),
						t = elapsed - window.from,
						pulse = 0.5 + 0.5 * Math.sin(t / 110),
						first = tiles[0],
						last = tiles[29],
						bx = first.x - 6,
						by = first.y - 6,
						bw = last.x + last.width - first.x + 12,
						bh = last.y + last.height - first.y + 12;
					teaseFx.rect(bx, by, x - 10 - bx, bh).fill({ color: 0x000000, alpha: g * 0.45 });
					if (x + w + 10 < bx + bw)
						teaseFx
							.rect(x + w + 10, by, bx + bw - (x + w + 10), bh)
							.fill({ color: 0x000000, alpha: g * 0.45 });
					// Light beam rising from the floor of the reel.
					for (let i = 0; i < 12; i++) {
						const f = i / 12;
						teaseFx
							.rect(x, y + h * (1 - (i + 1) / 12), w, h / 12 + 0.5)
							.fill({ color: 0xffc23d, alpha: g * (0.5 - 0.38 * f) * (0.75 + 0.25 * pulse) });
					}
					// Fast falling streaks: the reel still "spinning" while everyone waits.
					for (let i = 0; i < 7; i++) {
						const p = (t / 260 + i / 7) % 1,
							sx = x + w * (0.12 + 0.76 * (((i * 3) % 7) / 6)),
							len = h * 0.22;
						teaseFx
							.roundRect(sx - 2, y + (h + len) * p - len, 4, len, 2)
							.fill({ color: 0xfff6d0, alpha: g * 0.55 * Math.sin(p * Math.PI) });
					}
					// Outer halo + thick pulsing gold frame + white inner line.
					for (let i = 4; i >= 1; i--)
						teaseFx
							.roundRect(x - i * 4, y - i * 4, w + i * 8, h + i * 8, 12 + i * 4)
							.stroke({ color: 0xffb21e, width: 5, alpha: g * (0.16 + 0.1 * pulse) * (5 - i) * 0.5 });
					teaseFx
						.roundRect(x, y, w, h, 10)
						.stroke({ color: 0xffd24a, width: 6, alpha: g * (0.75 + 0.25 * pulse) });
					teaseFx
						.roundRect(x + 4, y + 4, w - 8, h - 8, 8)
						.stroke({ color: 0xffffff, width: 2, alpha: g * (0.45 + 0.4 * pulse) });
					// Sparks rising up the reel.
					for (let i = 0; i < 16; i++) {
						const p = (t / 1100 + i / 16) % 1,
							mx = x + w * (0.1 + 0.8 * (((i * 7) % 16) / 15)) + Math.sin(p * 7 + i) * w * 0.06,
							my = y + h * (1 - p);
						teaseFx
							.circle(mx, my, Math.max(2, w * 0.05 * (1 - p * 0.6)))
							.fill({ color: 0xfff1a8, alpha: g * Math.sin(p * Math.PI) });
					}
				}
			for (let index = 0; index < tiles.length; index++) {
				const tile = tiles[index],
					reel = Math.floor(index / 5),
					row = index % 5,
					key = `${reel}:${row}`;
				const contact = cellMotion(state.wave, reel, row, state.offsets[reel]?.[row] ?? 0);
				const travel =
					['spinning', 'dropping'].includes(state.phase) &&
					!state.sticky.includes(key) &&
					(state.phase === 'spinning' || !!state.offsets[reel]?.[row]);
				const elapsed = now - state.startedAt;
				// New card colours must not reveal unreached Mystery outcomes early.
				tile.cards.visible = mysteryCardVisible(
					state.wave,
					elapsed,
					contact,
					state.reduced,
					state.phase,
				);
				tile.root.position.set(
					tile.x,
					tile.y +
						(travel && !state.reduced
							? sampleTileTravel(contact, elapsed, state.phase === 'spinning') * tile.pitch
							: 0),
				);
				moving ||=
					travel && !state.reduced && elapsed < contact.delay + contact.duration + contact.impact;
				tile.fx.clear();
				const teaseReel =
					state.phase === 'dropping' && !state.reduced && !state.paused
						? mysteryTeaseReel(state.wave, elapsed, state.offsets)
						: null;
				if (teaseReel === reel) {
					tile.fx
						.roundRect(tile.x + 1, tile.y + 1, tile.width - 2, tile.height - 2, 6)
						.stroke({ color: 0xffe786, width: 2, alpha: 0.45 + 0.2 * Math.sin(elapsed / 90) });
					moving = true;
				}
				tile.root.scale.set(1);
				tile.root.rotation = 0;
				// Every symbol is a full card: fit the tile to the cell.
				const scale = Math.min(
					tile.width / SYMBOL_TILE_SIZE.width,
					tile.height / SYMBOL_TILE_SIZE.height,
				);
				tile.cards.position.set(tile.x + tile.width / 2, tile.y + tile.height / 2);
				tile.cards.scale.set(scale);
				// A new symbol's card cross-fades in under the old one.
				for (const old of tile.fading) {
					old.view.alpha = state.reduced ? 0 : 1 - (now - old.at) / CARD_FADE_MS;
					if (old.view.alpha <= 0) old.view.destroy({ children: true });
				}
				tile.fading = tile.fading.filter((old) => !old.view.destroyed);
				moving ||= tile.fading.length > 0;
				const celebration = state.scatterCelebration;
				const celebrating = isCelebratingScatter(celebration, key, tile.name);
				if (celebrating && celebration) {
					const f = scatterKeyFrame(
						now - celebration.startedAt,
						celebration.duration,
						state.reduced,
					);
					const cx = tile.root.x + tile.width / 2,
						cy = tile.root.y + tile.height / 2,
						r = Math.min(tile.width, tile.height) * 0.42;
					for (let i = 3; i >= 1; i--)
						tile.fx
							.circle(cx, cy, r * (1 + i * 0.22))
							.fill({ color: 0xffd94b, alpha: f.glow * 0.05 * i });
					tile.fx
						.roundRect(tile.root.x + 2, tile.root.y + 2, tile.width - 4, tile.height - 4, 8)
						.stroke({ color: 0xffed96, width: 3, alpha: f.glow });
					if (!state.reduced)
						for (let i = 0; i < 7; i++) {
							const angle = (i * Math.PI * 2) / 7 + f.progress * 2,
								dist = r * (0.65 + f.progress * 0.8);
							const x = cx + Math.cos(angle) * dist,
								y = cy + Math.sin(angle) * dist;
							tile.fx
								.moveTo(x - 3, y)
								.lineTo(x + 3, y)
								.moveTo(x, y - 3)
								.lineTo(x, y + 3)
								.stroke({ color: 0xfff1a6, width: 2, alpha: 1 - f.progress * 0.65 });
						}
					moving ||= !state.reduced;
				}
				const land = tile.name === 'KEY' ? keyLands.get(key) : undefined,
					landing =
						land && now >= land.at && !celebrating
							? keyLandFrame(now - land.at, land.order, state.reduced)
							: undefined;
				if (land && !land.chimed && now >= land.at && !state.paused) {
					land.chimed = true;
					playGameSound('key');
				}
				if (land && now >= land.at && now - land.at < KEY_LAND_MS) {
					// Burst behind the Key: rays, shockwave, flash, sparks (even on the trigger spin).
					const f = keyLandFrame(now - land.at, land.order, state.reduced),
						cx = tile.root.x + tile.width / 2,
						cy = tile.root.y + tile.height / 2,
						u = Math.min(tile.width, tile.height);
					for (let i = 0; i < f.rays.count; i++) {
						const a = f.rays.rotation + (i * Math.PI * 2) / f.rays.count,
							l = f.rays.length * u;
						tile.fx
							.poly([
								cx, cy,
								cx + Math.cos(a - 0.1) * l, cy + Math.sin(a - 0.1) * l,
								cx + Math.cos(a + 0.1) * l, cy + Math.sin(a + 0.1) * l,
							])
							.fill({ color: 0xffd65a, alpha: f.rays.alpha * 0.45 });
					}
					if (f.ring.alpha > 0.01)
						tile.fx
							.circle(cx, cy, f.ring.radius * u)
							.stroke({ color: 0xffe9a0, width: f.ring.width * u, alpha: f.ring.alpha });
					if (f.flash > 0.01)
						tile.fx
							.roundRect(tile.root.x + 2, tile.root.y + 2, tile.width - 4, tile.height - 4, 10)
							.fill({ color: 0xfff3c4, alpha: f.flash * 0.5 });
					for (const spark of f.sparks) {
						const x = cx + spark.x * u,
							y = cy + spark.y * u,
							r = spark.size * u;
						tile.fx
							.poly([x, y - r, x + r * 0.25, y - r * 0.25, x + r, y, x + r * 0.25, y + r * 0.25,
								x, y + r, x - r * 0.25, y + r * 0.25, x - r, y, x - r * 0.25, y - r * 0.25])
							.fill({ color: 0xfff6c8, alpha: spark.alpha });
					}
					moving = true;
				}
				if (heartbeat && tile.name === 'KEY' && !celebrating && (!land || now >= land.at)) {
					const cx = tile.root.x + tile.width / 2,
						cy = tile.root.y + tile.height / 2,
						r = Math.min(tile.width, tile.height) * 0.42;
					for (let i = 3; i >= 1; i--)
						tile.fx
							.circle(cx, cy, r * (1 + i * 0.18 * heartbeat))
							.fill({ color: 0xffd94b, alpha: heartbeat * 0.06 * i });
					tile.fx
						.roundRect(tile.root.x + 2, tile.root.y + 2, tile.width - 4, tile.height - 4, 8)
						.stroke({ color: 0xffed96, width: 3, alpha: 0.35 + 0.5 * heartbeat });
					moving = true;
				}
				if (state.sticky.includes(key) && tile.name === 'WILD' && !state.reduced && !state.paused) {
					const w = wildSparkleFrame(now, key),
						cx = tile.root.x + tile.width / 2,
						cy = tile.root.y + tile.height / 2;
					tile.fx
						.roundRect(tile.root.x + 2, tile.root.y + 2, tile.width - 4, tile.height - 4, 8)
						.stroke({ color: 0xffe08a, width: 2.5, alpha: w.edge * 0.7 });
					for (const star of w.stars) {
						const x = cx + star.x * tile.width,
							y = cy + star.y * tile.height,
							r = star.size * Math.min(tile.width, tile.height),
							c = Math.cos(star.rotation),
							sn = Math.sin(star.rotation),
							p = (dx: number, dy: number) => [x + dx * c - dy * sn, y + dx * sn + dy * c];
						tile.fx
							.poly([
								...p(0, -r), ...p(r * 0.22, -r * 0.22), ...p(r, 0), ...p(r * 0.22, r * 0.22),
								...p(0, r), ...p(-r * 0.22, r * 0.22), ...p(-r, 0), ...p(-r * 0.22, -r * 0.22),
							])
							.fill({ color: 0xfff9ce, alpha: star.alpha });
						tile.fx.circle(x, y, r * 0.45).fill({ color: 0xfff4b0, alpha: star.alpha * 0.25 });
					}
					moving = true;
				}
				const pose = tile.pose;
				if (!pose) continue;
				pose.begin();
				if (state.reduced || (state.paused && !celebrating)) pose.actor.sample('setup', 0);
				else if (state.phase === 'removing' && state.removed.includes(key)) {
					const progress = Math.max(0, Math.min(1, (elapsed - contact.delay) / contact.duration));
					const closeMs = Math.min(PORTAL_CLOSE_MS[state.wave.speed], contact.duration * 0.65);
					const symbolMs = Math.max(1, contact.duration - closeMs);
					const age = Math.max(0, elapsed - contact.delay);
					pose.actor.sample('remove', Math.min(0.87, (age / symbolMs) * 0.87) * PORTAL_SECONDS);
					if (age >= symbolMs) {
						const closing = Math.min(1, (age - symbolMs) / closeMs);
						applyPortalClose(pose.actor.skeleton, closing);
						drawPortalClose(
							tile.fx,
							closing,
							tile.x + tile.width / 2,
							tile.y + tile.height / 2,
							Math.min(tile.width, tile.height) * 0.5,
							portalPalette(state.palette),
						);
					}
					moving ||= progress < 1;
				} else if (state.phase === 'dropping' && travel) {
					const progress = landingProgress(now, {
						startedAt: state.startedAt,
						delay: contact.delay + contact.duration,
						duration: contact.impact,
					});
					pose.actor.sample(progress === null ? 'setup' : 'land', (progress ?? 0) * 0.12);
				} else if (['winning', 'gate'].includes(state.phase) && state.winning.includes(key)) {
					if (tile.cluster) pose.actor.sample('setup', 0);
					else {
						pose.actor.setAnimation('paying');
						pose.actor.update(dt);
					}
					moving ||= !tile.cluster || payingAge < CLUSTER_GESTURE_MS;
				} else pose.actor.sample('setup', 0);
				// The v6 portal art (boardPortal.ts) and cluster bodies are Spine slot objects, which
				// spine-pixi only re-syncs inside view.update() — i.e. in begin(), BEFORE the sample and
				// the close above. Without this the portal art stayed full size and opaque through the
				// whole close, then vanished in one frame when the phase ended (user 2026-12-11: "snaps").
				// (Runtime-public, typed private in spine-pixi-v8's Spine.d.ts.)
				(pose.view as unknown as { updateSlotObjects(): void }).updateSlotObjects();
				const overFrame =
						(tile.name === 'KEY' || tile.name === 'WILD') &&
						scatterOverFrame(state.phase, travel, state.reduced, elapsed, contact),
					parent = overFrame ? keyLayer : tile.root;
				if (pose.view.parent !== parent) parent.addChild(pose.view);
				pose.view.position.set(
					overFrame ? tile.root.x + tile.width / 2 : tile.width / 2,
					overFrame ? tile.root.y + tile.height / 2 : tile.height / 2,
				);
				pose.view.visible = tile.root.visible;
				pose.view.scale.set(scale, -scale);
				if (celebrating && celebration) {
					const f = scatterKeyFrame(
						now - celebration.startedAt,
						celebration.duration,
						state.reduced,
					);
					// Never exactly edge-on: a zero-width pose would drop out for a frame.
					const flip = Math.max(0.04, f.flip);
					pose.view.scale.set(scale * f.scale * flip, -scale * f.scale);
					pose.view.rotation = f.rotation;
				} else if (landing?.active) {
					pose.view.scale.set(scale * landing.scale * landing.flip, -scale * landing.scale);
					pose.view.rotation = 0;
				} else {
					if (heartbeat && tile.name === 'KEY') {
						const s = 1 + 0.05 * heartbeat;
						pose.view.scale.set(scale * s, -scale * s);
					}
					pose.view.rotation = 0;
				}
				if (tile.cluster) {
					const selected =
						state.winning.includes(key) && ['winning', 'gate', 'removing'].includes(state.phase);
					tile.cluster.update(
						pose,
						selected ? payingAge : 0,
						state.reduced,
						payingSymbolGlow(tile.name!, key, state.wins),
					);
					if (resting(state)) tile.cluster.stir(idleGestures(now).get(index) ?? 0);
				}
			}
			return moving;
		},
	});
	return {
		resize: () => {
			geometry();
			engine.invalidate();
		},
		update(next: BoardView) {
			state = next;
			if (state.phase === 'winning' && state.winning.length) {
				const selection = `${state.roundId}:${state.revealId}:${state.winning.join(',')}`;
				if (payingKey !== selection) {
					payingKey = selection;
					payingAge = 0;
				}
			} else if (!['gate', 'removing'].includes(state.phase)) {
				payingKey = '';
				payingAge = 0;
			}
			tiles.forEach((tile, index) => {
				const reel = Math.floor(index / 5),
					row = index % 5,
					key = `${reel}:${row}`,
					name = state.sticky.includes(key) ? 'WILD' : state.board[reel]?.[row]?.name;
				const request = `${name}:${state.palette}`;
				if (tile.request !== request) {
					tile.request = request;
					const revision = ++tile.revision;
					tile.removal = '';
					tile.name = name;
					if (tile.cluster) tile.pose?.view.removeSlotObject('body');
					tile.cluster?.destroy();
					tile.cluster = undefined;
					tile.pose?.view.destroy({ children: true });
					tile.pose = undefined;
					ready(false);
					if (name)
						void Promise.all([
							loadRig(
								name,
								name === 'WILD' ? 'symbols' : `symbols-${state.palette}`,
								name === 'WILD' ? undefined : MOTION_ROOT,
							),
							clusterReady,
							portalReady,
						])
							.then(([data, art, portal]) => {
								if (dead || tile.request !== request || tile.revision !== revision) return;
								tile.pose = engine.pose(data);
								attachBoardPortal(tile.pose, portal);
								tile.cluster = art?.create(name);
								if (tile.cluster) {
									tile.pose.view.addSlotObject('body', tile.cluster.view);
									if (tile.card) tile.fading.push({ view: tile.card, at: performance.now() });
									tile.card = tile.cluster.card;
									tile.cards.addChildAt(tile.card, 0);
								}
								dirty = true;
								tile.root.addChild(tile.pose.view);
								updateReady();
								engine.invalidate();
							})
							.catch((error) => {
								if (!dead) {
									failed(error);
									console.error('Pixi symbol unavailable', name, error);
								}
							});
				}
				if (name && state.phase === 'removing' && state.removed.includes(key)) {
					const seed = `${state.roundId}:${state.revealId}:${key}`;
					if (tile.removal !== seed) {
						tile.removal = seed;
						void loadRig(
							name,
							name === 'WILD' ? 'symbols' : `symbols-${state.palette}`,
							name === 'WILD' ? undefined : MOTION_ROOT,
							{ remove: portalRemovalTracks(seed) },
						).then((data) => {
							if (!dead && tile.removal === seed && tile.pose) {
								tile.pose.actor.overrideAnimation(data.findAnimation('remove')!);
								dirty = true;
								engine.invalidate();
							}
						});
					}
				}
			});
			geometry();
			updateReady();
			engine.invalidate();
		},
		destroy() {
			for (let i = 0; i < 30; i++)
				engine.rewardTargets.delete(`cell:${Math.floor(i / 5)}:${i % 5}`);
			dead = true;
			remove();
			clusterArt?.destroy();
			mobileGold.destroy();
		},
	};
}
