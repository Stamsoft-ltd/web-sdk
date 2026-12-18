<script lang="ts">
	import { visualRect } from '../game/visualRect';
	import { portalPalette } from '../game/portalClose';
	import { applyPortalClose, drawPortalClose } from '../game/portalCloseVfx';
	import { PORTRAIT_ART_ROOT } from '../game/art';
	import { playGameSound, GATE_CLOSE_LEAD } from '../game/audio';
	import { untrack, onMount } from 'svelte';
	import { Container, FillGradient, Text, Matrix, Graphics, Sprite } from 'pixi.js';
	import { artTier } from '../game/art';
	import { loadAssetImage } from '../game/imageAssets';
	import {
		BONUS_LAYERS,
		bonusLayerFrame,
		bonusLayerPivot,
		bonusLayerSrc,
		type BonusLayer,
	} from '../game/bonusLayers';
	import { winStageFit } from '../game/winLayers';
	import { Physics } from '@esotericsoftware/spine-core';
	import { useGpu } from '../game/gpuContext';
	import { runtime } from '../game/playback.svelte';
	import { MOTION_ROOT } from '../game/art';
	import { loadRig } from '../game/spine';
	import { bonusTransitionFrame } from '../game/bonusTransition';
	import { gateCycleTracks } from '../game/gateAnimation';
	import { projectFullscreenGate } from '../game/gateViewport';
	import { celebrationCount } from '../game/winLayout';
	import { t } from '../i18n';
	let {
		skin,
		summary,
		spins,
		amount,
		format,
		reduced = false,
	}: {
		skin: string;
		summary: boolean;
		spins: number;
		amount: number;
		format: (value: number, target?: number) => string;
		reduced?: boolean;
	} = $props();
	const gpu = useGpu();
	let host = $state<HTMLDivElement>();
	onMount(() => {
		runtime.counting = summary && !reduced;
		return () => {
			runtime.counting = false;
		};
	});
	$effect(() => {
		const engine = gpu.engine,
			element = host,
			tier = skin,
			isSummary = summary,
			target = amount,
			spinCount = spins;
		if (!engine || !element) return;
		let dead = false,
			remove = () => {},
			bounds: DOMRect;
		const layout = () => {
			bounds = visualRect(element);
		};
		const observer = new ResizeObserver(() => {
			layout();
			engine.invalidate();
		});
		observer.observe(element);
		// Bonus won and the bonus summary share the v8 layered art (Figma 11948:6133): the summary
		// swaps YOU WON for a live BONUS COMPLETE and puts the counting total on the plate.
		const layered: BonusLayer[] | null = BONUS_LAYERS[artTier(tier)];
		void Promise.all([
			layered
				? Promise.all(layered.map((layer) => loadAssetImage(bonusLayerSrc(artTier(tier), layer.name))))
				: loadRig(`bonus-${tier}`, `bonus-${tier}`, MOTION_ROOT),
			loadRig(
				`gate-${tier}`,
				`gate-${tier}`,
				engine.app.screen.width < engine.app.screen.height ? PORTRAIT_ART_ROOT : MOTION_ROOT,
				{
					cycle: gateCycleTracks(`bonus:${tier}:${isSummary}`),
				},
			),
			document.fonts.ready,
		])
			.then(([data, gateData]) => {
				if (dead) return;
				const root = new Container(),
					content = new Container(),
					gate = engine.pose(gateData),
					award = new Container(),
					pose = layered ? null : engine.pose(data as Exclude<typeof data, HTMLImageElement[]>);
				pose?.actor.playIntro('enter', 'idle');
				const overlayElement = element.closest<HTMLElement>('[data-pixi-overlay]') ?? element;
				const stage = new Container();
				const views = (layered ?? []).map((layer, i) => {
					const pivot = bonusLayerPivot(layer.name),
						sprite = new Sprite(engine.texture((data as HTMLImageElement[])[i])),
						view = new Container();
					sprite.anchor.set(pivot.x, pivot.y);
					sprite.width = layer.width;
					sprite.height = layer.height;
					view.addChild(sprite);
					view.label = layer.name;
					stage.addChild(view);
					return { layer, view, base: { x: layer.x + pivot.x * layer.width, y: layer.y + pivot.y * layer.height } };
				});
				let relayoutPlate = () => {},
					plateCount: Text | null = null;
				const makeText = (text: string, size: number, color = 0xfff3ad) => {
					const label = new Text({
						text,
						style: {
							fontFamily: 'GatesCartoon',
							fontSize: size,
							fill: color,
							align: 'center',
							stroke: { color: 0x052746, width: 2, join: 'round' },
							// Bounds = the inked glyphs, so the plaque can centre what is visible.
							padding: 0,
							trim: true,
						},
					});
					label.anchor.set(0.5);
					return label;
				};
				const value = makeText(isSummary ? format(target, target) : String(spinCount), 52),
					caption = makeText(t(isSummary ? 'TOTAL WIN' : 'FREE SPINS'), 19, 0xffffff),
					heading = makeText(t('BONUS COMPLETE'), 32, 0xffdd52);
				// The plaque (bonus-counter-blank.png, 260 × 145 in award space) has its navy well
				// at y -42…+46: the amount and its caption stack as one block centred in it.
				const WELL_TOP = -42,
					WELL_BOTTOM = 46,
					AWARD_GAP = 7;
				const stackAward = () => {
					const valueH = value.height,
						captionH = caption.height,
						top = (WELL_TOP + WELL_BOTTOM) / 2 - (valueH + AWARD_GAP + captionH) / 2;
					value.position.y = top + valueH / 2;
					caption.position.y = top + valueH + AWARD_GAP + captionH / 2;
				};
				// Live spin count on the shared plate (v7, Figma frame_1 300x90 + "10" / "FREE SPINS":
				// white Titan One with a navy outline, the number larger).
				const plate = views.find((v) => v.layer.name === 'spins-plate');
				if (plate) {
					const spinText = (text: string, size: number) =>
						new Text({
							text,
							style: {
								fontFamily: 'GatesCartoon',
								fontSize: size,
								fill: 0xffffff,
								stroke: { color: 0x0a1f52, width: size * 0.16, join: 'round' },
								dropShadow: { color: 0x000000, alpha: 0.35, blur: 2, distance: 2, angle: Math.PI / 2 },
							},
						});
					const count = spinText(isSummary ? format(target, target) : String(spinCount), 40),
						words = spinText(t(isSummary ? 'TOTAL WIN' : 'FREE SPINS').toUpperCase(), 21);
					const line = new Container();
					line.addChild(count, words);
					relayoutPlate = () => {
						words.x = count.width + 8;
						words.y = (count.height - words.height) / 2 + 3;
						line.pivot.set((count.width + 8 + words.width) / 2, count.height / 2);
						line.y = -3;
						line.scale.set(1);
						line.scale.set(Math.min(1, (plate.layer.width - 70) / Math.max(1, line.width)));
					};
					relayoutPlate();
					plateCount = count;
					plate.view.addChild(line);
				}
				// Summary: BONUS COMPLETE in YOU WON's place, in the gold heading gradient.
				const youWon = views.find((v) => v.layer.name === 'text-you-won');
				if (isSummary && youWon) {
					youWon.view.removeChildren();
					const done = new Text({
						text: t('BONUS COMPLETE').toUpperCase(),
						style: {
							fontFamily: 'GatesCartoon',
							fontSize: 52,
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
							stroke: { color: 0x140d1f, width: 6, join: 'round' },
							// Pixi 8.8.1 draws gradient text a padding-width off its box: keep it 0.
							padding: 0,
							dropShadow: { color: 0x000000, alpha: 0.55, blur: 4, distance: 3, angle: Math.PI / 2 },
						},
					});
					const pivot = bonusLayerPivot('text-you-won');
					done.anchor.set(0.5);
					done.pivot.x = -1.5;
					done.position.set((0.5 - pivot.x) * youWon.layer.width, (0.5 - pivot.y) * youWon.layer.height);
					// Wider than YOU WON's box is fine; keep it within the banner's width.
					done.scale.set(Math.min(1, 560 / Math.max(1, done.width), (youWon.layer.height + 8) / Math.max(1, done.height)));
					youWon.view.addChild(done);
				}
				heading.visible = isSummary;
				heading.position.y = -240;
				const reserve = value.getLocalBounds().width;
				value.scale.set(Math.min(1, 210 / Math.max(1, reserve)));
				caption.scale.set(Math.min(1, 200 / Math.max(1, caption.getLocalBounds().width)));
				stackAward();
				award.addChild(value, caption);
				root.addChild(gate.view, content);
				if (pose) content.addChild(pose.view, award, heading);
				else content.addChild(stage);
				const closeFx = new Graphics();
				root.addChild(closeFx);
				const started = performance.now();
				let finishAt: number | null = null;
				let beatId = -1;
				const playedBeats = new Set<string>();
				remove = engine.register({
					root,
					overlay: element.closest('[data-pixi-overlay]'),
					priority: 20,
					layout,
					draw: (dt, now) => {
						const state = untrack(() => ({
							reduced,
							finish: runtime.finishCount,
							transition: runtime.bonusTransition,
						}));
						const elapsed = now - started;
						if (pose) {
							pose.begin();
							if (state.reduced) pose.actor.sample('setup', 0);
							else pose.actor.update(dt * (isSummary ? 1 : 0.7));
						}
						if (state.finish && finishAt === null) finishAt = elapsed;
						if (isSummary) {
							const count = celebrationCount(target, elapsed, 1050, state.reduced, finishAt);
							if (count.done && runtime.counting) runtime.counting = false;
							const text = untrack(() => format(count.value, target));
							if (plateCount && plateCount.text !== text) {
								plateCount.text = text;
								relayoutPlate();
							}
							if (value.text !== text) {
								value.text = text;
								value.scale.set(
									Math.min(1, 210 / Math.max(1, reserve, value.getLocalBounds().width)),
								);
								stackAward();
							}
						}
						const scale = Math.min(bounds.width / 800, bounds.height / 600),
							origin = engine.origin,
							cx = bounds.left - origin.left + bounds.width / 2,
							cy = bounds.top - origin.top + bounds.height / 2;
						if (pose) {
							pose.view.position.set(cx, cy);
							pose.view.scale.set(scale, -scale);
							const bone = pose.actor.skeleton.findBone('award')!;
							award.setFromMatrix(
								new Matrix(
									scale * bone.a,
									-scale * bone.c,
									-scale * bone.b,
									scale * bone.d,
									cx + scale * bone.worldX,
									cy - scale * bone.worldY,
								),
							);
							award.alpha = pose.actor.skeleton.findSlot('award')?.color.a ?? 1;
						} else {
							// Layered art fills the whole overlay like the win screens.
							const full = visualRect(overlayElement),
								fit = winStageFit(full.width, full.height);
							stage.scale.set(fit.scale);
							stage.position.set(full.left - origin.left + fit.x, full.top - origin.top + fit.y);
							for (const v of views) {
								const f = bonusLayerFrame(v.layer.name, elapsed, state.reduced);
								v.view.position.set(v.base.x + f.x, v.base.y + f.y);
								v.view.scale.set(f.scaleX, f.scaleY);
								v.view.rotation = f.rotation;
								v.view.alpha = f.alpha;
							}
						}
						heading.position.set(cx, cy - 270 * scale);
						heading.scale.set(scale);
						const transition = bonusTransitionFrame(state.transition, now);
						if (
							state.transition &&
							['entry', 'exit'].includes(state.transition.kind) &&
							!state.transition.reduced
						) {
							const audioId = state.transition.startedAt;
							if (audioId !== beatId) {
								beatId = audioId;
								playedBeats.clear();
							}
							for (const [cue, at] of [
								['gate-close', 0.36 - GATE_CLOSE_LEAD],
								['portal', 0.58],
							] as const) {
								if (cue === 'portal' && state.transition.kind === 'exit') continue;
								if (
									(state.transition.kind === 'entry' || now - state.transition.startedAt >= 700) &&
									transition.gateTime >= at &&
									!playedBeats.has(cue)
								) {
									playedBeats.add(cue);
									if (transition.gateTime - at < 0.15) playGameSound(cue);
								}
							}
						}
						content.pivot.set(cx, cy);
						content.position.set(cx, cy);
						content.scale.set(Math.max(0.0001, transition.artScale));
						content.alpha = transition.artAlpha;
						content.rotation = transition.rotation;
						closeFx.clear();
						gate.view.visible = transition.gateVisible;
						if (transition.gateVisible) {
							gate.begin();
							gate.actor.sample('cycle', transition.gateTime);
							if (
								state.transition?.kind === 'hold' ||
								state.transition?.kind === 'dismiss' ||
								(state.transition?.kind === 'entry' && transition.gateTime >= 1.1)
							) {
								const vortex = gate.actor.skeleton.findBone('portal-vortex');
								if (vortex) vortex.rotation = 100 + (now - started) * 0.12;
								gate.actor.skeleton.updateWorldTransform(Physics.update);
							}

							if (transition.portalClose !== null && transition.portalClose !== undefined) {
								applyPortalClose(gate.actor.skeleton, transition.portalClose, state.reduced);
								drawPortalClose(
									closeFx,
									transition.portalClose,
									engine.app.screen.width / 2,
									engine.app.screen.height / 2,
									Math.min(engine.app.screen.width, engine.app.screen.height) * (170 / 440),
									portalPalette(tier),
									state.reduced,
								);
							}
							// The layered v7 won screens have nothing behind the banner: the rig's old
							// lifebuoy rim + swirl would show as a white ring (user 2026-12-09).
							if (!transition.portalVisible || layered) {
								for (const name of ['portal-vortex', 'portal-rim']) {
									const slot = gate.actor.skeleton.findSlot(name);
									if (slot) slot.color.a = 0;
								}
							}
							const width = engine.app.screen.width,
								height = engine.app.screen.height;
							const gateScale = projectFullscreenGate(gate.actor.skeleton, width, height);
							gate.view.position.set(width / 2, height / 2);
							gate.view.scale.set(gateScale, -gateScale);
						}
						element.dataset.bonusTransition = state.transition?.kind ?? 'hold';
						element.dataset.bonusScale = transition.artScale.toFixed(3);

						const playing = pose?.actor.state.getCurrent(0)?.animation?.name ?? 'layers-v6';
						if (element.dataset.spinePlaying !== playing) element.dataset.spinePlaying = playing;
						const text = value.text;
						if (element.dataset.displayedAmount !== text) element.dataset.displayedAmount = text;
						return !state.reduced || !transition.done;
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
			runtime.counting = false;
		};
	});
	$effect(() => {
		reduced;
		runtime.bonusTransition;
		runtime.baseCountersReset;
		gpu.engine?.invalidate();
	});
</script>

<div
	bind:this={host}
	class="gpu-bonus-art"
	data-renderer="pixi-webgl"
	data-spine-rig={`bonus-${skin}`}
	role="img"
	aria-label={summary
		? `${t('BONUS COMPLETE')} · ${format(amount, amount)}`
		: `${t(skin.toUpperCase())} · ${spins} ${t('FREE SPINS')}`}
></div>

<style>
	.gpu-bonus-art {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
</style>
