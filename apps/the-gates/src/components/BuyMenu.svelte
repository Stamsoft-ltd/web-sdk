<script lang="ts">
	import { onMount } from 'svelte';
	import FitNumber from './FitNumber.svelte';
	import Icon from './Icon.svelte';
	import { t } from '../i18n';
	import { COSTS, type Mode } from '../game/contract';
	import { isPersistentMode } from '../game/modes';
	import { holdBetStep } from '../game/holdBetStep';
	import { installModalFocus } from '../game/modalFocus';
	import { backdropIn, backdropOut, cardIn, panelOut } from '../game/dialogMotion';
	import type { BuyFit } from '../game/buyLayout';

	/** Figma 11593:106252 — feature cards (Activate) over bonus cards (Buy), bet stepper below.
	 * Mystery Extreme is a fourth bonus card the design predates. */
	let {
		fit,
		mode,
		busy,
		betAmount,
		canLower,
		canRaise,
		money,
		available,
		choose,
		stepBet,
		close,
	}: {
		fit: BuyFit;
		mode: string;
		busy: boolean;
		betAmount: number;
		canLower: boolean;
		canRaise: boolean;
		money: (amount: number) => string;
		available: (key: Mode) => boolean;
		choose: (key: Mode) => void;
		stepBet: (direction: -1 | 1) => void;
		close: () => void;
	} = $props();

	// Literal paths so tools/package-assets.mjs keeps every file in the build.
	const FEATURES = [
		{ key: 'CHANCE', art: './assets/the-gates/buy/extra-chance.webp' },
		{ key: 'FEATURE', art: './assets/the-gates/buy/feature-spin.webp' },
	] as const;
	const BONUSES = [
		{ key: 'BONUS', art: './assets/the-gates/buy/normal-bonus.webp' },
		{ key: 'SUPER', art: './assets/the-gates/buy/super-bonus.webp' },
		{ key: 'MYSTERY', art: './assets/the-gates/buy/mystery-bonus.webp' },
		// Separate RGS mode; shares the Mystery art, recoloured cyan so the two never read as one.
		{ key: 'MYSTERY_EXTREME', art: './assets/the-gates/buy/mystery-bonus.webp' },
	] as const;

	const PERSISTENT_SPINS = [{ key: 'DEGEN' }] as const;

	const action = (key: Mode) =>
		!available(key)
			? t('LOW BALANCE')
			: isPersistentMode(key)
				? t(mode === key ? 'DEACTIVATE' : 'ACTIVATE')
				: t('BUY');

	let overlay: HTMLDivElement;
	onMount(() => installModalFocus(overlay, { close }));
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<div
	class="modal-overlay buy-overlay"
	bind:this={overlay}
	role="dialog"
	aria-modal="true"
	aria-label={t('FEATURES')}
	tabindex="-1"
	data-pixi-overlay
	in:backdropIn
	out:backdropOut
	onclick={(event) => {
		if (event.target === event.currentTarget) close();
	}}
