<script lang="ts">
	import { backdropIn, backdropOut, panelIn, panelOut } from '../game/dialogMotion';
	import { onMount } from 'svelte';
	import ButtonLabel from './ButtonLabel.svelte';
	import FitNumber from './FitNumber.svelte';
	import { installModalFocus } from '../game/modalFocus';
	import { fitReplaySummary } from '../game/replayLayout';
	import { t } from '../i18n';
	let {
		mode,
		bet,
		cost,
		costMultiplier,
		payoutMultiplier,
		win,
		played = false,
		ready,
		play,
	}: {
		mode: string;
		bet: string;
		cost: string;
		costMultiplier: string;
		payoutMultiplier: string;
		win: string;
		played?: boolean;
		ready: boolean;
		play: () => void;
	} = $props();
	let width = $state(1200),
		height = $state(680),
		overlay: HTMLDivElement;
	const fit = $derived(fitReplaySummary(width, height));
	onMount(() => installModalFocus(overlay, { close: () => {}, locked: true }));
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />
<div
	class="replay-shell"
	bind:this={overlay}
	role="dialog"
	aria-modal="true"
	aria-label={t('REPLAY')}
	tabindex="-1"
	data-pixi-overlay
	in:backdropIn
	out:backdropOut
>
	<section
		in:panelIn
		out:panelOut
		class="replay-summary"
		class:portrait={fit.portrait}
		class:compact={fit.compact}
		class:tiny={fit.compact && fit.scale < 0.65}
		style={`width:${fit.width}px;height:${fit.height}px;zoom:${fit.scale}`}
	>
		<div class="dialog-frame" aria-hidden="true"></div>
		<header>
			<span class="replay-brand">{t('THE GATES')}</span>
			<h2>{t('BET REPLAY')}</h2>
		</header>
		<!-- Stake's Bet Replay card (R-15): Mode, Base Bet, Cost Multiplier, Total Bet Cost,
		     Payout Multiplier, Total Win. No event / game / version ids. -->
		<dl class="replay-meta">
			<div>
				<dt>{t('MODE')}</dt>
				<dd>{mode}</dd>
			</div>
		</dl>
		<dl class="replay-stats">
			<div>
				<dt>{t('BASE BET')}</dt>
				<dd><FitNumber text={bet} /></dd>
			</div>
			<div>
				<dt>{t('COST MULTIPLIER')}</dt>
				<dd><FitNumber text={costMultiplier} /></dd>
			</div>
			<div>
				<dt>{t('TOTAL COST')}</dt>
				<dd><FitNumber text={cost} /></dd>
			</div>
			<div>
				<dt>{t('PAYOUT MULTIPLIER')}</dt>
				<dd><FitNumber text={payoutMultiplier} /></dd>
				<small>{t('REPLAY BASE UNIT')}</small>
			</div>
			<div class="replay-win">
				<dt>{t('TOTAL WIN')}</dt>
				<dd><FitNumber text={win} /></dd>
				<small>{t('REPLAY RESULT')}</small>
			</div>
		</dl>
		<button class="gold-button" disabled={!ready} onclick={play}
			><ButtonLabel text={t(played ? 'PLAY AGAIN' : 'START REPLAY')} /></button
		>
		<p class="replay-notice">{t('REPLAY DISCLAIMER')}</p>
	</section>
</div>

