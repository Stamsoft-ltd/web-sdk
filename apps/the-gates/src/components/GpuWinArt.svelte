<script lang="ts">
	import { visualRect } from '../game/visualRect';
	import { untrack, onMount } from 'svelte';
	import { Container, FillGradient, Graphics, Sprite, Text } from 'pixi.js';
	import { runtime } from '../game/playback.svelte';
	import { useGpu } from '../game/gpuContext';
	import { loadAssetImage } from '../game/imageAssets';
	import { hornBells, winTrumpetBlast } from '../game/winCoins';
	import { winExitFrame } from '../game/winMotion';
	import { celebrationCount } from '../game/winLayout';
	import {
		WIN_COIN_ORIGINS,
		WIN_LAYERS,
		WIN_STAGE,
		winDimAlpha,
		winLayerFrame,
		winLayerPivot,
		winLayerSrc,
		winStageFit,
		type LayerFrame,
		type WinArtKey,
	} from '../game/winLayers';
	/**
	 * Win screens v7 (Figma 11932:158358): the designer's layers animated in code over a 60% black
	 * dim: the tier word drops from the top, WIN rises from the bottom, the banner unrolls, wings
	 * unfold and flap and the plate pops in with the counting amount. Coins burst from the banner's
	 * two hexagon tips on the old trumpet beat.
	 */
	let {
		art,
		amount,
		countMs,
		format,
		reduced = false,
		onready,
	}: {
		art: WinArtKey;
		amount: number;
		countMs: number;
		format: (value: number, target?: number) => string;
		reduced?: boolean;
		onready?: (value: boolean) => void;
	} = $props();
	const gpu = useGpu();
	let host = $state<HTMLDivElement>(),
		ready = $state(false);
	onMount(() => {
		runtime.counting = !reduced;
		return () => {
			runtime.counting = false;
		};
	});
	const apply = (view: Container, base: { x: number; y: number }, f: LayerFrame, extra = 1) => {
		view.position.set(base.x + f.x, base.y + f.y);
		view.scale.set(f.scaleX * extra, f.scaleY * extra);
		view.rotation = f.rotation;
		view.alpha = f.alpha;
	};
	$effect(() => {
		const engine = gpu.engine,
			element = host,
			key = art,
			target = amount,
			duration = countMs;
		if (!engine || !element) return;
		const layers = WIN_LAYERS[key];
		let dead = false,
			remove = () => {},
			bounds: DOMRect;
		const overlay = element.closest<HTMLElement>('[data-pixi-overlay]');
		const layout = () => {
			bounds = visualRect(overlay ?? element);
		};
		const observer = new ResizeObserver(() => {
			layout();
			engine.invalidate();
		});
		observer.observe(overlay ?? element);
		// Coins only ever come from the banner tips: register them before the art has loaded, so
		// the coin layer never falls back to its centre fountain for the first frames.
		const gemBells = (offsetY: number) => {
			const origin = engine.origin,
				fit = winStageFit(bounds.width, bounds.height),
				x0 = bounds.left - origin.left + fit.x,
				y0 = bounds.top - origin.top + fit.y + offsetY;
			return WIN_COIN_ORIGINS.map((o) => ({
				x: x0 + o.x * fit.scale,
				y: y0 + o.y * fit.scale,
				dx: o.side * 0.75,
				dy: -0.66,
				radius: 32 * fit.scale,
			}));
		};
		layout();
		hornBells.list = reduced ? [] : gemBells(0);
		hornBells.blast = 0;
		hornBells.cycle = -1;
		void Promise.all([
			Promise.all(layers.map((layer) => loadAssetImage(winLayerSrc(key, layer.name)))),
			document.fonts.ready,
		])
			.then(([layerImages]) => {
				if (dead) return;
				layout();
				const root = new Container(),
					dim = new Graphics(),
					stage = new Container();
				// Figma's 60% black over the whole game (redrawn to the screen each frame).
				root.addChild(dim, stage);
				const views = layers.map((layer, i) => {
					const pivot = winLayerPivot(layer.name),
						sprite = new Sprite(engine.texture(layerImages[i])),
						view = new Container();
					sprite.anchor.set(pivot.x, pivot.y);
					sprite.width = layer.width;
					sprite.height = layer.height;
					view.addChild(sprite);
					view.label = layer.name;
					return {
						layer,
						view,
						base: { x: layer.x + pivot.x * layer.width, y: layer.y + pivot.y * layer.height },
					};
				});
				// Live amount on the plate, scaled with it.
				const plate = views.find((v) => v.layer.name === 'amount-plate')!;
				const label = new Text({
					text: untrack(() => format(target, target)),
					// The game's gold heading gradient (#ffed99 > #ffc233 55% > #e58514) with a dark
					// outline and the soft drop (user 2026-12-09: "should be gold").
					style: {
						fontFamily: 'GatesCartoon',
						fontSize: 40,
						fontWeight: '400',
						fill: new FillGradient({
							type: 'linear',
							start: { x: 0, y: 0 },
							end: { x: 0, y: 1 },
							colorStops: [
								{ offset: 0, color: '#ffed99' },
								{ offset: 0.55, color: '#ffc233' },
								{ offset: 1, color: '#e58514' },
							],
							textureSpace: 'local',
						}),
						stroke: { color: 0x140d1f, width: 5, join: 'round' },
						align: 'center',
						// Pixi 8.8.1 draws gradient text a padding-width off its box: keep it 0.
						padding: 0,
						dropShadow: { color: 0x000000, alpha: 0.55, blur: 4, distance: 3, angle: Math.PI / 2 },
					},
				});
				label.anchor.set(0.5);
				// Pixi adds the shadow distance to the right of the box; pull back half of it.
				label.pivot.x = -1.5;
				label.y = -2;
				const room = plate.layer.width - 56,
					reserve = label.getLocalBounds().width;
				label.scale.set(Math.min(1, room / Math.max(1, reserve)));
				plate.view.addChild(label);
				element.dataset.displayedAmount = label.text;
				for (const v of views) stage.addChild(v.view);
				const started = performance.now();
				let finishAt: number | null = null;
				remove = engine.register({
					root,
					overlay,
					priority: 20,
					layout,
					draw: (_dt, now) => {
						const state = untrack(() => ({
								reduced,
								finish: runtime.finishCount,
								exitAt: runtime.winExitAt,
							})),
							elapsed = now - started;
						if (state.finish && finishAt === null) finishAt = elapsed;
						const count = celebrationCount(target, elapsed, duration, state.reduced, finishAt);
						if (count.done && runtime.counting) runtime.counting = false;
						const text = untrack(() => format(count.value, target));
						if (label.text !== text) {
							label.text = text;
							label.scale.set(
								Math.min(1, room / Math.max(1, reserve, label.getLocalBounds().width)),
							);
							element.dataset.displayedAmount = text;
						}
						const origin = engine.origin,
							fit = winStageFit(bounds.width, bounds.height);
						stage.scale.set(fit.scale);
						stage.position.set(bounds.left - origin.left + fit.x, bounds.top - origin.top + fit.y);
						for (const v of views)
							apply(v.view, v.base, winLayerFrame(v.layer.name, elapsed, state.reduced));
						dim
							.clear()
							.rect(0, 0, engine.app.screen.width, engine.app.screen.height)
							.fill({ color: 0x000000, alpha: winDimAlpha(elapsed, state.reduced) });
						const exit = winExitFrame(
							state.exitAt ? now - state.exitAt : 0,
							engine.app.screen.height + WIN_STAGE.height * fit.scale,
							state.reduced,
						);
						root.y = exit.y;
						root.alpha = exit.alpha;
						// The art slides out; the dim stays put and only fades.
						dim.y = -exit.y;
						// Coins burst from the banner gems, outward and up, on the blast beat.
						const blast = state.exitAt ? { value: 0, cycle: -1 } : winTrumpetBlast(elapsed, state.reduced);
						hornBells.list = state.reduced || state.exitAt ? [] : gemBells(root.y);
						hornBells.blast = blast.value;
						hornBells.cycle = blast.cycle;
						if (!ready) ready = true;
						return !state.reduced || elapsed < 200 || (state.exitAt > 0 && !exit.done);
					},
				});
			})
			.catch((error) => {
				if (!dead) gpu.error = String(error);
			});
		return () => {
			dead = true;
			observer.disconnect();
			remove();
			hornBells.list = [];
			hornBells.cycle = -1;
			ready = false;
			runtime.counting = false;
		};
	});
	$effect(() => {
		reduced;
		runtime.winExitAt;
		gpu.engine?.invalidate();
	});
	$effect(() => onready?.(ready));
</script>

<div
	bind:this={host}
	class="gpu-win-art"
	data-renderer="pixi-webgl"
	data-win-layers={`wins-v7/${art}`}
	data-final-amount={amount}
	role="img"
	aria-label={format(amount, amount)}
></div>

<style>
	.gpu-win-art {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
</style>
