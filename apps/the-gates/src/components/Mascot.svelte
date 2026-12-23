<script lang="ts">
	import {
		MASCOT_FALLBACK_MS,
		mascotBox,
		mascotOnce,
		mascotRate,
		mascotSource,
		mascotStacked,
		mascotStill,
		type BonusClip,
	} from '../game/mascot';
	import { playStacked } from '../game/stackedVideo';

	let {
		clip,
		layoutWidth,
		visible,
		reduced,
		warm = false,
		suppressed = false,
		hold = false,
		onend,
	}: {
		clip: BonusClip;
		layoutWidth: number;
		visible: boolean;
		reduced: boolean;
		warm?: boolean;
		/** Hidden and paused while another clip stands in (a bonus intro under its loop). */
		suppressed?: boolean;
		/** On screen but waiting on frame 0 (a bonus intro behind the bonus card). */
		hold?: boolean;
		/** One-shot: called when it ends, fails or is skipped. */
		onend?: () => void;
	} = $props();
	const box = $derived(mascotBox(clip, layoutWidth));
	// One-shot clips (the bonus intros) start in place on cue and hold their last frame.
	const once = $derived(mascotOnce(clip));
	const rate = $derived(mascotRate(clip));
	/** Seeking stalls the video, even to where it already is. */
	const rewind = (element: HTMLVideoElement) => {
		if (element.currentTime > 0.01) element.currentTime = 0;
	};
	let video = $state<HTMLVideoElement>();
	// Safari: the <video> is a stacked-alpha H.264 feed (colour over alpha) drawn into this
	// canvas by WebGL; the canvas is what shows. Other engines show the VP9-alpha <video>.
	let canvas = $state<HTMLCanvasElement>();
	// Downloads once the splash is up (`warm`, loader finished, network idle) so the cat is
	// decoded by the time the player enters; never during the loader itself.
	let src = $state('');
	const stacked = $derived(mascotStacked(src));
	// First frame decoded: never hop in as an empty box.
	let ready = $state(false);
	// Video can't show: 'error' (load failed / autoplay refused) or 'slow' (no frame in time).
	let failed = $state<null | 'error' | 'slow'>(null);
	const arrived = $derived(visible && (!!failed || ready));
	// A loop that was only slow upgrades to video once a frame decodes; a one-shot keeps its
	// still so the transformation never starts late over a running bonus.
	const still = $derived(
		arrived && (failed === 'error' || (failed === 'slow' && (once || !ready))),
	);
	const playing = $derived(arrived && !still);

	// play() also rejects when a pause overtakes it (a clip hidden right after it was shown): that is not a failure, and must not swap the video for its still.
	const refused = (error: unknown) => {
		if ((error as DOMException)?.name !== 'AbortError') failed = 'error';
	};
	$effect(() => {
		if ((visible || warm) && !src) src = mascotSource(navigator.userAgent, clip);
	});
	$effect(() => {
		if (!visible && failed === 'slow') failed = null;
	});
	// Due but nothing decoded: nudge the load (some engines skip preload), then give up on time.
	$effect(() => {
		if (!video || !visible || ready || failed) return;
		const element = video;
		void element.play().then(
			() => {
				if (!playing) element.pause();
			},
			refused,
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
	// A one-shot that can't play (reduced motion, still fallback) is skipped.
	$effect(() => {
		if (onend && arrived && (reduced || still)) onend();
	});
	$effect(() => {
		if (!video || !src) return;
		// Every clip starts on its opening pose, the last frame of the one before it.
		if (playing && !reduced && !suppressed && !hold) {
			const element = video;
			rewind(element);
			element.playbackRate = rate;
			void element.play().catch(refused);
		} else {
			video.pause();
			// Reduced motion skips a one-shot straight to its end pose.
			if (hold) rewind(video);
			else if (playing && once && Number.isFinite(video.duration)) video.currentTime = video.duration;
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
		class:suppressed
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
		style={`left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`}
	></video>{/if}
{#if src && stacked}<canvas
		bind:this={canvas}
		class="mascot"
		class:arrived={playing}
		class:reduced
		class:once
		class:suppressed
		data-clip={clip}
		aria-hidden="true"
		style={`left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`}
	></canvas>{/if}
{#if still}<img
		class="mascot arrived"
		class:reduced
		class:once
		class:suppressed
		data-clip={clip}
		src={mascotStill(clip)}
		alt=""
		aria-hidden="true"
		draggable="false"
		style={`left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`}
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
		opacity: 0;
		visibility: hidden;
		/* Leaves a beat late, so a clip taking over is solid before this one thins out. */
		transition:
			opacity 140ms ease 80ms,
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
	}
	/* filter, not opacity: the finished entry animation still holds opacity at 1. */
	.mascot.suppressed {
		filter: opacity(0);
		/* One clean cut with the stand-in clip: any blend shows two cats. */
		transition: none;
	}
	/* Frame 0 is the idle pose at the base spot: fade in place. */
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
