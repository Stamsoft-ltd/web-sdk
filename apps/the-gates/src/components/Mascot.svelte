<script lang="ts">
	import {
		MASCOT_ENTRY_DELAY_MS,
		MASCOT_ENTRY_MS,
		MASCOT_FALLBACK_MS,
		mascotBox,
		mascotOnce,
		mascotRate,
		mascotSeamless,
		mascotSource,
		mascotStacked,
		mascotStill,
		type MascotClip,
	} from '../game/mascot';
	import { playStacked } from '../game/stackedVideo';

	let {
		clip,
		layoutWidth,
		visible,
		reduced,
		warm = false,
		suppressed = false,
		instant = false,
		concealed = false,
		onend,
		onarrive,
	}: {
		clip: MascotClip;
		layoutWidth: number;
		visible: boolean;
		reduced: boolean;
		warm?: boolean;
		/** Hidden and paused while another clip stands in (the base idle under Big Win). */
		suppressed?: boolean;
		/** Arrives at once without the hop: the splash cat flew here and hands over in place. */
		instant?: boolean;
		/** Playing but not drawn (the splash cat is still flying in on top of it). */
		concealed?: boolean;
		/** One-shot that returns to the idle: called when it ends, fails or is skipped. */
		onend?: () => void;
		/** First frame is on screen (video playing, or its still shown). */
		onarrive?: () => void;
	} = $props();
	const box = $derived(mascotBox(clip, layoutWidth));
	// One-shot clips (the Normal evil / Hidden god Sefi) start in place on cue and hold their last frame.
	const once = $derived(mascotOnce(clip));
	const seamless = $derived(mascotSeamless(clip));
	const rate = $derived(mascotRate(clip));
	let video = $state<HTMLVideoElement>();
	// Safari: the <video> is a stacked-alpha H.264 feed (colour over alpha) drawn into this
	// canvas by WebGL; the canvas is what shows. Other engines show the VP9-alpha <video>.
	let canvas = $state<HTMLCanvasElement>();
	const stacked = $derived(mascotStacked(src));
	// Downloads once the splash is up (`warm`, loader finished, network idle) so the cat is
	// decoded by the time the player enters; never during the loader itself.
	let src = $state('');
	// First frame decoded: never hop in as an empty box.
	let ready = $state(false);
	// The wait after `visible` has passed; Sefi arrives only once both are true.
	let due = $state(false);
	// Video can't show: 'error' (load failed / autoplay refused) or 'slow' (no frame in time).
	let failed = $state<null | 'error' | 'slow'>(null);
	const arrived = $derived(visible && due && (ready || !!failed));
	// A loop that was only slow upgrades to video once a frame decodes; a one-shot keeps its
	// still so the transformation never starts late over a running bonus.
	const still = $derived(
		arrived && (failed === 'error' || (failed === 'slow' && (once || !ready))),
	);
	const playing = $derived(arrived && !still);

	$effect(() => {
		if ((visible || warm) && !src) src = mascotSource(navigator.userAgent, clip);
	});
	$effect(() => {
		if (!visible) {
			due = false;
			if (failed === 'slow') failed = null;
			return;
		}
		const timer = setTimeout(() => (due = true), reduced || once || seamless || instant ? 0 : MASCOT_ENTRY_DELAY_MS);
		return () => clearTimeout(timer);
	});
	// Due but nothing decoded: nudge the load (some engines skip preload), then give up on time.
	$effect(() => {
		if (!video || !visible || !due || ready || failed) return;
		const element = video;
		void element.play().then(
			() => {
				if (!playing) element.pause();
			},
			() => (failed = 'error'),
		);
		const timer = setTimeout(() => {
			if (!ready) failed = 'slow';
		}, MASCOT_FALLBACK_MS);
		return () => clearTimeout(timer);
	});
	$effect(() => {
		if (!stacked || !video || !canvas) return;
		try {
			const player = playStacked(video, canvas);
			return () => player.destroy();
		} catch {
			failed = 'error';
		}
	});
	$effect(() => {
		if (onarrive && arrived) onarrive();
	});
	// A returning one-shot that can't play (reduced motion, still fallback) is skipped.
	$effect(() => {
		if (onend && arrived && (reduced || still)) onend();
	});
	$effect(() => {
		if (!video || !src) return;
		// Restart the loop on arrival so the hop lands on the calm opening pose (also after a
		// stand-in clip: Big Win ends on idle frame 0).
		if (playing && !reduced && !suppressed) {
			const element = video;
			element.currentTime = 0;
			element.playbackRate = rate;
			void element.play().catch(() => (failed = 'error'));
		} else {
			video.pause();
			// Reduced motion skips a one-shot straight to its end pose.
			if (playing && once && Number.isFinite(video.duration)) video.currentTime = video.duration;
		}
	});
