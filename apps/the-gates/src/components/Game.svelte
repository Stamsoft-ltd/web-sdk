<script lang="ts">
	import { isOneShotMode, isPersistentMode } from '../game/modes';
	import { multiplierRewardText } from '../game/rewardVisual';
	import { panelCounters, panelBonusWin } from '../game/panelPresentation';
	import { effectiveSpeed } from '../game/uiPolicy';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { requestEndRound } from 'rgs-requests';
	import { finishUnfinishedRound } from '../game/finishUnfinished';
	import { dev } from '$app/environment';
	import { page } from '$app/state';
	import {
		stateBet,
		stateBetDerived,
		stateConfig,
		stateModal,
		stateUrlDerived,
	} from 'state-shared';
	import {
		formatWalletAmount,
		formatWinAmount,
		normalizeCurrency,
	} from 'utils-shared/currency';
	import { COSTS, SYMBOLS, type Mode, type Bet } from '../game/contract';
	import { canonicalMode } from '../game/modes.ts';
	import { MATH_RELEASE } from '../game/mathContract';
	import { createGatesActor } from '../game/actor';
	const gameActor = createGatesActor();
	import { initMetadata } from '../game/metadata';
	import {
		runtime,
		playEvents,
		resetRound,
		cancelPlayback,
		continuePresentation,
		requestSkip,
		speedChanged,
	} from '../game/playback.svelte';
	import { gatesStakeState, gatesStakeDerived } from '../state/gatesStake.svelte';
	import { t } from '../i18n';
	import { playerErrorKey, autoplayMessageKey } from '../game/uiErrors';
	import { holdBetStep } from '../game/holdBetStep';
	import { autoplayLimitAmount } from '../game/autoplayLimits';
	import { autoplaySettings } from '../game/autoplaySettings.svelte';
	import { normalizeGatesJurisdiction, stepRgsBetLevel } from '../game/platformConfig';
	import Board from './Board.svelte';
	import FitNumber from './FitNumber.svelte';
	import ButtonLabel from './ButtonLabel.svelte';
	import WinScreen from './WinScreen.svelte';
	import BonusScreen from './BonusScreen.svelte';
	import Rules from './Rules.svelte';
	import { hudBetAmount, shortWholeAmount } from '../game/hudPresentation';
	import { winTier } from '../game/winPresentation';
	import { nextSpeed } from '../game/uiPolicy';
	import TempleGate from './TempleGate.svelte';
	import MotionStats from './MotionStats.svelte';
	import AssetAudit from './AssetAudit.svelte';
	import { loadAssetImage } from '../game/imageAssets';
	import Symbol from './Symbol.svelte';
	import Icon from './Icon.svelte';
	import OptionsIcon from './OptionsIcon.svelte';
	import Modal from './Modal.svelte';
	import { leanConnection, startAssetWarmup } from '../game/assetWarmup';
	import BuyMenu from './BuyMenu.svelte';
	import Mascot from './Mascot.svelte';
	import SefiRig from './SefiRig.svelte';
	import { sefi as liveSefi } from '../game/mascotRig';
	import { mascotClip } from '../game/mascot';
	import { createMascotReactions, type MascotReaction } from '../game/mascotReactions';
	import { bonusScatterKeys } from '../game/scatterCelebration';
	import { validAutoplayCount } from '../game/autoplayCounts';
	import AutoplayControls from './AutoplayControls.svelte';
	import ResumeRound from './ResumeRound.svelte';
	import ReplaySummary from './ReplaySummary.svelte';
	import { liveSpinWin } from '../game/tumbleLabels';
	import { BAR } from '../game/art';
	import { sceneSource } from '../game/sceneLife';
	import { formatReplayMultiplier } from '../game/replayLayout';
	import Welcome from './Welcome.svelte';
	import GpuSurface from './GpuSurface.svelte';
	import { presentedReward } from '../game/rewardDelivery';
	import { stateSound } from 'state-shared';
	import { installGameAudio, playGameSound, stopGameSounds, syncGameAudio, setGameMusic } from '../game/audio';
	import { musicForScene } from '../game/music';
	$effect(() => {
		void stateSound.volumeValueSoundEffect;
		void stateSound.volumeValueMusic;
		syncGameAudio();
	});
	import { provideGpu, type GpuContext } from '../game/gpuContext';
	const gpu = $state<GpuContext>({ engine: null, presenting: false, error: '' });
	provideGpu(gpu);
	import { fitBuyMenu } from '../game/buyLayout';
	import { canAffordMode, modeOptionAvailable } from '../game/buyAvailability';
	import MainScene from './MainScene.svelte';
	import ScenePanels from './ScenePanels.svelte';
	import { LANDING_EXIT_MS } from '../game/entryMotion';
	import LoadingScene from './LoadingScene.svelte';
	import { fitFigmaLayout } from '../game/figmaLayout';
	import { PORTRAIT_LAYOUT } from '../game/panelLayout';
	import { isMobileDevice } from '../game/deviceType';
	import {
		artTier,
		BASE_BACKGROUND,
		BOARD_FRAME,
		PORTRAIT_BASE_BACKGROUND,
		SYMBOL_TILES,
	} from '../game/art';
	import { LOGO_ART } from '../game/logoArt';
	import { SPLASH_FILES, fitWelcome } from '../game/welcome';
	let { demo = false }: { demo?: boolean } = $props();
	stateConfig.jurisdiction = normalizeGatesJurisdiction(
		stateConfig.jurisdiction,
		stateUrlDerived.social(),
	);
	$effect(() => initMetadata(t));
	let idle = $state(false),
		ready = $state(false),
		entered = $state(false),
		pending = $state(false);
	let modal = $state<null | 'features' | 'rules' | 'settings' | 'auto'>(null);
	let selected = $state<Mode | null>(null);
	let autoCount = $state(100);
	let wallClock = $state('');
	let sessionSeconds = $state(0),
		openingBalance = $state(0);
	let inFlight = $state(false);
	let stageViewport = $state<HTMLElement>();
	let sceneLogoHost = $state<HTMLElement>();
	let sceneStudioHost = $state<HTMLElement>();
	let sceneStageHost = $state<HTMLElement>();
	let sceneBoardHost = $state<HTMLElement>();
	let loadingProgress = $state(0),
		loadingMinDone = $state(false),
		landingReady = $state(false),
		entryLeavingAt = $state(0);
	let entryTimer: ReturnType<typeof setTimeout> | undefined;
	// Once the splash is up (or a replay is ready), quietly warm the gate/win/bonus art so
	// the first gate, big win or bonus doesn't stall on a download. Starts once, stops on unmount.
	let warmup: ReturnType<typeof startAssetWarmup> | undefined;
	$effect(() => {
		if (warmup || !(landingReady || (replay && ready))) return;
		warmup = startAssetWarmup({
			portrait: untrack(() => windowWidth < windowHeight),
			lean: leanConnection(
				(navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
					.connection,
			),
		});
	});
	onDestroy(() => warmup?.stop());
	function enterGame() {
		if (entered || entryLeavingAt || !landingReady || !loadingMinDone) return;
		entryLeavingAt = performance.now();
		gpu.engine?.setEntryTransition({ startedAt: entryLeavingAt, reduced: runtime.reduced });
		entered = true;
		sefiFromSplash = splashCat;
		entryTimer = setTimeout(
			() => {
				entryLeavingAt = 0;
				gpu.engine?.setEntryTransition(null);
			},
			runtime.reduced ? 140 : LANDING_EXIT_MS,
		);
	}
	let layoutWidth = $state(1200),
		layoutHeight = $state(680);
	let menuOpen = $state(false);
	let stageScale = $state(1);
	let windowWidth = $state(1200),
		windowHeight = $state(800);
	const buyFit = $derived(fitBuyMenu(windowWidth, windowHeight));
	const currentSpinWin = $derived(
		liveSpinWin(
			runtime.game.raw,
			shownGame.multiplier,
			shownGame.multiplierActive,
			runtime.game.spinWin,
			runtime.phase,
		),
	);
	const shownGame = $derived.by(() => presentedReward(runtime.game, runtime.rewardDelivery));
	const visualTier = $derived(
		runtime.sceneTierOverride ? runtime.sceneTierOverride.tier : runtime.game.tier,
	);
	const sefi = $derived(
		mascotClip({ layoutWidth, bonus: !!visualTier, tier: visualTier, entered }),
	);
	// Landscape splash plays the base Sefi video in its corner; on continue it flies to the
	// in-game box (desktop layout) and the base mascot takes over there without a hop.
	const splashCat = $derived(!fitWelcome(windowWidth, windowHeight).portrait && layoutWidth === 1200);
	let sefiFromSplash = $state(false);
	// Back from a bonus she is already in place when the doors open, instead of hopping in after.
	let sefiFromBonus = $state(false);
	$effect(() => {
		if (entered && sefi !== 'base')
			untrack(() => {
				sefiFromSplash = false;
				sefiFromBonus = !!sefi;
			});
	});
	// Base-game reactions (spin, keys, loss, big win), desktop and phone: which one plays is decided in
	// mascotReactions.ts. The cat is drawn live from her parts (user 2026-12-23), so the idle and the
	// reactions flow into each other.
	const sefiReactions = createMascotReactions();
	let sefiReaction: MascotReaction | null = null,
		sefiLastPhase = 'idle';
	function react(next: MascotReaction | null) {
		if (next === sefiReaction) return;
		stopGameSounds('mascot');
		sefiReaction = next;
		liveSefi.play(next, performance.now() / 1000);
		if (!runtime.reduced && (next === 'spin' || next === 'keys'))
			playGameSound(`mascot-${next}`, { group: 'mascot' });
	}
	// Super bonus: the water intro finished → the live cat takes over; reset whenever the bonus changes.
	let bonusIntroDone = $state(false),
		bonusLooping = $state(false);
	/** Behind the bonus intro card. */
	const sefiWaits = $derived(runtime.overlay?.kind === 'bonus' || runtime.bonusTransition?.kind === 'entry');
	/**
	 * What the live cat is up to: DEGEN mode turns her evil (it is switched on in the base game and has no
	 * free spins), she dances through the Normal bonus, is a sun goddess in the Hidden one and takes over
	 * from the Super bonus intro video.
	 */
	const sefiScene = $derived.by(() => {
		if (sefi === 'base') return mode === 'DEGEN' && !entryLeavingAt ? 'evil' : null;
		if (sefi === 'dance' || sefi === 'god') return sefiWaits ? null : sefi;
		return sefi === 'water' && (bonusIntroDone || layoutWidth === 360) ? 'nile' : null;
	});
	const sefiInBonus = $derived(sefi === 'dance' || sefi === 'god' || (sefi === 'water' && !!sefiScene));
	$effect(() => {
		void sefi;
		untrack(() => (bonusIntroDone = bonusLooping = false));
	});
	$effect(() => {
		const phase = runtime.phase,
			busy = runtime.busy,
			celebrating = !!runtime.scatterCelebration,
			bonus = sefiInBonus,
			base = sefi === 'base' || bonus,
			phone = layoutWidth === 360;
		untrack(() => {
			const from = sefiLastPhase;
			sefiLastPhase = phase;
			// Free spins follow each other closely: she plays with the key on some, watches the rest.
			const fast = bonus || speed !== 'normal';
			liveSefi.watch(base && busy, performance.now() / 1000, phone);
			if (!base) {
				react(sefiReactions.reset());
				return;
			}
			if (phase === 'spinning' && from !== 'spinning') react(sefiReactions.spin(fast));
			// Three or more Keys celebrate before the drop phase ends; fewer count once it has.
			const landed = celebrating || (from === 'dropping' && phase !== 'dropping');
			if (phase === 'winning') react(sefiReactions.win());
			else if (landed && bonusScatterKeys(runtime.game.board).length)
				react(sefiReactions.keys(runtime.landedWin));
			if (!busy && !runtime.game.total) react(sefiReactions.lost(fast));
		});
	});
	$effect(() => {
		setGameMusic(musicForScene(entered, visualTier));
	});
	const scene = $derived(
		layoutWidth === 360
			? visualTier
				? sceneSource(artTier(visualTier), true)
				: PORTRAIT_BASE_BACKGROUND
			: visualTier
				? sceneSource(artTier(visualTier), false)
				: BASE_BACKGROUND,
	);
	const speed = $derived(
		effectiveSpeed(
			stateBet,
			stateConfig.jurisdiction,
			(runtime.busy && runtime.spinTurbo) || runtime.heldTurbo,
		),
	);
	function changeSpeed() {
		if (!canChangeSpeed) return;
		const previous = speed;
		const next = nextSpeed(speed, stateConfig.jurisdiction);
		runtime.spinTurbo = false;
		runtime.skipRequested = false;
		const wasHeld = spaceHeld;
		releaseSpace();
		spaceHoldSuppressed = wasHeld;
		stateBet.isTurbo = next === 'fast';
		stateBet.isSuperTurbo = next === 'turbo';
		speedChanged(previous);
	}

	const replay = $derived(gatesStakeDerived.isReplayMode());
	const mode = $derived(
		canonicalMode(stateBet.activeBetModeKey) ?? 'BASE',
	);
	const shownCounters = $derived(
		panelCounters(
			shownGame,
			runtime.baseCountersReset,
			runtime.gateMeterReset,
			mode === 'DEGEN' ? MATH_RELEASE.degen.startingMultiplier : 1,
		),
	);
	// DEGEN off: its multiplier leaves the panel with it. A new round clears this again.
	let wasDegen = false;
	$effect(() => {
		const degen = mode === 'DEGEN';
		untrack(() => {
			if (wasDegen && !degen && !runtime.busy) runtime.baseCountersReset = true;
			wasDegen = degen;
		});
	});
	const modeRtp = $derived(`${(MATH_RELEASE.modes[mode].rtp * 100).toFixed(2)}%`);
	const busy = $derived(!idle || runtime.busy || inFlight);
	const canPlay = $derived(
		!!gpu.engine &&
			!gpu.error &&
			!entryLeavingAt &&
			loadingMinDone &&
			ready &&
			entered &&
			!busy &&
			!pending &&
			!replay &&
			!modal &&
			!selected &&
			!runtime.overlay &&
			!runtime.error &&
			!stateModal.modal,
	);
	// A busy round locks wagers, not presentation controls. Bonus play uses the same HUD.
	const canChangeSpeed = $derived(
		ready &&
			entered &&
			!pending &&
			!modal &&
			!selected &&
			!runtime.overlay &&
			!runtime.error &&
			!stateModal.modal &&
			!stateConfig.jurisdiction.disabledTurbo,
	);
	const money = (n: number) => formatWalletAmount(stateBet.currency, n);
	// The Press Play bar's state (see the footer): which of its three layouts the stage is in, and
	// the three amounts it reads out.
	const hudLayout = $derived(
		layoutWidth === 360 ? 'portrait' : layoutWidth === 800 ? 'landscape' : 'desktop',
	);
	const featureActive = $derived(isPersistentMode(mode));
	const spinStopMode = $derived(stateBet.autoSpinsCounter > 0 || busy);
	const betDownDisabled = $derived(
		!canPlay ||
			stateBet.autoSpinsCounter > 0 ||
			stateBet.betAmount <= stateConfig.betAmountOptions[0],
	);
	const betUpDisabled = $derived(
		!canPlay ||
			stateBet.autoSpinsCounter > 0 ||
			stateBet.betAmount >= stateConfig.betAmountOptions.at(-1)!,
	);
	const hudBalanceText = $derived(money(stateBet.balanceAmount));
	const hudWinText = $derived(
		winnings(
			runtime.game.tier ? currentSpinWin : runtime.busy ? currentSpinWin : runtime.game.total,
		),
	);
	const hudBetText = $derived(
		replay
			? formatWinAmount(stateBet.currency, hudBetAmount(stateBet.betAmount, mode))
			: money(hudBetAmount(stateBet.betAmount, mode)),
	);
	const winnings = (n: number, target = n) =>
		formatWinAmount(
			stateBet.currency,
			(stateBet.wageredBetAmount * n) / 100,
			(stateBet.wageredBetAmount * target) / 100,
		);
	const errorMessage = $derived(
		gpu.error
			? t('GRAPHICS ERROR')
			: runtime.error
				? t(playerErrorKey(runtime.error))
				: stateModal.modal?.name === 'error'
					? t(playerErrorKey(stateModal.modal.error))
					: '',
	);
	// R-06: a rejected wager (balance, limits, a network blip) leaves the round idle and the
	// session valid, so the player closes it and carries on. Only a broken session, failed
	// presentation or lost GPU still needs a reload.
	// Authenticate mounts the game even when it fails; an error already present at mount means
	// there is no session to return to.
	const sessionFailedAtBoot = stateModal.modal?.name === 'error';
	const errorDismissible = $derived(
		!sessionFailedAtBoot &&
			!replay &&
			!gpu.error &&
			!runtime.error &&
			ready &&
			!runtime.busy &&
			stateModal.modal?.name === 'error',
	);
	function closeError() {
		if (errorDismissible) stateModal.modal = null;
	}
	const insufficientBalance = $derived(
		!demo && ready && entered && !replay && !busy && !stateBetDerived.isBetCostAvailable(),
	);
	const selectedCost = $derived(selected ? stateBet.betAmount * COSTS[selected] : 0);
	const rewardText = $derived.by(() => {
		const r = runtime.game.reward;
		if (!r) return '';
		if ('value' in r) return multiplierRewardText(r)!;
		if (r.kind === 'stickyWild') return `${r.positions.length}× ${t('STICKY WILD')}`;
		return `+${'spinsAdded' in r ? r.spinsAdded : 0} ${t('FREE SPINS')}`;
	});
	function reload() {
		location.reload();
	}
	function stepBet(direction: number) {
		if (
			!(canPlay || (modal === 'features' && !busy && !replay && !selected)) ||
			stateBet.autoSpinsCounter > 0
		)
			return;
		const next = stepRgsBetLevel(stateConfig.betAmountOptions, stateBet.betAmount, direction);
		if (next !== undefined) stateBetDerived.setBetAmount(next);
	}
	async function spin(force = false) {
		if (
			!gpu.engine ||
			gpu.error ||
			(!canPlay && !force) ||
			busy ||
			inFlight ||
			pending ||
			replay ||
			runtime.error ||
			stateModal.modal
		)
			return;
		const requestMode = canonicalMode(stateBet.activeBetModeKey);
		if (!requestMode) {
			gatesStakeDerived.setBootError(t('ERROR SESSION'));
			return;
		}
		if (!demo && !stateBetDerived.isBetCostAvailable()) return;
		// Send the exact published ID; the request amount remains the unmultiplied base bet.
		stateBet.activeBetModeKey = requestMode;
		menuOpen = false;
		inFlight = true;
		if (dev && demo) {
			stateBet.currency = normalizeCurrency(stateUrlDerived.currency() || stateBet.currency);
			try {
				stateBet.wageredBetAmount = stateBet.betAmount;
				resetRound();
				const { previewEvents, previewPresentationEvents } = await import('../game/preview');
				const artReview = previewPresentationEvents(
					new URLSearchParams(location.search).get('artPreview'),
				);
				await playEvents(artReview ?? previewEvents(mode), true);
				if (isOneShotMode(mode)) stateBet.activeBetModeKey = 'BASE';
			} catch (error) {
				runtime.error = String(error);
			} finally {
				inFlight = false;
			}
		} else {
			gameActor.send({ type: 'BET' });
			inFlight = false;
		}
	}
	const affordableMode = (key: Mode) =>
		canAffordMode(key, stateBet.betAmount, stateBet.balanceAmount);
	const availableMode = (key: Mode) =>
		modeOptionAvailable(key, mode, stateBet.betAmount, stateBet.balanceAmount);
	function choose(key: Mode) {
		if (
			busy ||
			pending ||
			replay ||
			stateConfig.jurisdiction.disabledBuyFeature ||
			!availableMode(key)
		)
			return;
		menuOpen = false;
		if (isPersistentMode(key) && mode === key) {
			modal = null;
			stateBet.activeBetModeKey = 'BASE';
		} else if (COSTS[key] <= 5) {
			modal = null;
			stateBet.activeBetModeKey = key;
		} else {
			// Keep the buy menu underneath: Back on the confirmation returns to it.
			selected = key;
		}
	}
	function confirm() {
		if (
			!selected ||
			busy ||
			replay ||
			pending ||
			stateConfig.jurisdiction.disabledBuyFeature ||
			!affordableMode(selected)
		)
			return;
		const next = selected;
		stateBet.activeBetModeKey = next;
		selected = null;
		modal = null;
		if (isOneShotMode(next)) void spin(true);
	}
	function resume() {
		if (busy || !stateBet.betToResume) return;
		pending = false;
		entered = true;
		stateBet.activeBetModeKey = String(stateBet.betToResume.mode || 'BASE');
		gameActor.send({ type: 'RESUME_BET' });
	}
	async function skipUnfinished() {
		if (busy || !pending || !stateBet.betToResume || replay) return;
		inFlight = true;
		stateBet.autoSpinsCounter = 0;
		try {
			if (!demo) {
				const data = await finishUnfinishedRound(() =>
					requestEndRound({
						sessionID: stateUrlDerived.sessionID(),
						rgsUrl: stateUrlDerived.rgsUrl(),
					}),
				);
				stateBet.balanceAmount = Number(data.balance!.amount) / 1_000_000;
			}
			stateBet.betToResume = null;
			pending = false;
			entered = true;
			inFlight = false;
			resetRound();
		} catch (error) {
			runtime.error = error instanceof Error ? error.message : String(error);
			inFlight = false;
		}
	}
	function startReplay() {
		if (busy || gatesStakeState.replayStartRequested || !gatesStakeState.replaySnapshot) return;
		const bet = gatesStakeDerived.cloneReplayBet(gatesStakeState.replaySnapshot);
		if (!bet) return;
		stateBet.betToResume = { ...bet, event: '0', active: true };
		if (!gatesStakeDerived.requestReplayStart()) return;
		entered = true;
		gameActor.send({ type: 'RESUME_BET' });
	}
	function autoStart() {
		if (
			busy ||
			replay ||
			demo ||
			pending ||
			!validAutoplayCount(autoCount) ||
			stateConfig.jurisdiction.disabledAutoplay
		)
			return;
		stateBet.autoSpinsCounter = autoCount;
		const spinCost = stateBetDerived.betCost();
		stateBet.autoSpinsLossLimitAmount = autoplayLimitAmount(autoplaySettings.lossLimit, spinCost);
		stateBet.autoSpinsSingleWinLimitAmount = autoplayLimitAmount(
			autoplaySettings.singleWinLimit,
			spinCost,
		);
		modal = null;
		gameActor.send({ type: 'AUTO_BET' });
	}
	let spaceHeld = $state(false);
	let spaceHoldSuppressed = false;
	function releaseSpace() {
		spaceHoldSuppressed = false;
		spaceHeld = false;
		runtime.heldTurbo = false;
	}
	$effect(() => {
		if (
			!spaceHeld ||
			!canPlay ||
			menuOpen ||
			replay ||
			stateBet.autoSpinsCounter > 0 ||
			runtime.error ||
			(!demo && !stateBetDerived.isBetCostAvailable())
		)
			return;
		const timer = setTimeout(() => {
			if (spaceHeld) void spin();
		}, 45);
		return () => clearTimeout(timer);
	});
	function keydown(e: KeyboardEvent) {
		if (e.code === 'Escape' && menuOpen) {
			menuOpen = false;
			return;
		}
		if (e.code !== 'Space') return;
		// Splash: Space continues (user, 2026-12-07) — the full-screen Continue button only got it
		// when focused. Holding Space through the splash must not roll into held-turbo spins.
		if (!entered) {
			if ((e.target as HTMLElement).closest('input,select,textarea,[contenteditable="true"]')) return;
			e.preventDefault();
			if (!e.repeat) {
				spaceHoldSuppressed = true;
				enterGame();
			}
			return;
		}
		// Like the studio hotkey: HUD button focus must not turn Space into another click.
		if ((e.target as HTMLElement).closest('input,select,textarea,[contenteditable="true"]')) return;
		if ((e.target as HTMLElement).closest('[role="dialog"]') && !runtime.overlay) return;
		e.preventDefault();
		if (stateConfig.jurisdiction.disabledSpacebar) return;
		if (
			e.repeat &&
			!spaceHoldSuppressed &&
			!replay &&
			!menuOpen &&
			!modal &&
			!selected &&
			!pending &&
			!runtime.error &&
			stateBet.autoSpinsCounter <= 0
		) {
			// Held Space keeps betting in every jurisdiction (standing rule); the turbo it asks for is
			// capped by effectiveSpeed (normal when turbo is disabled, fast when super turbo is).
			const previous = speed;
			runtime.heldTurbo = true;
			if (runtime.busy) runtime.spinTurbo = true;
			speedChanged(previous);
			spaceHeld = true;
		}
		if (e.repeat && !spaceHeld) return;
		if (runtime.waiting) continuePresentation();
		else if (runtime.busy && !spaceHeld && !modal && !selected && !stateModal.modal) requestSkip();
		else if (canPlay && !menuOpen) void spin();
	}
	function screenFastForward(event: MouseEvent) {
		const target = event.target;
		if (
			!(target instanceof Element) ||
			event.button !== 0 ||
			event.defaultPrevented ||
			target.closest(
				'button,a,input,select,textarea,label,[role="button"],[contenteditable="true"]',
			) ||
			!entered ||
			pending ||
			modal ||
			selected ||
			menuOpen ||
			stateModal.modal ||
			runtime.error ||
			!runtime.busy ||
			runtime.waiting ||
			runtime.bonusTransition
		)
			return;
		requestSkip();
	}
	async function fullscreen() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await document.documentElement.requestFullscreen();
		} catch {
			/* Browser may not support fullscreen. */
		}
	}
	function toggleAudio(kind: 'sound' | 'music') {
		const key = kind === 'sound' ? 'volumeValueSoundEffect' : 'volumeValueMusic';
		stateSound[key] = stateSound[key] > 0 ? 0 : 75;
		try {
			localStorage.setItem(
				'gates-audio-v1',
				JSON.stringify({
					sound: stateSound.volumeValueSoundEffect > 0,
					music: stateSound.volumeValueMusic > 0,
				}),
			);
		} catch {}
	}
	onMount(() => {
		const loadingTimer = setTimeout(() => {
			loadingMinDone = true;
		}, 1500);
		try {
			const saved = JSON.parse(localStorage.getItem('gates-audio-v1') ?? '{}');
			if (saved.sound === false) stateSound.volumeValueSoundEffect = 0;
			if (saved.music === false) stateSound.volumeValueMusic = 0;
		} catch {}
		const visibilityStop = () => {
			if (document.visibilityState === 'hidden') releaseSpace();
		};
		document.addEventListener('visibilitychange', visibilityStop);
		// SOUND is the master switch (theme-park review): off silences music too. MUSIC keeps its own
		// saved state and only matters while SOUND is on.
		const destroyAudio = installGameAudio(
			() => stateSound.volumeValueSoundEffect,
			() => (stateSound.volumeValueSoundEffect > 0 ? stateSound.volumeValueMusic : 0),
		);
		const pointerMedia = window.matchMedia('(pointer: coarse)');
		const fitStage = () => {
			if (!stageViewport) return;
			const mobileDevice = isMobileDevice({
				device: page.url.searchParams.get('device'),
				userAgent: navigator.userAgent,
				clientHintMobile: (navigator as Navigator & { userAgentData?: { mobile?: boolean } })
					.userAgentData?.mobile,
				maxTouchPoints: navigator.maxTouchPoints,
				coarsePointer: pointerMedia.matches,
			});
			const fitted = fitFigmaLayout(
				stageViewport.clientWidth,
				stageViewport.clientHeight,
				mobileDevice,
			);
			layoutWidth = fitted.width;
			layoutHeight = fitted.height;
			stageScale = fitted.scale;
		};
		const stageObserver = new ResizeObserver(fitStage);
		if (stageViewport) stageObserver.observe(stageViewport);
		fitStage();
		window.addEventListener('resize', fitStage);
		window.addEventListener('orientationchange', fitStage);
		window.visualViewport?.addEventListener('resize', fitStage);
		screen.orientation?.addEventListener('change', fitStage);
		pointerMedia.addEventListener('change', fitStage);
		const subscription = gameActor.subscribe({
			next: (snapshot) => {
				idle = snapshot.value === 'idle';
				gatesStakeDerived.syncReplayStatus(idle);
			},
			error: (error) => {
				runtime.error = String(error);
				stateBet.autoSpinsCounter = 0;
			},
		});
		gameActor.start();
		gameActor.send({ type: 'RENDERED' });
		if (dev && demo) {
			stateBet.balanceAmount = 10000;
			stateConfig.betAmountOptions = [0.1, 0.2, 0.5, 1, 2, 5, 10];
			stateBet.betAmount = 1;
			stateBet.wageredBetAmount = 1;
			// Explicit, dev-only display fixtures. Never affects RGS wagers or outcomes.
			const uiPreview = page.url.searchParams.get('uiPreview');
			if (uiPreview === 'auto' || uiPreview === 'replay') entered = true;
			if (uiPreview === 'auto') modal = 'auto';
			if (uiPreview === 'resume') pending = true;
			if (uiPreview === 'error') {
				entered = true;
				runtime.error = t('GRAPHICS ERROR');
			}
			const numberPreview = page.url.searchParams.get('numberPreview');
			if (numberPreview === 'large') {
				stateBet.balanceAmount = 4_999_990.85;
				stateConfig.betAmountOptions = [1, 10, 100, 1000, 100_000];
				stateBet.betAmount = stateBet.wageredBetAmount = 100_000;
				runtime.game.total = 2_500_000;
			} else if (numberPreview === 'precision' || numberPreview === 'plain') {
				stateConfig.betAmountOptions = [0.01, 0.1, 1, 10];
				stateBet.betAmount = stateBet.wageredBetAmount = 0.01;
				runtime.game.total = numberPreview === 'precision' ? 20_025 : 20_000;
			}
		}
		openingBalance = stateBet.balanceAmount;
		pending =
			!replay &&
			Boolean(
				stateBet.betToResume?.active ||
					(dev && demo && page.url.searchParams.get('uiPreview') === 'resume'),
			);
		if (replay) {
			entered = true;
			gatesStakeDerived.captureReplaySnapshot(stateBet.betToResume);
		}
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		runtime.reduced = motion.matches;
		const onMotion = () => {
			runtime.reduced = motion.matches;
		};
		motion.addEventListener('change', onMotion);
		const timer = stateConfig.jurisdiction.displaySessionTimer
			? setInterval(() => sessionSeconds++, 1000)
			: undefined;
		const updateClock = () => {
			wallClock = new Date().toLocaleTimeString([], {
				hour: '2-digit',
				minute: '2-digit',
				hour12: false,
			});
		};
		updateClock();
		const clockTimer = setInterval(updateClock, 1000);
		let disposed = false;
		Promise.all(
			[
				BASE_BACKGROUND,
				BOARD_FRAME,
				LOGO_ART.src,
				...SPLASH_FILES,
				SYMBOL_TILES.AMBER_GEM,
				...Object.values(BAR),
			].map(async (src, _index, assets) => {
				const image = await loadAssetImage(src);
				if (!disposed) loadingProgress += 0.8 / assets.length;
				return image;
			}),
		)
			.then(() =>
				Promise.all([
					document.fonts.load('18px GatesCartoon'),
					document.fonts.load('900 16px GatesBody'),
					document.fonts.load('600 16px GatesBar'),
					document.fonts.load('700 16px GatesBar'),
				]),
			)
			.then(() => {
				if (!disposed) {
					loadingProgress = 1;
					ready = true;
				}
			})
			.catch((error) => {
				if (!disposed) runtime.error = String(error);
			});
		// Decorative idle arrangement; never evaluated or used to determine any outcome.
		runtime.game.board = Array.from({ length: 6 }, (_, c) =>
			Array.from({ length: 5 }, (_, r) => ({ name: SYMBOLS[(c * 3 + r * 2) % 10] })),
		);
		return () => {
			disposed = true;
			clearTimeout(loadingTimer);
			clearTimeout(entryTimer);
			destroyAudio();
			document.removeEventListener('visibilitychange', visibilityStop);
			if (timer !== undefined) clearInterval(timer);
			clearInterval(clockTimer);
			motion.removeEventListener('change', onMotion);
			releaseSpace();
			cancelPlayback();
			stateBet.autoSpinsCounter = 0;
			stageObserver.disconnect();
			window.removeEventListener('resize', fitStage);
			window.removeEventListener('orientationchange', fitStage);
			window.visualViewport?.removeEventListener('resize', fitStage);
			screen.orientation?.removeEventListener('change', fitStage);
			pointerMedia.removeEventListener('change', fitStage);
			subscription.unsubscribe();
			gameActor.stop();
		};
	});