<style>
	.replay-shell {
		position: fixed;
		inset: 0;
		z-index: 95;
		display: grid;
		place-items: center;
		background: rgb(2 16 38 / 66%);
		padding: 12px;
		color: #fff;
	}
	.replay-summary {
		box-sizing: border-box;
		flex: none;
		display: flex;
		flex-direction: column;
		gap: 12px;
		/* Dialog frame v2 (Figma 11865:23631): the shared rim + fill from figma.css. */
		position: relative;
		isolation: isolate;
		padding: 30px 34px 26px;
		filter: drop-shadow(0 12px 24px #0008);
		text-align: center;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
	}
	.replay-brand {
		font-family: GatesCartoon, sans-serif;
		color: #fff4be;
		font-size: 20px;
	}
	h2 {
		margin: 0;
		font-family: GatesCartoon, sans-serif;
		font-size: 32px;
		line-height: 1;
		color: #ffdc16;
		text-shadow: 0 3px #021d42;
	}
	dl,
	dd {
		margin: 0;
		min-width: 0;
	}
	.replay-meta {
		display: grid;
		grid-template-columns: 1fr;
		gap: 12px;
		text-align: start;
	}
	.replay-meta > div {
		min-width: 0;
	}
	dt {
		font:
			700 12px/1.25 system-ui,
			sans-serif;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: #c4daf3;
	}
	.replay-meta dd {
		font:
			700 17px/1.2 GatesCartoon,
			sans-serif;
		margin-top: 5px;
		overflow-wrap: anywhere;
	}
	.replay-stats {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		grid-template-rows: repeat(2, minmax(0, 1fr));
		gap: 10px;
		flex: 1;
		min-height: 0;
	}
	.replay-stats > div {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 6px;
		min-width: 0;
		padding: 8px 12px;
		border: 1px solid #2c619b;
		border-radius: 12px;
		background: #031a36b3;
	}
	.replay-stats dd {
		font:
			28px/1.1 GatesCartoon,
			sans-serif;
	}
	.replay-stats small {
		font:
			600 11px/1.25 system-ui,
			sans-serif;
		color: #bbd0e7;
	}
	.replay-stats .replay-win {
		grid-column: span 2;
		border-color: #e9b83e;
		background: linear-gradient(135deg, #124d7d, #102c54);
	}
	.replay-win dd {
		color: #ffdf49;
	}
	.replay-summary > button {
		align-self: center;
		width: 72%;
		min-height: 48px;
		margin: 0;
		flex-shrink: 0;
	}
	.replay-notice {
		margin: 0;
		color: #bbd0e7;
		font:
			11px/1.3 system-ui,
			sans-serif;
	}
	.portrait {
		padding: 24px 18px 20px;
		gap: 14px;
	}
	.portrait header {
		flex-direction: column;
		gap: 7px;
	}
	.portrait h2 {
		font-size: 30px;
	}
	.portrait .replay-brand {
		font-size: 17px;
	}
	.portrait .replay-meta {
		gap: 10px;
	}
	.portrait .replay-meta dd {
		font-size: 16px;
	}
	.portrait .replay-stats > div {
		padding: 8px;
	}
	.portrait .replay-stats dd {
		font-size: 25px;
	}
	.portrait > button {
		width: 88%;
	}
	.compact {
		padding: 16px 20px;
		gap: 10px;
	}
	.compact h2 {
		font-size: 28px;
	}
	.compact .replay-meta dd {
		font-size: 16px;
	}
	.compact .replay-stats {
		grid-template-columns: repeat(5, minmax(0, 1fr));
		grid-template-rows: minmax(0, 1fr);
		gap: 8px;
	}
	.compact .replay-stats .replay-win {
		grid-column: auto;
	}
	.compact .replay-stats > div {
		padding: 8px;
		gap: 5px;
	}
	.compact .replay-stats dd {
		font-size: 25px;
	}
	.compact .replay-stats dt {
		font-size: 10px;
	}
	.compact .replay-stats small {
		font-size: 10px;
	}
	.compact > button {
		min-height: 44px;
		width: 60%;
	}
	/* Popout S renders this card at ~0.5: labels in design px roughly double so they stay ~8px on
	   screen (were 4.8px, review 2026-12-17). Long labels wrap to two lines. */
	.tiny {
		gap: 8px;
	}
	.tiny .replay-meta dt,
	.tiny .replay-stats dt {
		font-size: 17px;
		line-height: 1.1;
	}
	.tiny .replay-stats dt {
		white-space: normal;
		text-align: center;
	}
	.tiny .replay-stats small {
		font-size: 15px;
		line-height: 1.1;
	}
	.tiny .replay-notice {
		font-size: 16px;
	}
	.tiny > button {
		min-height: 52px;
		font-size: 22px;
	}
</style>
