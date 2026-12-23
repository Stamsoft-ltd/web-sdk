<script lang="ts">
	import {
		MASCOT_ENTRY_DELAY_MS,
		MASCOT_ENTRY_MS,
		liveBonusBox,
		mascotBox,
		mascotStill,
	} from '../game/mascot';
	import type { MascotReaction } from '../game/mascotReactions';
	import { COVERED, sefi, type Scene } from '../game/mascotRig';
	import { mountSefi, rigBox, type RigView } from '../game/mascotRigView';

	/** The live cat (game/mascotRig.ts) of the base game, the bonuses (Super: after its intro video) and DEGEN mode. */
	let {
		layoutWidth,
		visible,
		reduced,
		warm = false,
		instant = false,
		concealed = false,
		bonus = false,
		scene = null,
		onarrive,
		onend,
	}: {
		layoutWidth: number;
		visible: boolean;
		reduced: boolean;
		/** Get ready while hidden. */
		warm?: boolean;
		/** Already in place (from the splash or a bonus): no hop in. */
		instant?: boolean;
		/** Not shown yet: the splash cat is still flying here. */
		concealed?: boolean;
		/** Stand where the bonus cats stand. */
		bonus?: boolean;
		/** Super bonus (nile: she takes over from the intro video under a burst of water), Normal (dance), Hidden (god), DEGEN (evil). */
		scene?: Scene;
		/** The water covers the intro: it can go. */
		onarrive?: () => void;
		onend?: (reaction: MascotReaction) => void;
	} = $props();
	let canvas = $state<HTMLCanvasElement>(),
		view = $state.raw<RigView>(),
		ready = $state(false),
		failed = $state(false),
		due = $state(false),
		mounted = $state(false);
	const still = $derived(bonus ? liveBonusBox(layoutWidth) : mascotBox('base', layoutWidth)),
		box = $derived(rigBox(still)),
		arrived = $derived(visible && due && (ready || failed));
	$effect(() => {
		if (warm || visible) mounted = true;
	});
	$effect(() => {
		if (!canvas) return;
		const mountedView = mountSefi(canvas, {
			ready: () => (ready = true),
			error: () => (failed = true),
			end: (reaction) => onend?.(reaction),
		});
		view = mountedView;
		return () => {
			mountedView.destroy();
			view = undefined;
		};
	});
	$effect(() => {
		if (!visible) {
			due = false;
			return;
		}
		if (scene) {
			due = true;
			// The phone has no intro video, so no water to cover it either.
			const now = performance.now() / 1000,
				acts = !reduced && (scene !== 'nile' || layoutWidth === 1200),
				timer =
					scene === 'nile' ? setTimeout(() => onarrive?.(), acts ? COVERED * 1000 : 0) : undefined;
			sefi.enter(scene, now);
			if (acts) sefi.perform(scene === 'god' && layoutWidth !== 1200 ? 'bless' : scene, now);
			return () => {
				clearTimeout(timer);
				sefi.enter(null, performance.now() / 1000);
			};
		}
		if (reduced || instant || due) {
			due = true;
			return;
		}
		const timer = setTimeout(() => {
			due = true;
			// In from the air: the leap from its take-off on, landing as the path below does.
			const now = performance.now() / 1000;
			sefi.perform('leap', now - 0.4, now);
		}, MASCOT_ENTRY_DELAY_MS);
		return () => clearTimeout(timer);
	});
	// After the effect above: her first picture already has the act it started.
	$effect(() => view?.set({ running: visible && !failed, still: reduced }));
</script>

{#if mounted && !failed}<canvas
		bind:this={canvas}
		class="mascot"
		class:arrived
		class:instant={instant || reduced || bonus || !!scene}
		class:concealed
		class:over={scene === 'nile' || scene === 'god'}
		class:flight={scene === 'god' && !reduced && layoutWidth === 1200}
		data-scene={scene}
		data-clip="base"
		data-renderer="rig"
		aria-hidden="true"
		style={`left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;--mascot-entry:${MASCOT_ENTRY_MS}ms`}
	></canvas>{/if}
{#if failed}<img
		class="mascot"
		class:arrived
		class:instant={instant || reduced || bonus || !!scene}
		class:concealed
		src={mascotStill('base')}
		alt=""
		aria-hidden="true"
		draggable="false"
		style={`left:${still.left}px;top:${still.top}px;width:${still.width}px;height:${still.height}px;--mascot-entry:${MASCOT_ENTRY_MS}ms`}
	/>{/if}

<style>
	.mascot {
		position: absolute;
		/* Over the Press Play bar, like Mascot.svelte: she sits on the floor in front of its right end. */
		z-index: 7;
		pointer-events: none;
		user-select: none;
		/* Her feet. */
		transform-origin: 53% 96.3%;
		visibility: hidden;
	}
	.mascot.arrived {
		visibility: visible;
		animation: sefi-hop var(--mascot-entry) cubic-bezier(0.25, 0.8, 0.3, 1) both;
	}
	.mascot.arrived.instant {
		animation: none;
	}
	/* Over the intro video she takes over from. */
	.mascot.over {
		z-index: 8;
	}
	.mascot.concealed {
		visibility: hidden;
	}
	/* Hidden bonus: out over the reels and back, in step with ACTS.god (up at 0.34 s, down at 2.95 s). */
	.mascot.arrived.flight {
		animation: sefi-flight 3.6s linear;
	}
	@keyframes sefi-flight {
		0%,
		9.4% {
			transform: none;
			animation-timing-function: cubic-bezier(0.3, 0, 0.2, 1);
		}
		32% {
			transform: translate(-141%, -4%) scale(1.72);
			animation-timing-function: ease-in-out;
		}
		44% {
			transform: translate(-141%, -9%) scale(1.78);
			animation-timing-function: ease-in-out;
		}
		56% {
			transform: translate(-141%, -4%) scale(1.72);
			animation-timing-function: cubic-bezier(0.6, 0, 0.6, 1);
		}
		82%,
		100% {
			transform: none;
		}
	}
	@keyframes sefi-hop {
		0% {
			opacity: 0;
			transform: translate(9.4%, 17.6%) scale(0.5);
		}
		22% {
			opacity: 1;
		}
		48% {
			transform: translate(0, -6.5%);
		}
		68% {
			transform: none;
		}
		100% {
			opacity: 1;
			transform: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.mascot.arrived {
			animation: none;
		}
	}
</style>
