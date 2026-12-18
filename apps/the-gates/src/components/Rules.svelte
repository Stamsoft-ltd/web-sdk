<script lang="ts">
	import { isPersistentMode } from '../game/modes';
	import { tick } from 'svelte';
	import { stateConfig } from 'state-shared';
	import { COSTS, PAYS, SYMBOLS } from '../game/contract';
	import { MATH_RELEASE } from '../game/mathContract';
	import { BAR } from '../game/art';
	import {
		RULES_PAGES,
		RULE_FEATURES,
		RULE_OVERVIEW,
		RULE_BUY_INFO,
		RULE_WIN_METHODS,
		RULE_BUYS,
		RULE_CONTROLS,
		RULE_KEY_PAYS,
		RULE_PAY_TIERS,
		rulesPageIndex,
	} from '../game/rulesPages';
	import { t } from '../i18n';
	import Symbol from './Symbol.svelte';
	import Icon from './Icon.svelte';
	import OptionsIcon from './OptionsIcon.svelte';
	import RulesArrow from './RulesArrow.svelte';
	let page = $state(0);
	let availableWidth = $state(900);
	let availableHeight = $state(440);
	let content: HTMLDivElement;
	const overview = RULE_OVERVIEW;
	let overflowing = $state(false);
	const controls = $derived(
		RULE_CONTROLS.filter(
			(item) =>
				!(item.art === 'auto' && stateConfig.jurisdiction.disabledAutoplay) &&
				!(item.art === 'speed' && stateConfig.jurisdiction.disabledTurbo) &&
				!(item.art === 'bonus' && stateConfig.jurisdiction.disabledBuyFeature) &&
				!(item.art === 'fullscreen' && stateConfig.jurisdiction.disabledFullscreen) &&
				!(item.art === 'space' && stateConfig.jurisdiction.disabledSpacebar),
		),
	);
	const narrow = $derived(availableWidth < 540);
	const scrollable = $derived(narrow || availableHeight < 420);
	const itemCount = $derived(
		page === 0
			? overview.length
			: page === 1
				? PAYS.length
				: page === 2
					? RULE_FEATURES.length
					: page === 3
						? RULE_WIN_METHODS.length
						: page === 4
							? RULE_BUYS.length
							: page === 5
								? 2
								: controls.length,
	);
	const capacity = $derived(itemCount);
	const start = 0;
	// Overview stat cards (Figma 11932:160834): every mode shares this RTP and cap.
	const MAX_WIN = MATH_RELEASE.modes.BASE.maxWin.toLocaleString('en-US');
	const rtpOf = (mode: keyof typeof MATH_RELEASE.modes) =>
		`${(MATH_RELEASE.modes[mode].rtp * 100).toFixed(2)}%`;
	const RTP = rtpOf('BASE');
	const SHOWCASE = ['GUARDIAN_MASK', 'WILD', 'KEY', 'GREEN_GEM'] as const;
	const perSpin = isPersistentMode;
	function measure(node: HTMLElement) {
		const observer = new ResizeObserver(() => {
			availableWidth = node.clientWidth;
			availableHeight = node.clientHeight;
		});
		observer.observe(node);
		return { destroy: () => observer.disconnect() };
	}
	// Fit actual translated text to its available region; never crop or scroll a card.
	function fitCopy(node: HTMLElement, _key?: string) {
		let busy = false;
		let dead = false;
		const fit = () => {
			if (busy || dead) return;
			busy = true;
			node.style.fontSize = '';
			const base = parseFloat(getComputedStyle(node).fontSize);
			let size = base;
			while (node.scrollHeight > node.clientHeight + 1 && size > 9) {
				size -= 0.25;
				node.style.fontSize = `${size}px`;
			}
			busy = false;
		};
		const observer = new ResizeObserver(fit);
		observer.observe(node);
		void document.fonts.ready.then(fit);
		return {
			update: () => {
				void tick().then(fit);
			},
			destroy: () => {
				dead = true;
				observer.disconnect();
			},
		};
	}
	// The UI guide is the densest sheet: shrink it (never below 80%) until it fits its frame.
	// Below that it scrolls (short phones) — it never clips.
	function fitGuide(node: HTMLElement) {
		const page = node.parentElement!;
		let dead = false;
		const fit = () => {
			if (dead) return;
			node.style.zoom = '1';
			// Small screens already scroll the sheet; shrinking there only costs legibility.
			if (page.classList.contains('scrollable')) return;
			// Past 80% it scrolls at full size instead: shrinking would only cost legibility.
			if (page.clientHeight / page.scrollHeight < 0.8) return;
			let zoom = 1;
			for (let i = 0; i < 6 && page.scrollHeight > page.clientHeight + 1 && zoom > 0.8; i++) {
				zoom = Math.max(0.8, zoom * (page.clientHeight / page.scrollHeight));
				node.style.zoom = String(zoom);
			}
		};
		const observer = new ResizeObserver(fit);
		observer.observe(page);
		void document.fonts.ready.then(fit);
		return {
			destroy: () => {
				dead = true;
				observer.disconnect();
			},
		};
	}
	// Cards grow to their copy (the game's rules run longer than the design's); when a page then
	// outgrows the sheet it scrolls, with a fade at its foot so the cut reads as "more below".
	function watchOverflow(node: HTMLElement) {
		const sheet = node.parentElement!;
		const check = () => (overflowing = sheet.scrollHeight > sheet.clientHeight + 1);
		const observer = new ResizeObserver(check);
		observer.observe(node);
		observer.observe(sheet);
		void document.fonts.ready.then(check);
		return { destroy: () => observer.disconnect() };
	}
	async function move(direction: number) {
		page = rulesPageIndex(page, direction);
		await tick();
		content.scrollTop = 0;
	}
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
			event.preventDefault();
			event.stopPropagation();
			void move(event.key === 'ArrowRight' ? 1 : -1);
		}
	}}
