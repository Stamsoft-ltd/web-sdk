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

	/** Buy menu v3, Figma 12012:6134 (2026-12-17): one panel — title and close on top, two feature
	 * cards (Activate), four bonus cards (Buy), the DEGEN strip. The bet stepper is ours: the design
	 * has none, and every price below depends on it. */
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
		{ key: 'CHANCE', art: './assets/the-gates/buy/v3-extra-chance.webp' },
		{ key: 'FEATURE', art: './assets/the-gates/buy/v3-feature-spin.webp' },
	] as const;
	const BONUSES = [
		{ key: 'BONUS', art: './assets/the-gates/buy/v3-normal-bonus.webp' },
		{ key: 'SUPER', art: './assets/the-gates/buy/v3-super-bonus.webp' },
		{ key: 'MYSTERY', art: './assets/the-gates/buy/v3-mystery-bonus.webp' },
		{ key: 'MYSTERY_EXTREME', art: './assets/the-gates/buy/v3-mystery-extreme.webp' },
	] as const;
	const PERSISTENT_SPINS = [{ key: 'DEGEN' }] as const;
	/** The design's 14 light rays behind each bonus symbol, 360/14 degrees apart. */
	const RAYS = Array.from({ length: 14 }, (_, index) => -index * (360 / 14));

	const action = (key: Mode) =>
		!available(key)
			? t('LOW BALANCE')
			: isPersistentMode(key)
				? t(mode === key ? 'DEACTIVATE' : 'ACTIVATE')
				: t('BUY');

	/** Long translations (French Super: 4 lines) step the copy down, never below 9px, until it
	 * clears the price pill under it. Offsets compare within the card, so the sheet zoom cancels. */
	function fitAbovePrice(node: HTMLElement, _text: string) {
		const fit = () => {
			node.style.fontSize = '';
			const price = node.parentElement?.querySelector<HTMLElement>('.buy-price');
			if (!price) return;
			let size = parseFloat(getComputedStyle(node).fontSize);
			while (size > 9 && node.offsetTop + node.offsetHeight > price.offsetTop - 1) {
				size -= 0.5;
				node.style.fontSize = `${size}px`;
			}
		};
		fit();
		void document.fonts?.ready.then(fit);
		return { update: fit };
	}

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
	{#if fit.layout === 'list'}
		<button class="modal-screen-close icon-button" aria-label={t('CLOSE')} onclick={close}
			><Icon name="close" /></button
		>
	{/if}
	<div
		out:panelOut
		class="buy-menu"
		data-layout={fit.layout}
		style={fit.layout === 'list'
			? `width:${fit.width}px;max-height:${fit.height}px`
			: `width:${fit.width * fit.scale}px;height:${fit.height * fit.scale}px`}
	>
		<div
			class="buy-sheet"
			style={fit.layout === 'list' ? '' : `width:${fit.width}px;height:${fit.height}px;zoom:${fit.scale}`}
		>
			<h2 class="buy-heading gold-text">{t('FEATURE BUY')}</h2>
			{#if fit.layout !== 'list'}
				<button class="buy-close" aria-label={t('CLOSE')} onclick={close}>✕</button>
			{/if}
			<div class="buy-stepper" aria-label={t('BASE BET')}>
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
						<img class="art feature-halo" src="./assets/the-gates/buy/v3-halo.svg" alt="" draggable="false" />
						<img class="art feature-icon" src={card.art} alt="" draggable="false" />
						<span class="buy-title gold-text">{t(card.key)}</span>
						<span class="buy-desc">{t(`${card.key} DESC`)}</span>
						<span class="buy-price"><FitNumber text={money(betAmount * COSTS[card.key])} /></span>
						<span class="buy-action blue"><span class="action-label">{action(card.key)}</span></span>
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
						<span class="art bonus-art">
							{#each RAYS as angle (angle)}<span class="bonus-ray" style={`rotate:${angle}deg`}></span>{/each}
						</span>
						<span class="art bonus-divider"></span>
						<img class="art bonus-symbol" src={card.art} alt="" draggable="false" />
						<span class="buy-title gold-text">{t(card.key)}</span>
						<span class="buy-desc" use:fitAbovePrice={t(`${card.key} DESC`)}>{t(`${card.key} DESC`)}</span>
						<span class="buy-price"><FitNumber text={money(betAmount * COSTS[card.key])} /></span>
						<span class="buy-action blue"><span class="action-label">{action(card.key)}</span></span>
					</button>{/each}
			</div>

			{#each PERSISTENT_SPINS as card (card.key)}
				<div class="degen-wrap">
					<button
						in:cardIn|global={{ index: 2 + BONUSES.length }}
						class="buy-card single-spin-buy"
						data-mode={card.key}
						aria-pressed={mode === card.key}
						disabled={busy || !available(card.key)}
						onclick={() => choose(card.key)}
						title={t(`${card.key} DESC`)}
					>
						<img class="art degen-cursed" src="./assets/the-gates/buy/v3-cursed-glow.svg" alt="" draggable="false" />
						<img class="art degen-ember" src="./assets/the-gates/buy/v3-ember-glow.svg" alt="" draggable="false" />
						<span class="buy-title degen-title">{t(card.key)}</span>
						<span class="buy-desc degen-tagline">{t('DEGEN TAGLINE')}</span>
						<span class="degen-badge"><span class="degen-badge-text">1000×</span></span>
						<span class="buy-price"><FitNumber text={money(betAmount * COSTS[card.key])} /></span>
						<span class="buy-action red"><span class="action-label">{action(card.key)}</span></span>
					</button>
					<img class="art degen-medallion" src="./assets/the-gates/buy/v3-degen-medallion.webp" alt="" draggable="false" />
				</div>
			{/each}
		</div>
	</div>
</div>

<style>
	.buy-overlay {
		padding: 0;
		background: rgb(5 10 30 / 0.62);
	}
	.buy-overlay:has([data-layout='list']) {
		background: rgb(5 10 30 / 0.78);
	}
	.buy-menu {
		position: relative;
		flex: none;
	}

	/* ===== Panel (Figma "panel": 6px #fff1b0 rim, 26 radius, blue gradient) ===== */
	.buy-sheet {
		position: relative;
		box-sizing: border-box;
		border: 6px solid #fff1b0;
		border-radius: 26px;
		overflow: clip;
		background: linear-gradient(#1a3d9e, #12297a 50%, #0a1650);
		box-shadow:
			0 0 0 3px #2a1204,
			0 10px 30px rgb(0 0 0 / 0.6),
			inset 0 3px 10px rgb(127 178 255 / 0.35);
		transform-origin: 0 0;
	}
	.buy-sheet img,
	.buy-sheet .art {
		position: absolute;
		display: block;
		max-width: none;
		pointer-events: none;
		user-select: none;
	}
	/* Gold gradient lettering: the design's text shadow as a filter so it sits under the clip. */
	.gold-text,
	.buy-price,
	.degen-title,
	.degen-badge-text {
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
		-webkit-text-fill-color: transparent;
	}
	.buy-heading {
		position: absolute;
		left: 0;
		right: 0;
		top: 8px;
		margin: 0;
		font: 400 40px/normal GatesCartoon, system-ui;
		letter-spacing: 0.8px;
		text-align: center;
		text-transform: uppercase;
		white-space: nowrap;
		background-image: linear-gradient(#ffe9a0, #f59a1a);
		filter: drop-shadow(0 3px 0 rgb(0 0 0 / 0.45));
	}
	.buy-close {
		all: unset;
		position: absolute;
		left: 1054px;
		top: 6px;
		box-sizing: border-box;
		width: 52px;
		height: 52px;
		display: grid;
		place-items: center;
		border: 4px solid #fff1b0;
		border-radius: 26px;
		background: linear-gradient(#3e86f0, #123c9a);
		box-shadow: 0 3px 4px rgb(0 0 0 / 0.5);
		font: 900 26px/1 GatesBody, system-ui, sans-serif;
		color: #fff;
		cursor: pointer;
	}
	.buy-close:hover {
		filter: brightness(1.12);
	}
	.buy-close:focus-visible {
		outline: 3px solid #ffd500;
		outline-offset: 2px;
	}

	/* Bet stepper (not in the design): a price pill in the header's free left corner. */
	.buy-stepper {
		position: absolute;
		left: 18px;
		top: 6px;
		box-sizing: border-box;
		width: 228px;
		height: 52px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 10px;
		border: 2px solid #c9922e;
		border-radius: 26px;
		background: linear-gradient(#06102e, #0b1b4a);
		box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.6);
	}
	.stepper-arrow {
		all: unset;
		display: grid;
		place-items: center;
		width: 34px;
		height: 40px;
		cursor: pointer;
	}
	.buy-sheet .stepper-arrow img {
		position: static;
		width: 30px;
		height: 17px;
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
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.stepper-label {
		font: 700 10px/13px GatesBar, GatesBody, sans-serif;
		letter-spacing: 2px;
		text-transform: uppercase;
		color: #d9e6ff;
	}
	.stepper-value strong {
		width: 100%;
		font: 400 21px/26px GatesCartoon, system-ui;
		text-align: center;
		color: #fff6c8;
	}

	/* ===== Cards ===== */
	.buy-features,
	.buy-bonuses {
		position: absolute;
		left: 18px;
		display: flex;
	}
	.buy-features {
		top: 66px;
		gap: 16px;
	}
	.buy-bonuses {
		top: 198px;
		gap: 12px;
	}
	.buy-card {
		all: unset;
		position: relative;
		box-sizing: border-box;
		display: block;
		flex: none;
		overflow: clip;
		border: 4px solid #fff1b0;
		border-radius: 18px;
		box-shadow:
			0 4px 8px rgb(0 0 0 / 0.45),
			inset 0 2px 6px rgb(142 192 255 / 0.25);
		cursor: pointer;
		isolation: isolate;
		transition:
			transform 120ms ease,
			filter 120ms ease;
	}
	.buy-card:hover:not(:disabled) {
		transform: translateY(-2px);
	}
	.buy-card:hover:not(:disabled) .buy-action {
		filter: brightness(1.12);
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
		border-color: #ffd500;
		box-shadow:
			0 0 0 2px #ffd500,
			0 0 22px rgb(255 213 0 / 0.65);
	}
	.buy-card > span {
		position: absolute;
		box-sizing: border-box;
	}
	.buy-title {
		font: 400 24px/normal GatesCartoon, system-ui;
		letter-spacing: 0.48px;
		text-align: center;
		text-transform: uppercase;
		white-space: nowrap;
	}
	.buy-card .gold-text {
		background-image: linear-gradient(#fff3c4, #f7b43a);
		filter: drop-shadow(0 3px 0 rgb(0 0 0 / 0.45));
	}
	.buy-desc {
		font: 700 12px/1.18 GatesBar, GatesBody, sans-serif;
		text-align: center;
		color: #d9e6ff;
	}
	/* Price pill: 2px #c9922e rim, inset navy well, gold Titan One figures. */
	.buy-price {
		display: block;
		border: 2px solid #c9922e;
		background-image: linear-gradient(#fff6c8, #f4b53a), linear-gradient(#06102e, #0b1b4a);
		-webkit-background-clip: text, padding-box;
		background-clip: text, padding-box;
		box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.6);
		font: 400 21px/normal GatesCartoon, system-ui;
		text-align: center;
		white-space: nowrap;
		padding: 2px 10px 0;
	}
	/* Glossy pill button: #fff1b0 rim, gradient fill, top gloss, inner highlight. */
	.buy-action {
		display: grid;
		place-items: center;
		overflow: clip;
		border: 3px solid #fff1b0;
		box-shadow:
			0 3px 4px rgb(0 0 0 / 0.5),
			inset 0 2px 2px rgb(255 255 255 / 0.35);
	}
	.buy-action::before {
		content: '';
		position: absolute;
		left: 3px;
		right: 3px;
		top: 0;
		height: 42%;
		border-radius: inherit;
		background: linear-gradient(rgb(255 255 255 / 0.45), rgb(255 255 255 / 0));
	}
	.buy-action.blue {
		background: linear-gradient(#5fa8ff, #1f5bd6 50%, #0d2c86);
	}
	.buy-action.red {
		background: linear-gradient(#ff6a5a, #d81e2c 50%, #6e0716);
	}
	.action-label {
		position: relative;
		font: 400 18px/normal GatesCartoon, system-ui;
		letter-spacing: 0.72px;
		text-transform: uppercase;
		white-space: nowrap;
		color: #fff;
	}

	/* Feature cards: 532x118 (Figma "EXTRA CHANCE" / "FEATURE SPIN"). Offsets are inside the rim. */
	.feature-card {
		width: 532px;
		height: 118px;
		background: linear-gradient(#13328c, #081a55);
	}
	.feature-halo {
		left: 2px;
		top: 2px;
		width: 106px;
		height: 106px;
	}
	.feature-icon {
		left: 10px;
		top: 6px;
		width: 92px;
		height: 98px;
		object-fit: contain;
		filter: drop-shadow(0 3px 4px rgb(0 0 0 / 0.5));
	}
	.feature-card .buy-title {
		left: 108px;
		top: 10px;
		width: 262px;
	}
	.feature-card .buy-desc {
		left: 108px;
		top: 48px;
		width: 262px;
	}
	.feature-card .buy-price {
		left: 376px;
		top: 12px;
		width: 140px;
		height: 38px;
		border-radius: 19px;
	}
	.feature-card .buy-action {
		left: 376px;
		top: 60px;
		width: 140px;
		height: 40px;
		border-radius: 20px;
	}

	/* Bonus cards: 262x284. Coloured sunburst art over a gold divider, symbol, copy, price, BUY. */
	.bonus-card {
		width: 262px;
		height: 284px;
		background: linear-gradient(#102c7e, #071649);
	}
	.bonus-art {
		left: -4px;
		top: -4px;
		width: 262px;
		height: 132px;
		overflow: clip;
		background: radial-gradient(131px 52.8px at 131px 68.64px, var(--art));
	}
	[data-mode='BONUS'] .bonus-art {
		--art: #3be08c, #25ad69 27.5%, #0e7a45 55%, #0a5a34 77.5%, #053a22;
	}
	[data-mode='SUPER'] .bonus-art {
		--art: #ff6b6b, #e1434d 27.5%, #d12e3d 41.25%, #c21a2e 55%, #8e1021 77.5%, #5a0613;
	}
	[data-mode='MYSTERY'] .bonus-art {
		--art: #c38bff, #9f5deb 27.5%, #8c46e0 41.25%, #7a2fd6 55%, #5720a2 77.5%, #33106e;
	}
	[data-mode='MYSTERY_EXTREME'] .bonus-art {
		--art: #6ff2ff, #43c3e4 27.5%, #2cabd7 41.25%, #1693c9 55%, #0e6494 77.5%, #0a4c79 88.75%, #06345e;
	}
	/* Rays pivot on their top-left corner at (125, 62) of the card's inner box. */
	.bonus-ray {
		position: absolute;
		left: 129px;
		top: 66px;
		width: 4px;
		height: 190px;
		transform-origin: 0 0;
		background: linear-gradient(rgb(255 255 255 / 0.28), rgb(255 255 255 / 0));
	}
	.bonus-divider {
		left: -4px;
		top: 126px;
		width: 262px;
		height: 4px;
		background: linear-gradient(#fff1b0, #f7c548 35%, #e59a1c 60%, #a8590c);
	}
	.bonus-symbol {
		left: 62px;
		top: 4px;
		width: 130px;
		height: 116px;
		object-fit: contain;
		filter: drop-shadow(0 5px 8px rgb(0 0 0 / 0.55));
	}
	.bonus-card .buy-title {
		left: 2px;
		top: 135px;
		width: 250px;
		font-size: 23px;
		letter-spacing: 0.46px;
	}
	[data-mode='MYSTERY_EXTREME'] .buy-title {
		font-size: 21px;
		letter-spacing: 0.42px;
	}
	/* Our copy runs to three lines (the design's placeholder is two): 11px keeps it above the price. */
	.bonus-card .buy-desc {
		left: 6px;
		top: 165px;
		width: 242px;
		font-size: 11px;
		line-height: 1.15;
		color: #cfddff;
	}
	/* Its copy carries the payout disclosure and must never clip: up to six lines, with the
	   price and BUY sharing the bottom row instead of stacking. */
	[data-mode='MYSTERY_EXTREME'] .buy-desc {
		left: 4px;
		top: 161px;
		width: 246px;
		font-size: 10px;
		line-height: 1.14;
	}
	.bonus-card[data-mode='MYSTERY_EXTREME'] .buy-price {
		left: 4px;
		top: 238px;
		width: 122px;
	}
	.bonus-card[data-mode='MYSTERY_EXTREME'] .buy-action {
		left: 130px;
		top: 239px;
		width: 120px;
	}
	.bonus-card .buy-price {
		left: 47px;
		top: 203px;
		width: 160px;
		height: 34px;
		border-radius: 17px;
		font-size: 19px;
		padding-top: 1px;
	}
	.bonus-card .buy-action {
		left: 27px;
		top: 240px;
		width: 200px;
		height: 32px;
		border-radius: 16px;
	}
	.bonus-card .action-label {
		font-size: 15px;
		letter-spacing: 0.6px;
	}

	/* ===== DEGEN strip: 1080x124, cursed purple with ember glow; the medallion breaks its top edge. */
	.degen-wrap {
		position: absolute;
		left: 18px;
		top: 496px;
		width: 1080px;
		height: 124px;
	}
	.single-spin-buy {
		width: 100%;
		height: 100%;
		border: 5px solid #ffb3b3;
		border-radius: 22px;
		background: linear-gradient(#2a0636, #18031f 55%, #090010);
		box-shadow:
			0 6px 10px rgb(0 0 0 / 0.6),
			0 0 22px rgb(255 42 74 / 0.55);
	}
	.degen-cursed {
		left: -45px;
		top: -75px;
		width: 330px;
		height: 260px;
	}
	.degen-ember {
		left: 555px;
		top: -85px;
		width: 420px;
		height: 280px;
	}
	.degen-title {
		left: 231px;
		top: 1px;
		width: 300px;
		font-size: 54px;
		letter-spacing: 1.08px;
		background-image: linear-gradient(#ffe3a6, #ff3b1f);
		filter: drop-shadow(0 3px 0 rgb(0 0 0 / 0.45));
	}
	.degen-tagline {
		left: 233px;
		top: 69px;
		width: 300px;
		font: 900 15px/normal GatesBody, sans-serif;
		letter-spacing: 2.7px;
		text-transform: uppercase;
		white-space: nowrap;
		color: #ffb3a6;
	}
	.degen-badge {
		left: 547px;
		top: 9px;
		width: 196px;
		height: 96px;
		display: grid;
		place-items: center;
		border: 4px solid #fff1b0;
		border-radius: 48px;
		background: linear-gradient(#ff5a3c, #b5122a 50%, #4a0410);
		box-shadow:
			0 0 16px rgb(255 42 74 / 0.8),
			inset 0 3px 4px rgb(255 255 255 / 0.3);
	}
	.degen-badge-text {
		font: 400 44px/normal GatesCartoon, system-ui;
		letter-spacing: 0.88px;
		background-image: linear-gradient(#fff, #ffc24a);
		filter: drop-shadow(0 3px 0 rgb(0 0 0 / 0.45));
	}
	.single-spin-buy .buy-price {
		left: 777px;
		top: 11px;
		width: 280px;
		height: 40px;
		border-radius: 20px;
		font-size: 22px;
	}
	.single-spin-buy .buy-action {
		left: 777px;
		top: 61px;
		width: 280px;
		height: 44px;
		border-radius: 22px;
	}
	.single-spin-buy .action-label {
		font-size: 20px;
		letter-spacing: 0.8px;
	}
	.single-spin-buy[aria-pressed='true'] {
		border-color: #ffd500;
	}
	.buy-sheet .degen-medallion {
		left: 58px;
		top: -12px;
		width: 149px;
		height: 134px;
		object-fit: contain;
		z-index: 1;
	}

	/* ===== Portrait (580x1212): header with the stepper under the title, cards stacked ===== */
	[data-layout='portrait'] .buy-close {
		left: 506px;
	}
	[data-layout='portrait'] .buy-stepper {
		left: 170px;
		top: 62px;
	}
	[data-layout='portrait'] .buy-features {
		top: 124px;
		flex-direction: column;
		gap: 14px;
	}
	[data-layout='portrait'] .buy-bonuses {
		top: 396px;
		width: 532px;
		flex-wrap: wrap;
		gap: 12px 8px;
	}
	[data-layout='portrait'] .degen-wrap {
		top: 990px;
		width: 532px;
		height: 200px;
	}
	[data-layout='portrait'] .degen-cursed {
		left: -100px;
		top: -80px;
	}
	[data-layout='portrait'] .degen-ember {
		left: 40px;
		top: 0;
	}
	[data-layout='portrait'] .degen-title {
		left: 170px;
	}
	[data-layout='portrait'] .degen-tagline {
		left: 172px;
	}
	[data-layout='portrait'] .degen-badge {
		left: 10px;
		top: 100px;
		width: 196px;
		height: 82px;
	}
	[data-layout='portrait'] .single-spin-buy .buy-price {
		left: 222px;
		top: 100px;
	}
	[data-layout='portrait'] .single-spin-buy .buy-action {
		left: 222px;
		top: 146px;
	}
	[data-layout='portrait'] .degen-medallion {
		left: 18px;
		top: -10px;
		width: 120px;
		height: 108px;
	}

	/* ===== List layout (phones + Stake popouts, review 2026-12-17) =================================
	   Unscaled rows in real CSS px that scroll inside the overlay: title, the whole description,
	   then price + action on one line. No art; slim rims. */
	[data-layout='list'].buy-menu {
		overflow-x: hidden;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		border-radius: 16px;
	}
	/* Natural height inside the scrolling box: as a clipped flex item it would shrink to the box. */
	[data-layout='list'] .buy-sheet {
		flex: none;
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 8px;
		padding: 8px 10px 10px;
		border-width: 3px;
		border-radius: 16px;
		box-shadow: inset 0 3px 10px rgb(127 178 255 / 0.35);
	}
	[data-layout='list'] :is(.buy-heading, .buy-stepper, .buy-features, .buy-bonuses, .degen-wrap) {
		position: static;
	}
	[data-layout='list'] .buy-heading {
		font-size: 24px;
	}
	[data-layout='list'] .buy-stepper {
		align-self: center;
	}
	[data-layout='list'] :is(.buy-features, .buy-bonuses) {
		flex-direction: column;
		gap: 8px;
	}
	[data-layout='list'] .degen-wrap {
		width: auto;
		height: auto;
	}
	/* A lone button shrinks to its content; the flex-column rows above stretch on their own. */
	[data-layout='list'] .buy-card.single-spin-buy {
		width: 100%;
	}
	[data-layout='list'] .art {
		display: none;
	}
	[data-layout='list'] .buy-card {
		width: auto;
		height: auto;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 6px 10px;
		padding: 10px 12px;
		border-width: 3px;
		border-radius: 12px;
	}
	[data-layout='list'] .buy-card > span {
		position: static;
	}
	[data-layout='list'] .buy-title {
		grid-column: 1 / -1;
		white-space: normal;
		font-size: 18px;
		line-height: 1.15;
		text-align: left;
	}
	[data-layout='list'] .degen-title {
		grid-column: 1;
		width: auto;
		font-size: 22px;
	}
	[data-layout='list'] .degen-badge {
		grid-column: 2;
		grid-row: 1;
		width: 96px;
		height: 40px;
	}
	[data-layout='list'] .degen-badge-text {
		font-size: 20px;
	}
	[data-layout='list'] .buy-desc,
	[data-layout='list'] [data-mode='MYSTERY_EXTREME'] .buy-desc {
		grid-column: 1 / -1;
		width: auto;
		font-size: 12px;
		line-height: 1.3;
		letter-spacing: 0;
		text-align: left;
		white-space: normal;
	}
	[data-layout='list'] .degen-tagline {
		letter-spacing: 1.5px;
	}
	[data-layout='list'] .buy-card .buy-price {
		width: auto;
		min-width: 0;
		height: 36px;
		font-size: 18px;
		line-height: 32px;
		padding-top: 0;
	}
	[data-layout='list'] .buy-card .buy-action {
		width: 130px;
		height: 36px;
		border-radius: 18px;
	}
	[data-layout='list'] .action-label {
		font-size: 14px;
		letter-spacing: 0.5px;
	}
</style>