</script>

<svelte:window
	onclick={screenFastForward}
	onkeydown={keydown}
	onkeyup={(e) => {
		if (e.code === 'Space') {
			e.preventDefault();
			releaseSpace();
		}
	}}
	onblur={releaseSpace}
	bind:innerWidth={windowWidth}
	bind:innerHeight={windowHeight}
/>
<svelte:head
	><meta
		name="description"
		content="The Gates — an ancient temple, cascading jewels and gates of power."
	/></svelte:head
>
{#if dev && demo && page.url.searchParams.has('motionStats')}<MotionStats />{/if}
{#if dev && page.url.searchParams.get('assetAudit') === '1'}<AssetAudit />{/if}
<main
	class="temple figma-temple"
	bind:this={stageViewport}
	class:reduced={runtime.reduced}
	class:quick={speed !== 'normal'}
	class:turbo={speed === 'turbo'}
	class:normal-tier={visualTier === 'normal'}
	class:super-tier={visualTier === 'super'}
	class:hidden-tier={visualTier === 'hidden'}
	class:mobile-scene={layoutWidth === 360 || layoutWidth === 800}
	class:scene-entry={!ready || !entered || !gpu.engine}
>
	<GpuSurface context={gpu} />
	<TempleGate {rewardText} />
	<MainScene
		src={scene}
		idle={entered && !entryLeavingAt && !gpu.presenting}
		reduced={runtime.reduced}
		host={stageViewport}
		logoHost={sceneLogoHost}
		studioHost={sceneStudioHost}
	/>
	<div
		class="figma-layout"
		bind:this={sceneStageHost}
		class:portrait={layoutWidth === 360}
		class:compact={layoutWidth === 800}
		class:tiny-stage={layoutWidth === 800 && stageScale < 0.75}
		class:bonus-play={!!visualTier}
		class:entry-leaving={!!entryLeavingAt}
		style={`width:${layoutWidth}px;height:${layoutHeight}px;zoom:${stageScale};--portrait-board-top:${PORTRAIT_LAYOUT.boardTop}px;--portrait-hud-top:${PORTRAIT_LAYOUT.hudTop}px;--portrait-metrics-top:${PORTRAIT_LAYOUT.metricsTop}px;--stage-scale:${stageScale};--entry-lift:${-(layoutHeight + windowHeight / stageScale)}px`}
		data-design-node="11270:125205"
	>
		<!-- Count from the click, not the end of the 1.25s splash exit. The bonus clip
		     downloads once the player is in the base game, ready for the first trigger. -->
		<SefiRig
			{layoutWidth}
			visible={sefi === 'base' || sefiInBonus}
			bonus={sefiInBonus}
			scene={sefiScene}
			onarrive={() => (bonusLooping = true)}
			instant={sefiFromSplash || sefiFromBonus}
			concealed={sefiFromSplash && !!entryLeavingAt}
			reduced={runtime.reduced}
			warm={landingReady && (layoutWidth === 1200 || layoutWidth === 360)}
			onend={(reaction) => react(sefiReactions.ended(reaction))}
		/>
		<!-- Super bonus: the cat waits in place behind the intro card; the water transformation starts once it
		     is gone, then the live cat takes over (SefiRig). -->
		<Mascot
			clip="water"
			{layoutWidth}
			visible={sefi === 'water' && layoutWidth === 1200}
			hold={sefiWaits}
			suppressed={bonusLooping}
			reduced={runtime.reduced}
			warm={entered && layoutWidth === 1200}
			onend={() => (bonusIntroDone = true)}
		/>
		<div
			class="game-logo"
			bind:this={sceneLogoHost}
			style="width:197.58px;height:148px"
			role="img"
			aria-label={t('THE GATES')}
			data-renderer="pixi-webgl"
		></div>
		<header class="topbar">
			<div
				class="studio-mark"
				bind:this={sceneStudioHost}
				style="height:29px"
				role="img"
				aria-label="Press Play"
				data-renderer="pixi-webgl"
			></div>
		</header>
		<section class="game-stage" aria-label="The Gates game">
			<div class="stage-content">
				<ScenePanels
					stage={sceneStageHost}
					board={sceneBoardHost}
					panelState={{
						speed,
						width: layoutWidth,
						bonus: !!visualTier,
						progress: shownCounters.progress,
						reduced: runtime.reduced,
						positions: runtime.game.wins.flatMap((win) => win.positions),
						multiplier: shownCounters.multiplier,
						multiplierActive: shownCounters.multiplierActive,
						freeSpin: runtime.game.freeSpin,
						totalFs: shownGame.totalFs,
						remaining: shownGame.remaining,
						bonusWin: winnings(
							panelBonusWin(runtime.game, runtime.spinTotalBefore, currentSpinWin),
						),
						caption:
							runtime.phase === 'winning'
								? `${t('RAW WIN')} ${winnings(runtime.game.raw)}`
								: runtime.phase === 'settling' && runtime.game.spinWin
									? `${t('SPIN WIN')} ${winnings(runtime.game.spinWin)}`
									: '',
						inline: '',
						translate: t,
					}}
				/>
				<div class="board-area" bind:this={sceneBoardHost}>
					<Board
						mobile={layoutWidth !== 1200}
						paused={!ready ||
							!entered ||
							pending ||
							!!modal ||
							!!selected ||
							menuOpen ||
							!!stateModal.modal}
					/>
				</div>
			</div>
		</section>
		<!-- The Press Play bar (2026-11-26, THE-GATES Figma 11591:94731): the studio bottom bar Blob
		     Split, Forest Gang and the others wear, here with a coral Press Play square. Desktop is
		     Blob's bar 1:1 in this 1200-wide stage; phone landscape (the 800x360 stage) is Blob's rail;
		     portrait keeps its two rows and wears the look. Styles: src/pressPlayBar.css. -->
		{#snippet ppMenu()}
			<button
				class="pp-btn pp-menu"
				class:pp-menu--open={menuOpen}
				aria-label={t('MENU')}
				aria-expanded={menuOpen}
				aria-controls="gates-utility-menu"
				disabled={!entered}
				onclick={() => (menuOpen = !menuOpen)}
			>
				{#if menuOpen}<span class="pp-close-x" aria-hidden="true"></span>{:else}<img
						class="pp-menu-bars"
						draggable="false"
						src={BAR.menu}
						alt=""
					/>{/if}
			</button>
			{#if menuOpen}<button
					class="pp-menu-backdrop"
					tabindex="-1"
					aria-hidden="true"
					onclick={() => (menuOpen = false)}
				></button>
				<div class="pp-menu-popup" id="gates-utility-menu" aria-label={t('OPTIONS')}>
					<button
						class="pp-menu-row"
						aria-label={t('SOUND')}
						aria-pressed={stateSound.volumeValueSoundEffect > 0}
						onclick={() => toggleAudio('sound')}
					>
						<span class="pp-menu-icon" class:is-off={stateSound.volumeValueSoundEffect === 0}
							><OptionsIcon name="sound" /></span
						><span class="pp-menu-label">{t('SOUND').toUpperCase()}</span>
					</button>
					<button
						class="pp-menu-row"
						aria-label={t('MUSIC')}
						aria-pressed={stateSound.volumeValueMusic > 0}
						onclick={() => toggleAudio('music')}
					>
						<span class="pp-menu-icon" class:is-off={stateSound.volumeValueMusic === 0}
							><OptionsIcon name="music" /></span
						><span class="pp-menu-label">{t('MUSIC').toUpperCase()}</span>
					</button>
					<button
						class="pp-menu-row"
						aria-label={t('INFO')}
						onclick={() => {
							menuOpen = false;
							modal = 'rules';
						}}
					>
						<span class="pp-menu-icon"><OptionsIcon name="info" /></span><span
							class="pp-menu-label">{t('INFO').toUpperCase()}</span
						>
					</button>
				</div>{/if}
		{/snippet}
		{#snippet ppBonus(cls: string)}
			<button
				class={`pp-bonus ${cls}`}
				class:is-active={featureActive}
				aria-label={featureActive ? t('DEACTIVATE') : t('BONUS BUTTON')}
				hidden={stateConfig.jurisdiction.disabledBuyFeature}
				disabled={!canPlay ||
					stateBet.autoSpinsCounter > 0 ||
					stateConfig.jurisdiction.disabledBuyFeature}
				onclick={() => {
					if (featureActive) stateBet.activeBetModeKey = 'BASE';
					else modal = 'features';
				}}
			>
				<img class="pp-bonus-mark" draggable="false" src={BAR.bonusMark} alt="" />
				{#if featureActive}<span class="pp-bonus-tag">{t('DEACTIVATE')}</span>{/if}
			</button>
		{/snippet}
		{#snippet ppSpin(cls: string)}
			<button
				class={`pp-spin ${cls}`}
				class:pp-spin--stop={spinStopMode}
				title={insufficientBalance ? t('ERROR BALANCE') : t('SPIN')}
				aria-describedby={insufficientBalance ? 'balance-explanation' : undefined}
				aria-label={spinStopMode ? t('STOP') : t('SPIN')}
				disabled={stateBet.autoSpinsCounter <= 0 &&
					!runtime.busy &&
					(!canPlay || (!demo && !stateBetDerived.isBetCostAvailable()))}
				onclick={() =>
					stateBet.autoSpinsCounter > 0
						? (stateBet.autoSpinsCounter = 0)
						: runtime.busy
							? runtime.waiting
								? continuePresentation()
								: requestSkip()
							: spin()}
			>
				<img class="pp-spin-icon" draggable="false" src={BAR.spin} alt="" />
				{#if stateBet.autoSpinsCounter > 0}<span
						class="pp-spin-count"
						style={`--count-scale:${String(stateBet.autoSpinsCounter).length >= 3 ? 0.8 : 1}`}
						>{stateBet.autoSpinsCounter}</span
					>{:else if spinStopMode}<span class="pp-spin-stop" aria-hidden="true"></span>{/if}
			</button>
		{/snippet}
		{#snippet ppTurbo(cls: string)}
			<button
				class={`pp-btn pp-round ${cls}`}
				class:is-on={speed !== 'normal'}
				hidden={stateConfig.jurisdiction.disabledTurbo}
				data-speed={speed}
				aria-label={`${t('SPEED')}: ${t('SPEED ' + speed.toUpperCase())}`}
				title={t('SPEED ' + speed.toUpperCase())}
				aria-pressed={speed !== 'normal'}
				disabled={!canChangeSpeed}
				onclick={changeSpeed}
				><img
					class="pp-glyph pp-glyph--turbo"
					draggable="false"
					src={speed === 'turbo' ? BAR.turboSuper : speed === 'fast' ? BAR.turbo : BAR.turboOff}
					alt=""
				/></button
			>
		{/snippet}
		{#snippet ppAuto(cls: string)}
			<button
				class={`pp-btn pp-round ${cls}`}
				aria-label={t('AUTO')}
				hidden={stateConfig.jurisdiction.disabledAutoplay}
				disabled={!canPlay ||
					stateBet.autoSpinsCounter > 0 ||
					demo ||
					stateConfig.jurisdiction.disabledAutoplay}
				onclick={() => {
					modal = 'auto';
				}}
				><img class="pp-glyph pp-glyph--auto" draggable="false" src={BAR.auto} alt="" /></button
			>
		{/snippet}
		{#snippet ppStep(direction: 1 | -1, cls: string, glyph: 'chevron' | 'sign')}
			<button
				class={`pp-btn ${cls}`}
				aria-label={`${t('BET')} ${direction > 0 ? '+' : '−'}`}
				disabled={direction > 0 ? betUpDisabled : betDownDisabled}
				use:holdBetStep={() => stepBet(direction)}
			>
				{#if glyph === 'chevron'}<img
						class="pp-chevron"
						class:pp-chevron--down={direction < 0}
						draggable="false"
						src={BAR.arrow}
						alt=""
					/>{:else}<img
						class="pp-sign"
						draggable="false"
						src={direction > 0 ? BAR.plus : BAR.minus}
						alt=""
					/>{/if}
			</button>
		{/snippet}
		{#snippet ppStat(kind: 'balance' | 'win' | 'bet', cls: string)}
			<div
				class={`pp-stat pp-stat--${kind} ${cls}`}
				class:feature-cost={kind === 'bet' && featureActive}
				aria-live={kind === 'win' ? 'polite' : undefined}
			>
				<span class="pp-label"
					>{kind === 'balance' ? t('BALANCE') : kind === 'win' ? t('WIN') : t('BET LABEL')}</span
				><strong class="pp-value"
					><FitNumber
						text={kind === 'balance' ? hudBalanceText : kind === 'win' ? hudWinText : hudLayout === 'landscape' ? shortWholeAmount(hudBetText) : hudBetText}
					/></strong
				>
			</div>
		{/snippet}
		<footer class={`pp-deck pp-deck--${hudLayout}`}>
			{#if hudLayout === 'desktop'}
				<div class="pp-bar">
					<div class="pp-plate"></div>
					{@render ppBonus('pp-d-bonus')}
					<div class="pp-d-menu">{@render ppMenu()}</div>
					{@render ppStat('balance', 'pp-d-balance')}
					{@render ppStat('win', 'pp-d-win')}
					{@render ppStat('bet', 'pp-d-bet')}
					{@render ppStep(1, 'pp-chev pp-d-up', 'chevron')}
					{@render ppStep(-1, 'pp-chev pp-d-down', 'chevron')}
					{@render ppSpin('pp-d-spin')}
					{@render ppAuto('pp-d-auto')}
					{@render ppTurbo('pp-d-turbo')}
				</div>
			{:else if hudLayout === 'landscape'}
				<div class="pp-l-stats">
					{@render ppStat('balance', 'pp-l-box')}
					{@render ppStat('win', 'pp-l-box')}
				</div>
				<div class="pp-l-side">
					<div class="pp-l-bet">
						{@render ppStep(1, 'pp-chev pp-l-chev', 'chevron')}
						{@render ppStat('bet', 'pp-l-bet-val')}
						{@render ppStep(-1, 'pp-chev pp-l-chev', 'chevron')}
					</div>
					{@render ppBonus('pp-l-bonus')}
				</div>
				<div class="pp-l-rail">
					<div class="pp-l-menu">{@render ppMenu()}</div>
					{@render ppTurbo('pp-l-round')}
					{@render ppSpin('pp-l-spin')}
					{@render ppAuto('pp-l-round')}
				</div>
			{:else}
				<div class="pp-p-row">
					<div class="pp-p-menu">{@render ppMenu()}</div>
					{@render ppBonus('pp-p-bonus')}
					{@render ppSpin('pp-p-spin')}
					{@render ppTurbo('pp-p-round')}
					{@render ppAuto('pp-p-round')}
				</div>
				<div class="pp-p-stats">
					{@render ppStat('balance', 'pp-p-box')}
					<div class="pp-p-bet">
						{@render ppStep(-1, 'pp-round pp-p-step', 'sign')}
						{@render ppStat('bet', 'pp-p-bet-val')}
						{@render ppStep(1, 'pp-round pp-p-step', 'sign')}
					</div>
					{@render ppStat('win', 'pp-p-box pp-p-win')}
				</div>
			{/if}
		</footer>
	</div>
	<div class="status-line">
		<span class="game-clock">THE GATES | {wallClock}</span><span
			>{demo ? t('DEMO') : replay ? t('REPLAY') : ''}</span
		><span
			>{#if stateConfig.jurisdiction.displayRTP}{t('RTP')} {modeRtp}{/if}{#if stateConfig.jurisdiction.displaySessionTimer}
				· {t('SESSION')}
				{Math.floor(sessionSeconds / 60)}:{String(sessionSeconds % 60).padStart(
					2,
					'0',
				)}{/if}{#if stateConfig.jurisdiction.displayNetPosition}
				· {t('NET')} {money(stateBet.balanceAmount - openingBalance)}{/if}</span
		>
	</div>

	{#if insufficientBalance}<p class="balance-explanation" id="balance-explanation" role="status">
			{t('ERROR BALANCE')}
		</p>{/if}
</main>

{#if !errorMessage && ready && gpu.engine && (!entered || entryLeavingAt)}<Welcome
		active={loadingMinDone && landingReady}
		onready={() => (landingReady = true)}
		width={windowWidth}
		height={windowHeight}
		reduced={runtime.reduced}
		{demo}
		leavingAt={entryLeavingAt}
		logoTarget={sceneLogoHost}
		mascot={splashCat}
		enter={enterGame}
	/>
{/if}

{#if errorMessage}<Modal
		title={t('ERROR')}
		close={errorDismissible ? closeError : () => {}}
		locked={!errorDismissible}
		compact
		framed
		><p class="error-copy">{errorMessage}</p>
		<div class="confirmation-actions single-action">
			<button class="gold-button" onclick={errorDismissible ? closeError : reload}
				><ButtonLabel text={t('CONTINUE')} /></button
			>
		</div></Modal
	>
{:else if !ready || !gpu.engine || !loadingMinDone || (!entered && !landingReady) || (dev && demo && page.url.searchParams.get('uiPreview') === 'loading')}<LoadingScene
		progress={loadingProgress}
	/>
{:else if pending && entered && !entryLeavingAt}<ResumeRound
		{busy}
		{resume}
		skip={skipUnfinished}
	/>
{:else if runtime.overlay?.kind === 'win' && winTier(runtime.overlay.amount ?? 0)}
	{#key runtime.overlay}<WinScreen
			amount={runtime.overlay?.amount ?? 0}
			countMs={runtime.overlay?.countMs ?? 1050}
			format={winnings}
		/>{/key}
{:else if runtime.overlay?.kind === 'bonus' || runtime.overlay?.kind === 'summary'}
	{#key runtime.overlay}<BonusScreen
			kind={runtime.overlay?.kind === 'summary' ? 'summary' : 'bonus'}
			tier={runtime.overlay?.tier ?? 'normal'}
			spins={runtime.overlay?.spins ?? 0}
			amount={runtime.overlay?.amount ?? 0}
			format={winnings}
		/>{/key}
{:else if runtime.overlay?.kind === 'cap'}
	{#key runtime.overlay}<WinScreen
			capped
			amount={runtime.overlay?.amount ?? 0}
			countMs={2600}
			format={winnings}
		/>{/key}
{:else if dev && demo && !busy && page.url.searchParams.get('uiPreview') === 'replay'}<ReplaySummary
		mode={t('MODE SUPER TITLE')}
		bet={money(1)}
		cost={money(300)}
		costMultiplier="300×"
		payoutMultiplier="750×"
		win={formatWinAmount(stateBet.currency, 750)}
		ready
		played={false}
		play={() => {
			void spin();
		}}
	/>
{:else if replay && !busy}<ReplaySummary
		mode={gatesStakeDerived.modeTitle()}
		bet={formatWinAmount(stateBet.currency, gatesStakeDerived.replayBetAmount())}
		cost={formatWinAmount(stateBet.currency, gatesStakeDerived.replayCostAmount())}
		costMultiplier={formatReplayMultiplier(gatesStakeDerived.modeCostMultiplier())}
		payoutMultiplier={formatReplayMultiplier(gatesStakeDerived.replayPayoutMultiplier())}
		win={formatWinAmount(stateBet.currency, gatesStakeDerived.replayWinAmount())}
		played={gatesStakeState.replayHasPlayed}
		ready={!!gatesStakeState.replaySnapshot && !gatesStakeState.replayStartRequested}
		play={startReplay}
	/>
{:else if selected}<Modal title={t(selected)} close={() => (selected = null)} locked compact framed>
		{#if selected !== 'DEGEN'}<div class="confirmation-symbol">
			<Symbol
				name={selected === 'FEATURE'
					? 'KEY'
					: selected === 'BONUS'
						? 'SACRED_EYE'
						: selected === 'SUPER'
							? 'GUARDIAN_MASK'
							: 'CRYSTAL_ORB'}
				decorative
				fit
			/>
		</div>{/if}
		<p>{t(`${selected} DESC`)}</p>
		{#if !affordableMode(selected)}<p role="status">
				{t('ERROR BALANCE')}
			</p>{/if}
		<div class="confirm-price">
			<span>{t('TOTAL COST')}</span><strong><FitNumber text={money(selectedCost)} /></strong>
		</div>
		<p class="confirmation-note">
			{t(isPersistentMode(selected) ? 'FEATURE COST NOTE' : 'BALANCE DEBIT NOTE')}
		</p>
		<div class="confirmation-actions">
			<button class="quiet-button" onclick={() => (selected = null)}
				><ButtonLabel text={t('BACK')} /></button
			>
			<button class="gold-button" disabled={!affordableMode(selected)} onclick={confirm}
				><ButtonLabel text={t('OK')} /></button
			>
		</div></Modal
	>
{:else if modal === 'features'}<BuyMenu
		fit={buyFit}
		{mode}
		{busy}
		betAmount={stateBet.betAmount}
		canLower={stateBet.betAmount > stateConfig.betAmountOptions[0]}
		canRaise={stateBet.betAmount < stateConfig.betAmountOptions.at(-1)!}
		{money}
		available={availableMode}
		{choose}
		{stepBet}
		close={() => (modal = null)}
	/>
{:else if modal === 'rules'}<Modal title={t('PAYTABLE')} close={() => (modal = null)} wide rules>
		<Rules />
	</Modal>
{:else if modal === 'settings'}<Modal title={t('SETTINGS')} close={() => (modal = null)}
		><label class="setting-row"
			><span>{t('REDUCED MOTION')}</span><input
				type="checkbox"
				bind:checked={runtime.reduced}
			/></label
		>{#if !stateConfig.jurisdiction.disabledFullscreen}<button
				class="quiet-button"
				onclick={fullscreen}><ButtonLabel text={t('FULLSCREEN')} /></button
			>{/if}
	</Modal>
{:else if modal === 'auto'}<Modal title={t('AUTO')} close={() => (modal = null)} autoplay>
		<AutoplayControls preview={demo} bind:count={autoCount} start={autoStart} />
	</Modal>
{:else if stateModal.modal?.name === 'autoSpinMessage'}<Modal
		title={t('AUTO')}
		close={() => (stateModal.modal = null)}
		><p>{t(autoplayMessageKey(stateModal.modal.message))}</p>
		<button class="gold-button" onclick={() => (stateModal.modal = null)}
			><ButtonLabel text={t('CONTINUE')} /></button
		></Modal
	>{/if}

<style>
	/* Keep the base game out of every startup frame. Presentation canvas is a sibling,
	   so loader/landing remain visible while base GPU + HTML HUD stay concealed. */
	.scene-entry > :global(.gpu-surface),
	.scene-entry > .figma-layout {
		visibility: hidden;
	}
</style>