</script>

{#if src}<video
		bind:this={video}
		class="mascot"
		class:feed={stacked}
		class:arrived={playing}
		class:reduced
		class:once
		class:seamless={seamless || instant}
		class:suppressed
		class:concealed
		data-clip={clip}
		{src}
		muted
		loop={!once}
		playsinline
		preload="auto"
		disablepictureinpicture
		disableremoteplayback
		aria-hidden="true"
		tabindex="-1"
		onloadeddata={() => {
			ready = true;
			if (video) video.defaultPlaybackRate = video.playbackRate = rate;
		}}
		onerror={() => (failed = 'error')}
		onended={() => onend?.()}
		style={`left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;--mascot-entry:${MASCOT_ENTRY_MS}ms`}
	></video>{/if}
{#if src && stacked}<canvas
		bind:this={canvas}
		class="mascot"
		class:arrived={playing}
		class:reduced
		class:once
		class:seamless={seamless || instant}
		class:suppressed
		class:concealed
		data-clip={clip}
		aria-hidden="true"
		style={`left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;--mascot-entry:${MASCOT_ENTRY_MS}ms`}
	></canvas>{/if}
{#if still}<img
		class="mascot arrived"
		class:reduced
		class:once
		class:seamless={seamless || instant}
		class:concealed
		data-clip={clip}
		src={mascotStill(clip)}
		alt=""
		aria-hidden="true"
		draggable="false"
		style={`left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;--mascot-entry:${MASCOT_ENTRY_MS}ms`}
	/>{/if}

<style>
	.mascot {
		position: absolute;
		/* Over the Press Play bar (.pp-deck, z 6): Sefi sits on the floor in front of its right end
		   (user 2026-12-11). pointer-events: none below keeps the bar's buttons clickable. */
		z-index: 7;
		/* No backdrop or poster: the alpha channel must show the temple through. */
		background: transparent;
		pointer-events: none;
		user-select: none;
		transform-origin: 50% 96%;
		opacity: 0;
		visibility: hidden;
		transition:
			opacity 220ms ease,
			visibility 0s linear 220ms;
	}
	/* The stacked feed must stay "visible" to keep Safari decoding it, but never shows. */
	.mascot.feed,
	.mascot.feed.arrived {
		opacity: 0.001;
		visibility: visible;
		animation: none;
		filter: none;
		transition: none;
	}
	.mascot.arrived {
		opacity: 1;
		visibility: visible;
		transition: none;
		animation: mascot-hop var(--mascot-entry) cubic-bezier(0.25, 0.8, 0.3, 1) both;
	}
	/* Pops up from behind the floor line, overshoots, squashes on landing, settles. */
	@keyframes mascot-hop {
		0% {
			opacity: 0;
			transform: translate(14%, 27%) scale(0.55, 0.45);
		}
		22% {
			opacity: 1;
		}
		48% {
			transform: translate(0, -10%) scale(0.96, 1.08);
		}
		68% {
			transform: translate(0, 0) scale(1.08, 0.9);
		}
		84% {
			transform: translate(0, -2%) scale(0.98, 1.03);
		}
		100% {
			opacity: 1;
			transform: none;
		}
	}
	/* filter, not opacity: the finished entry animation still holds opacity at 1. */
	.mascot.suppressed {
		filter: opacity(0);
		transition: filter 160ms linear;
	}
	.mascot.concealed {
		filter: opacity(0);
	}
	.mascot.arrived.reduced,
	.mascot.arrived.seamless,
	.mascot.arrived.once {
		animation: none;
	}
	/* Frame 0 is the idle pose at the base spot: fade in place instead of hopping. */
	.mascot.arrived.once:not(.reduced) {
		animation: mascot-fade 180ms ease-out both;
	}
	@keyframes mascot-fade {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.mascot.arrived {
			animation: none;
		}
	}
</style>