>
	<button class="modal-screen-close icon-button" aria-label={t('CLOSE')} onclick={close}
		><Icon name="close" /></button
	>
	<div
		out:panelOut
		class="buy-menu"
		data-layout={fit.layout}
		style={`width:${fit.width * fit.scale}px;height:${fit.height * fit.scale}px`}
	>
		<div class="buy-sheet" style={`width:${fit.width}px;height:${fit.height}px;zoom:${fit.scale}`}>
			<div class="buy-features">
				{#each FEATURES as card, index (card.key)}<button
						in:cardIn|global={{ index }}
						class="buy-card feature-card"
						data-mode={card.key}
						onclick={() => choose(card.key)}
						title={available(card.key) ? t(card.key) : t('ERROR BALANCE')}
						aria-pressed={mode === card.key}
						disabled={!available(card.key)}
					>
						<span class="card-face">
						<img class="feature-glow" src="./assets/the-gates/buy/card-glow.svg" alt="" draggable="false" />
						<span class="feature-shade"></span>
						<img class="feature-art" src={card.art} alt="" draggable="false" />
						<span class="feature-copy">
							<span class="buy-title">{t(card.key)}</span>
							<span class="buy-desc">{t(`${card.key} DESC`)}</span>
						</span>
						<span class="feature-bar">
							<span class="feature-price"><FitNumber text={money(betAmount * COSTS[card.key])} /></span>
							<span class="feature-action"><span class="action-label">{action(card.key)}</span></span>
						</span>
						</span>
						<span class="card-rim" aria-hidden="true"></span>
					</button>{/each}
			</div>
			<div class="buy-bonuses">
				{#each BONUSES as card, index (card.key)}<button
						in:cardIn|global={{ index: index + 2 }}
						class="buy-card bonus-card"
						data-mode={card.key}
						onclick={() => choose(card.key)}
						title={available(card.key) ? t(card.key) : t('ERROR BALANCE')}
						disabled={!available(card.key)}
					>
						<span class="card-face">
						<img class="bonus-art" src={card.art} alt="" draggable="false" />
						<span class="bonus-shade"></span>
						<span class="bonus-copy">
							<span class="buy-title">{t(card.key)}</span>
							<span class="buy-desc">{t(`${card.key} DESC`)}</span>
							<span class="bonus-price"><FitNumber text={money(betAmount * COSTS[card.key])} /></span>
							<span class="bonus-action">
								<span class="action-label">{action(card.key)}</span>
							</span>
						</span>
						</span>
						<span class="card-rim" aria-hidden="true"></span>
					</button>{/each}
			</div>
			{#each PERSISTENT_SPINS as card (card.key)}
				<button class="gold-button single-spin-buy" data-mode={card.key}
					aria-pressed={mode === card.key} disabled={busy || !available(card.key)} onclick={() => choose(card.key)}
					title={t(`${card.key} DESC`)}>
					<span>{t(card.key)} · 1000×</span>
					<span><FitNumber text={money(betAmount * COSTS[card.key])} /> · {action(card.key)}</span>
				</button>
			{/each}
			<div class="buy-stepper" in:cardIn|global={{ index: 2 + BONUSES.length }} aria-label={t('BASE BET')}>
				<button
					class="stepper-arrow down"
					aria-label={`${t('BET')} −`}
					disabled={busy || !canLower}
					use:holdBetStep={() => stepBet(-1)}
					><img src="./assets/the-gates/buy/bet-chevron.svg" alt="" draggable="false" /></button
				>
				<span class="stepper-value">
					<span class="stepper-label">{t('BET LABEL')}</span>
					<strong><FitNumber text={money(betAmount)} /></strong>
				</span>
				<button
					class="stepper-arrow"
					aria-label={`${t('BET')} +`}
					disabled={busy || !canRaise}
					use:holdBetStep={() => stepBet(1)}
					><img src="./assets/the-gates/buy/bet-chevron.svg" alt="" draggable="false" /></button
				>
			</div>
		</div>
	</div>
</div>

<style>
	/* Functional placeholder only; final menu design and icons belong to frontend. */
	.single-spin-buy {
		width: 100%; height: 48px; flex: none; display: flex;
		align-items: center; justify-content: space-between; gap: 12px;
	}

	.buy-overlay {
		padding: 0;
		background: rgba(3, 19, 43, 0.45);
	}
	.buy-overlay:has([data-layout='portrait']) {
		background: rgba(3, 19, 43, 0.72);
	}
	.buy-menu {
		position: relative;
		flex: none;
	}
	.buy-sheet {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		transform-origin: 0 0;
	}
	.buy-features,
	.buy-bonuses {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 12px;
		width: 100%;
	}
	[data-layout='portrait'] .buy-features {
		flex-direction: column;
	}

	.buy-card {
		all: unset;
		box-sizing: border-box;
		position: relative;
		display: block;
		/* Buy menu v2 (Figma 11869:54573): the face clips the art; the gold frame_1 rim sits
		   10 units outside it (margin), over everything. */
		overflow: visible;
		margin: 10px;
		border-radius: 22px;
		cursor: pointer;
		isolation: isolate;
		transition:
			transform 120ms ease,
			box-shadow 120ms ease,
			filter 120ms ease;
	}
	.buy-card:hover:not(:disabled) {
		transform: translateY(-2px);
		box-shadow: 0 8px 22px rgba(3, 10, 30, 0.45);
	}
	.buy-card:active:not(:disabled) {
		transform: translateY(1px);
	}
	.buy-card:focus-visible {
		outline: 3px solid #ffd500;
		outline-offset: 3px;
	}
	.buy-card:disabled {
		cursor: not-allowed;
		filter: grayscale(0.7) brightness(0.7);
	}
	.buy-card[aria-pressed='true'] {
		box-shadow:
			0 0 0 2px #ffd500,
			0 0 22px rgba(255, 213, 0, 0.55);
	}
	.card-face {
		position: absolute;
		inset: 0;
		overflow: clip;
		border-radius: inherit;
	}
	.card-rim {
		position: absolute;
		inset: -10px;
		z-index: 2;
		pointer-events: none;
		border-style: solid;
		border-width: 40px;
		border-image: var(--dialog-frame-gold);
	}
	.buy-card img {
		position: absolute;
		display: block;
		max-width: none;
		pointer-events: none;
		user-select: none;
	}

	.buy-title {
		display: block;
		font: 400 22px/32.528px GatesCartoon, system-ui;
		letter-spacing: 2.2769px;
		text-transform: uppercase;
		white-space: nowrap;
		color: #fad204;
		text-shadow:
			0 -2px 0 #120a5e,
			0 2px 0 #120a5e,
			-2px 0 0 #120a5e,
			2px 0 0 #120a5e,
			-1.5px -1.5px 0 #120a5e,
			1.5px -1.5px 0 #120a5e,
			-1.5px 1.5px 0 #120a5e,
			1.5px 1.5px 0 #120a5e,
			0 3.56px 12.458px rgba(14, 2, 68, 0.7);
	}
	.buy-desc {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		overflow: hidden;
		font-family: GatesBar, GatesBody, sans-serif;
		text-align: center;
	}
	.action-label {
		position: relative;
		font: 400 15.975px/16.22px GatesCartoon, system-ui;
		letter-spacing: 1.1354px;
		text-transform: uppercase;
		white-space: nowrap;
		color: #eef6ff;
		text-shadow:
			0 -1.5px 0 #0b0a63,
			0 1.5px 0 #0b0a63,
			-1.5px 0 0 #0b0a63,
			1.5px 0 0 #0b0a63,
			-1px -1px 0 #0b0a63,
			1px -1px 0 #0b0a63,
			-1px 1px 0 #0b0a63,
			1px 1px 0 #0b0a63,
			0 1.775px 3.55px rgba(2, 2, 88, 0.38);
	}

	/* Feature cards (Extra chance / Feature spin). */
	.feature-card {
		/* Half the 4-card bonus row, rims included (BUY_FEATURE_WIDTH); the design's 510px face predates Extreme. */
		width: 724px;
		height: 166px;
		background: linear-gradient(180deg, #1082f3 5.422%, #5774e3 55.12%, #d36a9f 104.82%);
	}
	.feature-glow {
		left: -9px;
		top: -63px;
		width: 285px;
		height: 285px;
	}
	.feature-shade {
		position: absolute;
		top: 0;
		right: 0;
		width: 393px;
		height: 165px;
		background: linear-gradient(to left, #0e2340 55.357%, rgba(0, 0, 0, 0) 87.572%);
	}
	/* Feature card v2 (user's design, 2026-12-09): bigger art standing on the bar, the gold
	   heading gradient for the title and the price, white copy, and ACTIVATE as the design's
	   Button component (Blue: gold rim, blue fill, white Titan One). */
	/* The art stands on the price bar, centred over the price (bar segment 40..402). */
	[data-mode='CHANCE'] .feature-art {
		left: 141px;
		top: -10px;
		width: 160px;
		height: 120px;
	}
	[data-mode='FEATURE'] .feature-art {
		left: 131px;
		top: -6px;
		width: 180px;
		height: 120px;
	}
	.feature-card .feature-glow {
		left: 81px;
		top: -90px;
	}
	.feature-art {
		z-index: 1;
		filter: drop-shadow(0 6px 8px rgb(8 6 30 / 0.45));
	}
	.feature-copy {
		position: absolute;
		top: 16px;
		right: 22px;
		width: 340px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}
	.feature-copy .buy-title {
		font-size: 26px;
		line-height: 1.18;
		letter-spacing: 0;
		background: linear-gradient(#ffed99, #ffc233 55%, #e68514);
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
		-webkit-text-fill-color: transparent;
		-webkit-text-stroke: 1.5px #140d1f;
		text-shadow: none;
		filter: drop-shadow(0 3px 2px rgb(0 0 0 / 0.55));
	}
	.feature-copy .buy-desc {
		-webkit-line-clamp: 2;
		font-size: 14px;
		font-weight: 700;
		line-height: 1.3;
		letter-spacing: 0;
		color: #f5eddb;
		text-shadow: 0 2px 3px rgb(0 0 0 / 0.5);
	}
	.feature-bar {
		position: absolute;
		left: 40px;
		right: 22px;
		top: 104px;
		height: 48px;
		display: flex;
		align-items: center;
		border-radius: 25px;
		background: linear-gradient(90deg, rgb(28 30 70 / 0.55), rgb(28 30 70 / 0.35));
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.12);
	}
	.feature-price {
		flex: 1;
		min-width: 0;
		padding: 0 18px;
		font: 400 32px/50px GatesCartoon, system-ui;
		text-align: center;
		background: linear-gradient(#ffed99, #ffc233 55%, #e68514);
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
		-webkit-text-fill-color: transparent;
		-webkit-text-stroke: 1.5px #140d1f;
		filter: drop-shadow(0 3px 2px rgb(0 0 0 / 0.55));
	}
	/* Button component, type Blue: gold gradient rim + 2px outline, inset blue fill with a shine. */
	.feature-action {
		position: relative;
		isolation: isolate;
		flex: 0 0 300px;
		align-self: stretch;
		margin: -3px -2px -3px 0;
		display: grid;
		place-items: center;
		box-sizing: border-box;
		border: 2px solid #140d1f;
		border-radius: 21.5px;
		background: linear-gradient(#fff1b0, #ebbc54 50%, #b9741a);
		box-shadow: 0 4px 0 rgb(0 0 0 / 0.45);
	}
	.feature-action::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 4px;
		border: 1.5px solid #140d1f;
		border-radius: 17.5px;
		background: linear-gradient(#2f6bd8, #0b2461);
		box-shadow: inset 0 3px 2px rgb(255 255 255 / 0.3);
	}
	.feature-action .action-label {
		font-size: 18px;
		line-height: 1.18;
		letter-spacing: 0;
		color: #fff;
		text-shadow: 0 3px 4px rgb(0 0 0 / 0.55);
		-webkit-text-stroke: 1px #140d1f;
		paint-order: stroke fill;
	}
	.feature-card:hover:not(:disabled) .feature-action::before {
		filter: brightness(1.15);
	}

	/* Bonus cards (Normal / Super / Mystery / Mystery Extreme). */
	.bonus-card {
		width: 346px;
		height: 326px;
		background: #0d223f;
	}
	[data-mode='BONUS'] .bonus-art {
		left: -4px;
		top: -1px;
		width: 401px;
		height: 226px;
	}
	[data-mode='SUPER'] .bonus-art {
		left: -15px;
		top: -22px;
		width: 375px;
		height: 281px;
	}
	[data-mode='MYSTERY'] .bonus-art,
	[data-mode='MYSTERY_EXTREME'] .bonus-art {
		left: -58px;
		top: -35px;
		width: 471px;
		height: 265px;
	}
	[data-mode='MYSTERY_EXTREME'] .bonus-art {
		filter: hue-rotate(185deg) saturate(1.15);
	}
	[data-mode='MYSTERY_EXTREME'] .buy-title {
		color: #a9f6ff;
	}
	/* Its copy carries the payout disclosure: never clip it. */
	.bonus-copy [data-mode='MYSTERY_EXTREME'] .buy-desc,
	[data-mode='MYSTERY_EXTREME'] .bonus-copy .buy-desc {
		-webkit-line-clamp: 6;
		font-size: 11px;
	}
	.bonus-shade {
		position: absolute;
		left: -1px;
		top: 42px;
		width: 346px;
		height: 284px;
		background: linear-gradient(180deg, rgba(10, 6, 15, 0) 5.478%, #0d223f 62.428%);
	}
	.bonus-copy {
		position: absolute;
		inset: 0 0 11px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
	}
	.bonus-copy .buy-desc {
		-webkit-line-clamp: 3;
		width: 296px;
		min-height: 34px;
		margin-top: 5px;
		font-size: 12px;
		font-weight: 700;
		line-height: 1.21;
		letter-spacing: 0.36px;
		color: #adadad;
	}
	.bonus-price {
		width: 296px;
		margin-top: 5px;
		font: 400 30px/45px GatesCartoon, system-ui;
		letter-spacing: 0.9px;
		color: #fff;
		text-align: center;
	}
	.bonus-action {
		position: relative;
		display: grid;
		place-items: center;
		flex: none;
		width: 288px;
		height: 52px;
		box-sizing: border-box;
	}
	/* Figma "Button" (11869:54924): blue gradient inset 5 with radius 11 and a top highlight,
	   under the gold rim at 20-unit slices. */
	.bonus-action::before,
	.bonus-action::after {
		content: '';
		position: absolute;
		pointer-events: none;
	}
	.bonus-action::before {
		inset: 5px;
		border-radius: 11px;
		background: linear-gradient(#2f6bd8, #0b2461);
		box-shadow: inset 0 3px 2px rgba(255, 255, 255, 0.3);
	}
	.bonus-action::after {
		inset: 0;
		border-style: solid;
		border-width: 20px;
		border-image: var(--dialog-frame-gold-small);
	}
	.bonus-card:hover:not(:disabled) .bonus-action::before {
		filter: brightness(1.12);
	}
	.bonus-action .action-label {
		z-index: 1;
		font-size: 18px;
		line-height: normal;
		letter-spacing: 0;
		color: #fff;
		text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
	}

	/* Bet stepper. */
	.buy-stepper {
		flex: none;
		box-sizing: border-box;
		width: 228px;
		height: 64px;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 24px;
		border: 0.5px solid rgba(255, 255, 255, 0.94);
		border-radius: 11px;
		background: rgba(0, 0, 0, 0.6);
	}
	.stepper-arrow {
		all: unset;
		display: grid;
		place-items: center;
		width: 34px;
		height: 44px;
		cursor: pointer;
	}
	.stepper-arrow img {
		width: 34px;
		height: 19px;
	}
	.stepper-arrow.down img {
		transform: rotate(180deg);
	}
	.stepper-arrow:disabled {
		cursor: not-allowed;
		opacity: 0.35;
	}
	.stepper-arrow:focus-visible {
		outline: 2px solid #ffd500;
		outline-offset: 2px;
		border-radius: 6px;
	}
	.stepper-value {
		width: 69px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}
	.stepper-label {
		font: 700 10px/15px GatesBar, GatesBody, sans-serif;
		letter-spacing: 2px;
		text-transform: uppercase;
		color: #fff;
	}
	.stepper-value strong {
		width: 100%;
		font: 400 24px/32px GatesCartoon, system-ui;
		color: rgba(255, 255, 255, 0.94);
		text-align: center;
	}
</style>
