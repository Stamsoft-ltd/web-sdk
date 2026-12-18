<script lang="ts">
	import { gateCloseProgress, portalPalette } from '../game/portalClose';
	import { applyPortalClose, drawPortalClose } from '../game/portalCloseVfx';
	import { playGameSound, GATE_CLOSE_LEAD } from '../game/audio';
	import { untrack } from 'svelte';
	import { Container, Matrix, Graphics, Sprite, NineSliceSprite } from 'pixi.js';
	import { createRewardFlight } from '../game/gpuRewardFlight';
	import { PLAQUE_TEXT_FIT, PLAQUE_TEXT_MAX_WIDTH, rewardVisual, rewardMotion } from '../game/rewardVisual';
	import { drawRewardBadge, RewardLabel } from '../game/gpuRewardBadge';
	import {
		MULT_RING_ORDER,
		MULT_RING_FILES,
		MULT_PLAQUE_SLICE,
		multRingBox,
		multiplierRingFrame,
	} from '../game/multiplierRing';
	import { REWARD_FLIGHT_START_MS } from '../game/rewardDelivery';
	import { dingRewardArrival } from '../game/rewardAudio';
	import { runtime, arriveGateReward } from '../game/playback.svelte';
	import { MOTION_ROOT, PORTRAIT_ART_ROOT, BASE_GATE_ROOT, artTier, SYMBOL_TILES } from '../game/art';
	import { loadAssetImage } from '../game/imageAssets';
	import { loadRig } from '../game/spine';
	import { useGpu } from '../game/gpuContext';
	import { gateCycleTracks, GATE_CYCLE } from '../game/gateAnimation';
	import { gatePresentationFrame, GATE_REWARD_ENTER_MS } from '../game/gatePlayback';
	import { projectFullscreenGate } from '../game/gateViewport';
	import { t } from '../i18n';
	let { rewardText }: { rewardText: string } = $props();
	const gpu = useGpu(),
		skin = $derived(
			(runtime.sceneTierOverride ? runtime.sceneTierOverride.tier : runtime.game.tier) === null
				? 'base'
				: artTier(runtime.sceneTierOverride ? runtime.sceneTierOverride.tier : runtime.game.tier),
		),
		gateOpen = $derived(runtime.game.gateOpen && runtime.phase !== 'removing'),
		gateEvent = $derived(`${runtime.roundId}:${runtime.game.gateEventId}`);
	let overlay = $state<HTMLDivElement>();
	$effect(() => {
		const engine = gpu.engine,
			element = overlay,
			event = gateEvent,
			tier = skin;
		if (!engine || !element || !gateOpen) return;
		let dead = false,
			remove = () => {},
			destroyFlight = () => {};
		void Promise.all([
			loadRig(
				`gate-${tier}`,
				`gate-${tier}`,
				tier === 'base'
					? BASE_GATE_ROOT
					: engine.app.screen.width < engine.app.screen.height
						? PORTRAIT_ART_ROOT
						: MOTION_ROOT,
				{ cycle: gateCycleTracks(event) },
			),
			loadAssetImage(SYMBOL_TILES.WILD),
			Promise.all(MULT_RING_FILES.map((file) => loadAssetImage(file))),
		])
			.then(([data, wildImage, ringImages]) => {
				if (dead) return;
				const pose = engine.pose(data),
					root = new Container(),
					award = new Container();
				root.addChild(pose.view, award);
				// Portal v6 (Figma 11901:24242): disc, ring, gems and sparkles replace the rig's
				// lifebuoy rim + swirl. Attached to the rim slot so the doors still close over it;
				// it copies that slot's transform and alpha each frame (open / close motion).
				const ring = new Container(),
					ringArt = new Container(),
					ringParts = Object.fromEntries(
						MULT_RING_ORDER.map((name) => {
							const box = multRingBox(name),
								sprite = new Sprite(engine.texture(ringImages[MULT_RING_ORDER.indexOf(name)]));
							sprite.anchor.set(0.5);
							sprite.position.set(box.x, box.y);
							sprite.width = box.width;
							sprite.height = box.height;
							ringArt.addChild(sprite);
							return [name, sprite];
						}),
					);
				ringArt.scale.set(1, -1); // skeleton space is y-up
				ring.addChild(ringArt);
				pose.view.addSlotObject('portal-rim', ring);
				const plaqueBox = multRingBox('plaque'),
					plaque = new NineSliceSprite({
						texture: engine.texture(ringImages[MULT_RING_ORDER.length]),
						leftWidth: MULT_PLAQUE_SLICE,
						rightWidth: MULT_PLAQUE_SLICE,
						topHeight: MULT_PLAQUE_SLICE,
						bottomHeight: MULT_PLAQUE_SLICE,
					});
				const label = new RewardLabel();
				const badge = new Graphics();
				award.addChild(badge, plaque, label);
				// Sticky Wild award: the restyle's Wild tile (Figma 11751:23542).
				const wildTexture = engine.texture(wildImage),
					wild = new Sprite(wildTexture);
				wild.anchor.set(0.5);
				wild.width = 118;
				wild.height = (118 * 180) / 220;
				wild.position.set(46, 0);
				award.addChild(wild);
				const flight = createRewardFlight(
					engine,
					root,
					(id, index) => {
						if (arriveGateReward(id, index))
							dingRewardArrival(index, runtime.rewardDelivery?.reward.kind);
					},
					wildTexture,
					plaque.texture,
				);
				destroyFlight = () => flight.destroy();
				const closeFx = new Graphics();
				root.addChild(closeFx);
				const audioBeats = new Set<string>();
				let revealFor: number | null = null;
				remove = engine.register({
					root,
					overlay: element,
					priority: 30,
					layout: () => {},
					draw: (_dt, now) => {
						const state = untrack(() => ({
							factor: runtime.gateSpeedFactor,
							open: runtime.game.gateOpen,
							order: runtime.game.rewardOrder,
							count: runtime.game.rewardCount,
							start: runtime.gateStartedAt,
							reward: runtime.gateRewardStartedAt,
							reduced: runtime.reduced,
							text: rewardText,
							delivery: runtime.rewardDelivery,
						}));
						const frame = gatePresentationFrame(
								state.start + (now - state.start) * state.factor,
								state.start,
								state.reward === null
									? null
									: state.start + (state.reward - state.start) * state.factor,
								state.order,
								state.count,
							),
							time = frame.time;
						if (state.open && !state.reduced) {
							// Hidden's later awards reuse the open portal: one reveal per reward, no replayed doors.
							if (state.reward !== revealFor) {
								revealFor = state.reward;
								audioBeats.delete('reveal');
							}
							for (const [cue, at] of [
								['gate-close', GATE_CYCLE.impact - GATE_CLOSE_LEAD],
								['portal', GATE_CYCLE.openStart],
								['reveal', GATE_CYCLE.rewardStart],
							] as const) {
								if (time >= at && !audioBeats.has(cue)) {
									audioBeats.add(cue);
									if (time - at < 0.15) playGameSound(cue);
								}
							}
						}
						pose.begin();
						pose.actor.sample(
							state.open ? 'cycle' : 'setup',
							state.open
								? state.reduced && time < GATE_CYCLE.rewardHoldEnd
									? GATE_CYCLE.rewardStart
									: time
								: 0,
						);
						if (frame.doorsHidden)
							for (const name of ['door-left', 'door-right']) {
								const slot = pose.actor.skeleton.findSlot(name);
								if (slot) slot.color.a = 0;
							}
						if (frame.portalStable) {
							const portal = pose.actor.skeleton.findBone('portal-root');
							if (portal) {
								portal.scaleX = 1;
								portal.scaleY = 1;
							}
							for (const name of ['portal-rim', 'portal-vortex']) {
								const slot = pose.actor.skeleton.findSlot(name);
								if (slot) slot.color.a = 1;
							}
						}
						closeFx.clear();
						const closing = gateCloseProgress(time);
						if (!frame.portalStable && time >= GATE_CYCLE.rewardHoldEnd) {
							applyPortalClose(pose.actor.skeleton, closing, state.reduced);
							drawPortalClose(
								closeFx,
								closing,
								engine.app.screen.width / 2,
								engine.app.screen.height / 2,
								Math.min(engine.app.screen.width, engine.app.screen.height) * (170 / 440),
								portalPalette(tier),
								state.reduced,
							);
						}
						if (frame.ended) for (const slot of pose.actor.skeleton.slots) slot.color.a = 0;
						element.style.setProperty('--gate-shade', String(frame.backdrop));
						const width = engine.app.screen.width,
							height = engine.app.screen.height,
							scale = projectFullscreenGate(pose.actor.skeleton, width, height);
						pose.view.position.set(width / 2, height / 2);
						pose.view.scale.set(scale, -scale);
						const rim = pose.actor.skeleton.findSlot('portal-rim'),
							vortex = pose.actor.skeleton.findSlot('portal-vortex');
						if (rim) {
							const b = rim.bone;
							ring.setFromMatrix(new Matrix(b.a, b.c, b.b, b.d, b.worldX, b.worldY));
							ring.alpha = rim.color.a * pose.actor.skeleton.color.a;
							ring.visible = ring.alpha > 0;
							rim.color.a = 0;
						}
						if (vortex) vortex.color.a = 0;
						const ringFrame = multiplierRingFrame(now - state.start, state.reduced);
						ringParts.disc.rotation = ringFrame.discRotation;
						ringParts.sparkles.alpha = ringFrame.sparkles;
						const bone = pose.actor.skeleton.findBone('reward'),
							slot = pose.actor.skeleton.findSlot('reward');
						const sticky = state.delivery?.reward.kind === 'stickyWild';
						wild.visible = sticky;
						const rewardLabel = sticky
							? `${state.delivery!.reward.kind === 'stickyWild' ? state.delivery!.reward.positions.length : 0}×`
							: state.text;
						if (label.text !== rewardLabel) label.text = rewardLabel;
						const visual = rewardVisual(state.delivery?.reward),
							motion = rewardMotion(
								state.delivery?.reward.kind,
								state.delivery
									? (now - state.delivery.startedAt) * (state.delivery.speedFactor ?? 1) -
											GATE_REWARD_ENTER_MS
									: 0,
								0,
								state.reduced,
							);
						label.setColors(visual.fill, visual.accent);
						label.x = sticky ? -53 : 0;
						const flying =
							!!state.delivery &&
							(now - state.delivery.startedAt) * (state.delivery.speedFactor ?? 1) >=
								REWARD_FLIGHT_START_MS;
						award.visible = !!bone && state.order > 0 && !frame.ended && !flying;
						flight.draw(state.delivery, state.text, now, scale, state.reduced);
						if (bone) {
							const fit = Math.min(
								visual.badge === 'rounded' && !sticky ? PLAQUE_TEXT_FIT : 1,
								(sticky ? 80 : visual.badge === 'rounded' ? PLAQUE_TEXT_MAX_WIDTH : visual.badge ? 145 : 185) /
									Math.max(1, label.getLocalBounds().width),
							);
							label.scale.set(fit * motion.scale);
							label.y = motion.y;
							label.rotation = motion.rotation;
							const bounds = label.getLocalBounds();
							drawRewardBadge(badge, visual, bounds.width * fit, bounds.height * fit);
							plaque.visible = visual.badge === 'rounded';
							if (plaque.visible) {
								// The design's plaque at its size, wider only for long values.
								// Geometry in texture px (so the slices keep their size), scaled to rig units.
								const k = plaqueBox.width / plaque.texture.width,
									w = Math.max(plaqueBox.width, bounds.width * fit + 34) / k;
								plaque.width = w;
								plaque.height = plaque.texture.height;
								plaque.pivot.set(w / 2, plaque.texture.height / 2);
								plaque.scale.set(k * motion.scale);
								plaque.position.set(0, motion.y);
								plaque.rotation = motion.rotation;
							}
							badge.scale.set(motion.scale);
							badge.y = motion.y;
							badge.rotation = motion.rotation;
							award.setFromMatrix(
								new Matrix(
									scale * bone.a,
									-scale * bone.c,
									-scale * bone.b,
									scale * bone.d,
									width / 2 + scale * bone.worldX,
									height / 2 - scale * bone.worldY,
								),
							);
							award.alpha = slot?.color.a ?? 1;
						}
						element.dataset.gateTime = time.toFixed(3);
						element.dataset.gateEnded = String(frame.ended);
						element.dataset.rewardOrder = String(state.order);
						element.dataset.rewardKind = state.delivery?.reward.kind ?? '';
						element.dataset.rewardDelivery = flying ? 'flying' : 'portal';
						element.dataset.rewardArrivals = String(state.delivery?.arrived.length ?? 0);
						element.dataset.renderer = 'pixi-webgl';
						return state.open && !frame.ended;
					},
				});
			})
			.catch((error) => {
				if (!dead) {
					gpu.error = String(error);
					console.error('Pixi gate unavailable', error);
				}
			});
		return () => {
			dead = true;
			destroyFlight();
			remove();
		};
	});
	$effect(() => {
		runtime.game.rewardOrder;
		runtime.gateRewardStartedAt;
		runtime.reduced;
		rewardText;
		gpu.engine?.invalidate();
	});
</script>

<div
	bind:this={overlay}
	class="temple-gate"
	data-pixi-overlay
	data-pixi-shade="true"
	class:open={gateOpen}
	data-skin={skin}
	aria-hidden={!gateOpen}
	role="img"
	aria-label={`${t('GATE')} · ${t(runtime.game.tier ? skin.toUpperCase() : 'BASE')}${runtime.game.gateOpen && runtime.game.rewardOrder > 0 ? ` · ${rewardText}` : ''}`}
></div>

<style>
	.temple-gate {
		position: fixed;
		inset: 0;
		z-index: 30;
		overflow: hidden;
		pointer-events: none;
		visibility: hidden;
	}
	.temple-gate.open {
		visibility: visible;
	}
</style>
