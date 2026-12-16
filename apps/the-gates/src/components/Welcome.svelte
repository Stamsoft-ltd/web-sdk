<script lang="ts">
	import { visualRect } from '../game/visualRect';
	import { onMount, untrack } from 'svelte';
	import { useGpu } from '../game/gpuContext';
	import type { createWelcomeScene } from '../game/gpuScene';
	import {
		fitWelcome,
		WELCOME_CARDS,
		welcomeSlide,
		welcomeSwipe,
		startWelcomeRotation,
	} from '../game/welcome';
	import { t } from '../i18n';
	import { MASCOT_CLIPS, mascotSource, mascotStacked, mascotStill } from '../game/mascot';
	import { playStacked } from '../game/stackedVideo';
	import { ornamentDrop, LANDING_EXIT_MS } from '../game/entryMotion';
	import { SPLASH_MASCOT } from '../game/welcome';
	const gpu = useGpu();
	let host = $state<HTMLElement>();
	let renderer = $state.raw<ReturnType<typeof createWelcomeScene>>();
	let {
		width,
		height,
		reduced = false,
		demo = false,
		enter,
		leavingAt = 0,
		active = true,
		onready = () => {},
		logoTarget,
		mascot = false,
	}: {
		width: number;
		height: number;
		reduced?: boolean;
		demo?: boolean;
		enter: () => void;
		leavingAt?: number;
		active?: boolean;
		onready?: () => void;
		logoTarget?: HTMLElement;
		/** Play the live base-game Sefi in the splash corner and fly her into the game. */
		mascot?: boolean;
	} = $props();
	const layout = $derived(fitWelcome(width, height));
	let slide = $state(0),
		hovered = $state(false),
		visible = $state(true),
		restart = $state(0);
	let swiped = false;
	let pointer: { id: number; x: number; y: number } | null = null;
	function move(direction: number) {
		slide = welcomeSlide(slide, direction);
		restart++;
	}
	onMount(() => {
		const changed = () => {
			visible = document.visibilityState !== 'hidden';
		};
		changed();
		document.addEventListener('visibilitychange', changed);
		return () => document.removeEventListener('visibilitychange', changed);
	});
	$effect(() => {
		void restart;
		if (!layout.portrait || reduced || hovered || !visible) return;
		return startWelcomeRotation(() => {
			slide = welcomeSlide(slide, 1);
		});
	});

	$effect(() => {
		const engine = gpu.engine,
			target = host;
		if (!engine || !target) return;
		let dead = false,
			owned: ReturnType<typeof createWelcomeScene> | undefined;
		void import('../game/gpuScene')
			.then(({ createWelcomeScene }) => {
				if (dead) return;
				owned = createWelcomeScene(
					engine,
					target,
					(error) => {
						if (!dead) gpu.error = String(error);
					},
					() => {
						if (!dead) onready();
					},
				);
				renderer = owned;
			})
			.catch((error) => {
				if (!dead) gpu.error = String(error);
			});
		return () => {
			dead = true;
			owned?.destroy();
			renderer = undefined;
		};
	});
	// Sefi: the same video as the base game, fitted into the Figma mascot box (bottom-centred).
	const showCat = $derived(mascot && !layout.portrait);
	let cat = $state<HTMLVideoElement>(),
		catSrc = $state('');
	// Safari: the <video> is a stacked-alpha feed drawn into this canvas (see Mascot.svelte).
	let catCanvas = $state<HTMLCanvasElement>();
	const catStacked = $derived(mascotStacked(catSrc));
	$effect(() => {
		if (!catStacked || !cat || !catCanvas) return;
		try {
			const player = playStacked(cat, catCanvas);
			return () => player.destroy();
		} catch {
			// No WebGL: the canvas stays empty; the in-game cat shows its still instead.
		}
	});
	$effect(() => {
		if (showCat && active && !catSrc) catSrc = mascotSource(navigator.userAgent, 'base');
	});
	const catBox = $derived.by(() => {
		const video = MASCOT_CLIPS.base.video,
			k = Math.min(SPLASH_MASCOT.width / video.width, SPLASH_MASCOT.height / video.height),
			w = video.width * k,
			h = video.height * k,
			s = layout.scale;
		return {
			left: (width - layout.width * s) / 2 + (SPLASH_MASCOT.x + (SPLASH_MASCOT.width - w) / 2) * s,
			top: (height - layout.height * s) / 2 + (SPLASH_MASCOT.y + SPLASH_MASCOT.height - h) * s,
			width: w * s,
			height: h * s,
		};
	});
	$effect(() => {
		const element = cat,
			shown = catStacked ? catCanvas : cat;
		if (!element || !shown || !showCat) return;
		let frame = 0,
			startedAt = 0;
		const smooth = (p: number) => p * p * (3 - 2 * p);
		const tick = (now: number) => {
			frame = requestAnimationFrame(tick);
			const box = untrack(() => catBox),
				leaving = untrack(() => leavingAt),
				ready = untrack(() => active),
				still = untrack(() => reduced),
				fit = untrack(() => layout);
			let { left, top, width: w, height: h } = box,
				rotation = 0,
				alpha = 1;
			if (!ready && !leaving) alpha = 0;
			else if (!leaving) {
				// Drops in with the gates and hops when the third one lands, like the art.
				startedAt ||= now;
				const drop = ornamentDrop(now - startedAt, 3, still);
				top -= drop.fall * (untrack(() => height) + fit.height * fit.scale) + drop.hop * fit.scale;
				rotation = drop.rotation * 0.5;
			} else {
				const p = still ? 1 : smooth(Math.min(1, (now - leaving) / LANDING_EXIT_MS));
				const game = document.querySelector<HTMLElement>('.mascot[data-clip="base"]'),
					rect = game ? visualRect(game) : undefined;
				if (rect && rect.width > 0) {
					left += (rect.left - left) * p;
					top += (rect.top - top) * p;
					w += (rect.width - w) * p;
					h += (rect.height - h) * p;
					// Same file, same frame: keep the in-game video on our clock for the handover.
					if (
						game instanceof HTMLVideoElement &&
						!game.paused &&
						game.readyState >= 2 &&
						Math.abs(game.currentTime - element.currentTime) > 0.04
					)
						game.currentTime = element.currentTime;
				} else alpha = 1 - p;
			}
			for (const node of shown === element ? [element] : [element, shown]) {
				node.style.transform = `translate(${left}px, ${top}px) rotate(${rotation}rad)`;
				node.style.width = `${w}px`;
				node.style.height = `${h}px`;
			}
			shown.style.opacity = String(alpha);
			// The stacked feed keeps decoding only while "visible"; it never shows.
			if (shown !== element) element.style.opacity = '0.001';
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	});
	$effect(() => {
		renderer?.update({
			width,
			height,
			slide,
			reduced,
			demo,
			leavingAt,
			logoTarget,
			active,
			translate: t,
		});
	});
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions: full-screen button supplies keyboard access -->
<!-- Invisible HTML input targets preserve keyboard, swipe and screen-reader access. Artwork is GPU-only. -->
<div
	class="gates-welcome"
	class:leaving={!!leavingAt}
	style:pointer-events={active ? undefined : 'none'}
	bind:this={host}
	data-renderer="pixi-webgl"
	class:portrait={layout.portrait}
	onpointerdown={() => {
		swiped = false;
	}}
	onclick={(event) => {
		if (active && (!swiped || event.detail === 0)) enter();
	}}
>
	<button class="landing-enter" aria-label={t('CONTINUE')}></button>
	{#if showCat && catSrc}<video
			bind:this={cat}
			class="splash-cat"
			src={catSrc}
			poster={mascotStill('base')}
			autoplay
			muted
			loop
			playsinline
			preload="auto"
			disablepictureinpicture
			disableremoteplayback
			aria-hidden="true"
			tabindex="-1"
		></video>{/if}
	{#if showCat && catSrc && catStacked}<canvas bind:this={catCanvas} class="splash-cat" aria-hidden="true"
		></canvas>{/if}
	<div
		class="landing-stage"
		class:portrait={layout.portrait}
		class:compact={layout.compact}
		style={`width:${layout.width}px;height:${layout.height}px;zoom:${layout.scale};--entry-scale:${layout.scale}`}
	>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions: carousel region supports keyboard and swipe navigation -->
		<section
			class="landing-viewport"
			aria-label={t('INTRO FEATURES')}
			aria-roledescription={layout.portrait ? t('CAROUSEL') : undefined}
			tabindex={layout.portrait ? 0 : -1}
			onpointerenter={(event) => {
				if (event.pointerType === 'mouse') hovered = true;
			}}
			onpointerleave={() => {
				hovered = false;
			}}
			onpointerdown={(event) => {
				if (layout.portrait && event.isPrimary && event.button === 0) {
					pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
					event.currentTarget.setPointerCapture(event.pointerId);
				}
			}}
			onpointerup={(event) => {
				if (pointer?.id === event.pointerId) {
					const direction = welcomeSwipe(event.clientX - pointer.x, event.clientY - pointer.y);
					if (direction) {
						swiped = true;
						move(direction);
					}
					pointer = null;
				}
			}}
			onpointercancel={() => {
				pointer = null;
			}}
			onkeydown={(event) => {
				if (layout.portrait && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
					event.preventDefault();
					event.stopPropagation();
					move(event.key === 'ArrowRight' ? 1 : -1);
				}
			}}
		>
			<div class="accessible-copy" aria-live="off">
				{#each WELCOME_CARDS as card, index}<p aria-hidden={layout.portrait && slide !== index}>
						{t(card.value)}: {t(card.text)}
					</p>{/each}
			</div>
		</section>
		{#if layout.portrait}<nav class="landing-pagination" aria-label={t('INTRO FEATURES')}>
				{#each WELCOME_CARDS as card, index}<button
						aria-label={`${t('FEATURE CARD')} ${index + 1}: ${t(card.text)}`}
						aria-current={slide === index ? 'true' : undefined}
						onclick={() => {
							slide = index;
							restart++;
						}}
					></button>{/each}
			</nav>{/if}
	</div>
</div>

<style>
	.gates-welcome {
		position: fixed;
		inset: 0;
		z-index: 80;
		display: grid;
		place-items: center;
		overflow: hidden;
		overscroll-behavior: none;
	}
	.gates-welcome.leaving {
		pointer-events: none;
	}
	.gates-welcome.leaving :global(*) {
		pointer-events: none;
	}
	.landing-stage {
		position: relative;
		flex: none;
		z-index: 1;
		pointer-events: none;
	}
	/* Splash v2: the three gates (Figma 11803:23629). */
	.landing-viewport {
		position: absolute;
		top: 159px;
		left: 31px;
		width: 1035px;
		height: 430px;
		touch-action: manipulation;
		pointer-events: auto;
	}
	.splash-cat {
		position: fixed;
		left: 0;
		top: 0;
		z-index: 2;
		opacity: 0;
		background: transparent;
		pointer-events: none;
		transform-origin: 50% 96%;
	}
	.landing-enter {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		cursor: pointer;
	}
	button {
		background: transparent;
		color: transparent;
		padding: 0;
		border: 0;
		box-shadow: none;
		pointer-events: auto;
	}
	button:hover {
		background: transparent;
		transform: none;
	}
	.portrait .landing-viewport {
		top: 172px;
		left: 30px;
		width: 300px;
		height: 333px;
	}
	.landing-pagination {
		position: absolute;
		top: 498px;
		left: 30px;
		width: 300px;
		display: flex;
		justify-content: center;
	}
	.landing-pagination button {
		width: 40px;
		height: max(36px, calc(44px / var(--entry-scale)));
	}
	button:focus-visible,
	.landing-viewport:focus-visible {
		outline: 2px solid #7ce9df;
		outline-offset: 3px;
	}
	.accessible-copy {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