/>

<!-- Rules v3 (Figma 11932:160677, 7 x "rules popup" 1200x670): gold title, frame_1 cards on the
     blue sheet, round gold-ring arrows with PAGE n/7 between them. Values come from the contract. -->
<section class="rules-book" aria-label={t('PAYTABLE')}>
	<header class="rules-heading">
		<h2 id="rules-page-title">{t(RULES_PAGES[page])}</h2>
	</header>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="rules-page"
		class:scrollable
		class:overflowing
		use:measure
		bind:this={content}
		data-rules-page={page + 1}
		role="region"
		aria-labelledby="rules-page-title"
		tabindex="0"
	>
		{#if page === 0}
			<div class="rules-overview" use:watchOverflow>
				<article class="rules-card overview-copy">
					<div class="card-copy" use:fitCopy={String(start)}>
						{#each overview.slice(start, start + capacity) as item}<section class="overview-section">
								<h3>{t(item.title)}</h3>
								<p>{t(item.copy)}</p>
							</section>{/each}
					</div>
				</article>
				<article class="rules-card rules-stat">
					<span class="rules-caption">{t('RULES MAXIMUM WIN')}</span>
					<strong>{MAX_WIN}× {t('BET')}</strong>
				</article>
				<article class="rules-card rules-stat">
					<span class="rules-caption">{t('RULES THEORETICAL RTP')}</span>
					<strong>{RTP}</strong>
				</article>
				<div class="rules-showcase" aria-hidden="true">
					{#each SHOWCASE as name}<div class="showcase-symbol"><Symbol {name} decorative fit /></div>{/each}
				</div>
				<p class="rules-rtp">{t('RULES RTP')}</p>
			</div>
		{:else if page === 1}
			<div class="rules-grid pay-grid" use:watchOverflow>
				{#each PAYS.slice(start, start + capacity) as pays, offset}{@const i = start + offset}<article
						class="rules-card pay-card"
						data-pay-symbol={SYMBOLS[i]}
					>
						<div class="pay-icon"><Symbol name={SYMBOLS[i]} decorative fit /></div>
						<dl aria-label={t(`SYMBOL ${SYMBOLS[i]}`)}>
							{#each RULE_PAY_TIERS as [count, tier]}{@const pay = pays[tier]}<div class="pay-row">
									<dt>{count}</dt>
									<dd>{pay.toFixed(2)}×</dd>
								</div>{/each}
						</dl>
					</article>{/each}
				<article class="rules-card pay-card" data-pay-symbol="WILD">
					<div class="pay-icon"><Symbol name="WILD" decorative fit /></div>
					<div class="pay-text">
						<h3>{t('RULES WILD')}</h3>
						<p use:fitCopy={'wild'}>{t('RULES WILD COPY')}</p>
					</div>
				</article>
				<article class="rules-card pay-card" data-pay-symbol="KEY">
					<div class="pay-icon"><Symbol name="KEY" decorative fit /></div>
					<dl aria-label={t('RULES KEYS')}>
						{#each RULE_KEY_PAYS as [count, pay]}<div class="pay-row">
								<dt>{count}</dt>
								<dd>{pay.toFixed(2)}×</dd>
							</div>{/each}
					</dl>
				</article>
			</div>
			<p class="rules-note">{t('PAYS NOTE')}</p>
		{:else if page === 2 || page === 3}
			<div class="rules-grid rules-cards" class:ways-grid={page === 3} use:watchOverflow>
				{#each (page === 2 ? RULE_FEATURES : RULE_WIN_METHODS).slice(start, start + capacity) as item}<article
						class="rules-card"
					>
						<h3>{t(item.title)}</h3>
						<div
							class="card-copy"
							use:fitCopy={String(page) + start}
							role="region"
							aria-label={t(item.title)}
						>
							<p>{t(item.copy)}</p>
						</div>
					</article>{/each}
			</div>
		{:else if page === 4}
			<div class="rules-grid rules-cards" use:watchOverflow>
				{#each RULE_BUYS.slice(start, start + capacity) as mode}<article class="rules-card">
						<h3>{t(RULE_BUY_INFO[mode].title)}</h3>
						<div
							class="card-copy"
							use:fitCopy={String(page) + start}
							role="region"
							aria-label={t(mode)}
						>
							<p>{t(RULE_BUY_INFO[mode].copy)}</p>
						</div>
						<div class="buy-cost">
							<span class="rules-caption">{t('COST')}</span>
							<strong>{COSTS[mode]}× {t('BET')}{perSpin(mode) ? ` ${t('RULES PER SPIN')}` : ''}</strong>
						</div>
						<!-- R-04: every buyable mode states its own RTP, from the math contract. -->
						<div class="buy-cost buy-rtp" data-mode-rtp={mode}>
							<span class="rules-caption">{t('RTP')}</span>
							<strong>{rtpOf(mode)}</strong>
						</div>
					</article>{/each}
			</div>
		{:else if page === 5}
			<div class="rules-grid rules-cards general-cards" use:watchOverflow>
				<article class="rules-card">
					<h3>{t('INTERRUPTED ROUNDS')}</h3>
					<div
						class="card-copy general-copy"
						use:fitCopy={String(start)}
						role="region"
						aria-label={t('INTERRUPTED ROUNDS')}
					>
						<p>{t('INTERRUPTED CONTINUE')}</p>
						<p>{t('INTERRUPTED WAGERS')}</p>
					</div>
				</article>
				<article class="rules-card">
					<h3>{t('LEGAL NOTICE')}</h3>
					<div
						class="card-copy general-copy"
						use:fitCopy={String(start)}
						role="region"
						aria-label={t('LEGAL NOTICE')}
					>
						<!-- Engine's General Game Disclaimer, verbatim (approval guideline). -->
						<p>{t('GENERAL DISCLAIMER')}</p>
					</div>
				</article>
			</div>
		{:else}
			<div class="rules-controls" use:fitGuide use:watchOverflow>
				{#each controls as item}<article class="rules-card">
						<!-- Each control's own glyph (Press Play bar art) on the design's gold-ring disc. -->
						<div class="control-art" aria-hidden="true">
							{#if item.art === 'spin'}<span class="guide-disc guide-disc--spin"
									><img src={BAR.spin} alt="" /></span
								>{:else if item.art === 'auto'}<span class="guide-disc"
									><img src={BAR.auto} alt="" /></span
								>{:else if item.art === 'speed'}<span class="guide-disc"
									><img src={BAR.turbo} alt="" /></span
								>{:else if item.art === 'bet-plus'}<span class="guide-disc"
									><img class="guide-sign" src={BAR.plus} alt="" /></span
								>{:else if item.art === 'bet-minus'}<span class="guide-disc"
									><img class="guide-sign" src={BAR.minus} alt="" /></span
								>{:else if item.art === 'menu'}<span class="guide-disc"
									><img class="guide-menu" src={BAR.menu} alt="" /></span
								>{:else if item.art === 'bonus'}<span class="guide-disc guide-disc--bonus"
									><img src={BAR.bonusMark} alt="" /></span
								>{:else if item.art === 'stop'}<span class="guide-disc"
									><span class="guide-stop"></span></span
								>{:else if item.art === 'info' || item.art === 'sound' || item.art === 'music'}<span
									class="guide-disc guide-disc--icon"><OptionsIcon name={item.art} /></span
								>{:else if item.art === 'previous' || item.art === 'next'}<span class="guide-disc"
									><RulesArrow next={item.art === 'next'} /></span
								>{:else if item.art === 'close'}<span class="guide-disc guide-disc--icon"
									><Icon name="close" /></span
								>{:else if item.art === 'space'}<span class="guide-key">{t('SPACE KEY')}</span
								>{:else}<span class="guide-disc guide-disc--icon"
									><Icon
										name={item.art === 'replay'
											? 'auto'
											: item.art === 'fullscreen'
												? 'fullscreen'
												: 'settings'}
									/></span
								>{/if}
						</div>
						<h3>{t(item.title)}</h3>
						<p>{t(item.copy)}</p>
					</article>{/each}
			</div>
		{/if}
	</div>
	<nav class="rules-navigation" aria-label={t('RULES NAVIGATION')}>
		<button
			class="rules-round"
			aria-label={t('PREVIOUS PAGE')}
			disabled={page === 0}
			onclick={() => move(-1)}><RulesArrow /></button
		><span role="status">{t('PAGE')} {page + 1}/{RULES_PAGES.length}</span><button
			class="rules-round"
			aria-label={t('NEXT PAGE')}
			disabled={page === RULES_PAGES.length - 1}
			onclick={() => move(1)}><RulesArrow next /></button
		>
	</nav>
</section>

<style>
	/* Design units are the 1200x670 "rules popup" frames: content 1000x436 under a 28px title,
	   57px round arrows below. Body copy is Poppins 700 (the design's Figtree ExtraBold isn't shipped). */
	.rules-book {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
		color: #f5eddb;
	}
	.rules-heading {
		flex: none;
		display: flex;
		justify-content: center;
		padding: 0 80px 22px;
	}
	/* Gold heading gradient + outline + soft drop: the page title, card titles and big values. */
	:global(.modal-overlay .cartoon-modal.rules) .rules-heading h2,
	.rules-card h3,
	.rules-stat strong,
	.buy-cost strong {
		margin: 0;
		font-family: GatesCartoon, system-ui;
		font-weight: 400;
		text-transform: uppercase;
		background: linear-gradient(#ffed99, #ffc233 55%, #e68514);
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
		-webkit-text-fill-color: transparent;
		-webkit-text-stroke: 1.5px #140d1f;
		filter: drop-shadow(0 3px 2px rgb(0 0 0 / 0.55));
	}
	/* The rules book is a .wide modal, whose dialog h2 figma.css hides and restyles: these
	   need the modal's own specificity (Svelte's scoping class adds none). */
	:global(.modal-overlay .cartoon-modal.rules) .rules-heading h2 {
		display: block;
		font-size: 28px;
		line-height: 1.15;
		letter-spacing: 0;
	}
	.rules-card h3 {
		flex: none;
		font-size: 20px;
		line-height: 1.18;
		margin-bottom: 10px;
	}
	/* Copy size per region via --copy-size / --copy-lh; the face and colour are fixed. */
	:global(.modal-overlay .cartoon-modal.rules) .rules-page :is(p, dt, dd) {
		margin-bottom: 0;
		font:
			700 var(--copy-size, 12px) / var(--copy-lh, 1.3) GatesBar,
			GatesBody,
			sans-serif;
		background: none;
		color: #f5eddb;
		-webkit-text-fill-color: #f5eddb;
		-webkit-text-stroke: 0;
		filter: none;
		text-shadow: 0 3px 4px rgb(0 0 0 / 0.55);
	}
	.rules-page :is(p, dd) {
		margin-top: 0;
		margin-inline: 0;
	}
	.rules-caption,
	.rules-navigation span {
		font:
			700 10px/1.2 GatesBar,
			GatesBody,
			sans-serif;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: #f5eddb;
		text-shadow: 0 3px 4px rgb(0 0 0 / 0.55);
	}

	.rules-page {
		flex: 1;
		min-height: 0;
		overflow: hidden;
		overscroll-behavior: contain;
		display: flex;
		flex-direction: column;
		container-type: size;
	}

	/* A frame_1 card: the same nine-slice rim as the sheet over a darker navy fill. */
	.rules-card {
		--dialog-fill: linear-gradient(#132e74, #0a1a47);
		position: relative;
		isolation: isolate;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
		padding: 26px 26px 24px;
		text-align: center;
	}
	.rules-card::before {
		content: '';
		position: absolute;
		inset: calc(var(--dialog-rim) * 0.25);
		z-index: -1;
		border-radius: calc(var(--dialog-rim) * 0.55);
		background: var(--dialog-fill);
	}
	.rules-card::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		border-style: solid;
		border-width: var(--dialog-rim);
		border-image: var(--dialog-frame);
	}
	.card-copy {
		flex: 1;
	}
	.card-copy p + p {
		margin-top: 1em;
	}

	.rules-grid {
		flex: 1 0 auto;
		display: grid;
		gap: 20px;
		grid-auto-rows: auto;
	}
	.rules-cards {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	/* Ways to win: 3 + 2, the second row's cards wider (Figma 11932:161482). */
	.ways-grid {
		grid-template-columns: repeat(6, minmax(0, 1fr));
	}
	.ways-grid > :global(*) {
		grid-column: span 2;
	}
	.ways-grid > :global(:nth-child(n + 4)) {
		grid-column: span 3;
	}
	.general-cards {
		grid-template-columns: minmax(0, 0.74fr) minmax(0, 1fr);
	}
	.general-cards .rules-card {
		padding: 40px 34px 30px;
	}
	.general-cards h3 {
		margin-bottom: 22px;
	}
	.general-copy {
		text-align: left;
	}
	.general-copy {
		--copy-size: 13px;
		--copy-lh: 1.45;
	}

	/* Overview: copy card left; MAXIMUM WIN and RTP cards, then four symbols, right. */
	.rules-overview {
		flex: 1 0 auto;
		display: grid;
		grid-template-columns: minmax(0, 602fr) minmax(0, 370fr);
		grid-template-rows: minmax(0, 125fr) minmax(0, 125fr) minmax(0, 150fr) auto;
		gap: 20px 21px;
	}
	.overview-copy {
		grid-row: 1 / -1;
		padding: 34px 40px;
		text-align: left;
	}
	.overview-copy .card-copy {
		display: flex;
		flex-direction: column;
		justify-content: space-evenly;
		gap: 14px;
		font-size: 13px;
	}
	.overview-section {
		display: flex;
		flex-direction: column;
		justify-content: center;
		min-height: 0;
	}
	.overview-section h3 {
		font-size: 1.25em;
		margin-bottom: 4px;
	}
	.overview-section {
		--copy-size: 1em;
		--copy-lh: 1.4;
	}
	.rules-stat {
		justify-content: center;
		align-items: center;
		gap: 8px;
		padding: 20px;
	}
	.rules-stat strong {
		font-size: 28px;
		line-height: 1.15;
		white-space: nowrap;
	}
	.rules-showcase {
		display: flex;
		align-items: center;
		justify-content: space-around;
		min-height: 0;
	}
	.showcase-symbol {
		width: min(76px, 22%);
		aspect-ratio: 1;
	}
	.rules-overview .rules-rtp {
		--copy-size: 10px;
		grid-column: 2;
		text-align: center;
		opacity: 0.85;
	}

	/* Paytable: 4 x 3 cards, art left, 12+ / 10-11 / 8-9 rows right (Figma 11932:161024). */
	.pay-grid {
		flex: 1;
		min-height: 0;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		grid-auto-rows: minmax(0, 1fr);
		gap: 12px;
	}
	.pay-card {
		flex-direction: row;
		align-items: center;
		gap: 14px;
		padding: 20px 18px 20px 24px;
		text-align: left;
	}
	.pay-icon {
		flex: none;
		width: min(84px, 36%);
		aspect-ratio: 1;
	}
	.pay-card dl {
		display: grid;
		gap: 4px;
		margin: 0;
	}
	.pay-row {
		display: grid;
		grid-template-columns: minmax(44px, auto) auto;
		column-gap: 8px;
	}
	.pay-row {
		--copy-size: 14px;
	}
	.pay-row :is(dt, dd) {
		white-space: nowrap;
	}
	.pay-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
		height: 100%;
		justify-content: center;
	}
	.pay-text h3 {
		margin-bottom: 4px;
	}
	.pay-text p {
		min-height: 0;
		overflow: hidden;
	}
	.rules-page .rules-note {
		--copy-size: 11px;
		flex: none;
		margin-top: 8px;
		text-align: center;
	}

	/* Feature buy: copy, then the COST line pinned to the card foot. */
	.buy-cost {
		flex: none;
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: 10px;
		margin-top: 8px;
	}
	.buy-rtp {
		margin-top: 2px;
	}
	.buy-cost strong {
		font-size: 18px;
		line-height: 1.2;
		white-space: nowrap;
	}

	/* UI guide: tall cards, round gold-ring icon, white title, short copy (Figma 11932:162061).
	   Every control stays listed; past the design's 12 the sheet scrolls, it never clips. */
	.rules-controls {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		grid-auto-rows: minmax(196px, auto);
		gap: 24px 20px;
		box-sizing: border-box;
		align-content: start;
	}
	.rules-controls .rules-card {
		align-items: center;
		padding: 26px 14px 24px;
	}
	.rules-controls h3 {
		margin: 12px 0 8px;
		font-size: 16px;
		background: none;
		-webkit-text-fill-color: #fff;
		color: #fff;
	}
	.rules-controls {
		--copy-size: 11.5px;
	}
	.control-art {
		flex: none;
		display: grid;
		place-items: center;
		height: 57px;
	}
	.rules-page[data-rules-page='7'] {
		overflow-y: auto;
	}
	.rules-page.overflowing {
		overflow-y: auto;
		scrollbar-width: thin;
		scrollbar-color: #ffdc12 transparent;
		mask-image: linear-gradient(#000 calc(100% - 28px), transparent);
	}
	.rules-page.overflowing > :global(*) {
		margin-bottom: 28px;
	}

	/* The design's round button: dark outline, gold ring, blue face. Nav arrows and guide icons. */
	.rules-round,
	.guide-disc {
		position: relative;
		display: grid;
		place-items: center;
		box-sizing: border-box;
		width: 57px;
		height: 57px;
		min-width: 0;
		min-height: 0;
		padding: 0;
		border: 2.5px solid #071330;
		border-radius: 50%;
		background: linear-gradient(#ffd60a, #f39200);
		box-shadow: 0 2px 0 rgb(0 0 0 / 0.35);
		color: #fff;
	}
	.rules-round::before,
	.guide-disc::before {
		content: '';
		position: absolute;
		inset: 5px;
		border-radius: 50%;
		background: linear-gradient(#0b4fc4, #00268f);
		box-shadow: 0 0 0 1.5px #000a4d;
	}
	.rules-round > :global(*),
	.guide-disc > :global(*) {
		position: relative;
		filter: drop-shadow(0 2px 1px rgb(0 0 0 / 0.45));
	}
	.rules-round :global(.rules-arrow),
	.guide-disc :global(.rules-arrow) {
		width: 30px;
		height: 14px;
	}
	.rules-round:disabled {
		cursor: default;
		filter: grayscale(0.85) brightness(0.55);
		opacity: 0.75;
	}
	.guide-disc > img {
		width: 50%;
		height: 50%;
		object-fit: contain;
		filter: brightness(0) invert(1) drop-shadow(0 2px 1px rgb(0 0 0 / 0.45));
	}
	.guide-disc > img.guide-sign,
	.guide-disc > img.guide-menu {
		width: 38%;
		height: 38%;
	}
	/* SPIN is the design's solid gold disc. */
	.guide-disc--spin::before {
		display: none;
	}
	.guide-disc--spin {
		background: linear-gradient(#ffe27a, #f2a21c 60%, #c96a0a);
	}
	.guide-disc--spin > img {
		width: 64%;
		height: 64%;
		filter: drop-shadow(0 2px 1px rgb(0 0 0 / 0.3));
	}
	/* The bonus mark keeps its own colours on the bar's coral face. */
	.guide-disc--bonus::before {
		background: #e96e60;
	}
	.guide-disc--bonus > img {
		filter: none;
	}
	.guide-disc--icon :global(svg) {
		width: 26px;
		height: 26px;
		color: #fff;
		fill: #fff;
		stroke: currentColor;
	}
	.guide-disc--icon :global(.option-svg),
	.guide-disc--icon :global(svg [fill]) {
		stroke: none;
	}
	.guide-stop {
		width: 16px;
		height: 16px;
		border-radius: 3px;
		background: #fff;
	}
	.guide-key {
		display: grid;
		place-items: center;
		min-width: 64px;
		height: 32px;
		box-sizing: border-box;
		padding: 0 8px;
		border: 2px solid #fff;
		border-bottom-width: 4px;
		border-radius: 8px;
		color: #fff;
		font:
			700 11px GatesBar,
			GatesBody,
			sans-serif;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.rules-navigation {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 46px;
		padding-top: 16px;
	}
	.rules-navigation span {
		min-width: 64px;
		text-align: center;
	}

	/* Small viewports scroll whole semantic pages, never create extra sheets. */
	.rules-page.scrollable {
		display: block;
		overflow-y: auto;
		overflow-x: hidden;
		padding-bottom: 12px;
	}
	.scrollable :is(.rules-grid, .rules-overview) {
		grid-auto-rows: auto;
		grid-template-rows: none;
	}
	.scrollable .rules-card {
		min-height: 118px;
	}
	.scrollable .rules-overview {
		grid-template-rows: repeat(4, auto);
	}
	.scrollable .pay-text p {
		overflow: visible;
	}
	.scrollable .rules-showcase {
		min-height: 90px;
	}
	@container (max-width: 900px) {
		.pay-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@container (max-width: 760px) {
		.rules-controls {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@container (max-width: 540px) {
		.pay-grid,
		.rules-cards,
		.general-cards,
		.rules-overview {
			grid-template-columns: minmax(0, 1fr);
		}
		.pay-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.ways-grid > :global(*),
		.ways-grid > :global(:nth-child(n + 4)) {
			grid-column: auto;
		}
		.overview-copy,
		.rules-overview .rules-rtp {
			grid-row: auto;
			grid-column: auto;
		}
		.rules-controls {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.pay-card {
			flex-direction: column;
			gap: 6px;
			padding: 22px 16px;
			text-align: center;
		}
	}
	@media (max-width: 650px) {
		.rules-heading {
			padding: 4px 46px 12px;
		}
		:global(.modal-overlay .cartoon-modal.rules) .rules-heading h2 {
			font-size: 22px;
			text-align: center;
		}
	}
	@media (max-height: 500px) {
		.rules-heading {
			padding-bottom: 8px;
		}
		:global(.modal-overlay .cartoon-modal.rules) .rules-heading h2 {
			font-size: 20px;
		}
		.overview-copy .card-copy {
			font-size: clamp(10px, 3.2vh, 13px);
		}
		.rules-navigation {
			padding-top: 6px;
		}
		.rules-round {
			width: 40px;
			height: 40px;
		}
		.rules-round::before {
			inset: 3.5px;
		}
	}
</style>
