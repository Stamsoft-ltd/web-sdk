<script lang="ts">
	import { stateBet, stateConfig } from 'state-shared';
	import { selectedSpeed, type Speed } from '../game/uiPolicy';
	import { speedChanged } from '../game/playback.svelte';
	import { autoplaySettings } from '../game/autoplaySettings.svelte';
	import { t } from '../i18n';
	import { AUTOPLAY_COUNTS, autoplayCountAt, validAutoplayCount } from '../game/autoplayCounts';
	import ButtonLabel from './ButtonLabel.svelte';
	import { AUTOPLAY_LIMITS, autoplayLimitAt, autoplayLimitLabel } from '../game/autoplayLimits';
	const LIMIT_ROWS = [
		{ title: 'LOSS LIMIT', field: 'lossLimit' },
		{ title: 'SINGLE WIN LIMIT', field: 'singleWinLimit' },
	] as const;
	const limitIndex = (field: (typeof LIMIT_ROWS)[number]['field']) =>
		AUTOPLAY_LIMITS.indexOf(autoplaySettings[field] as (typeof AUTOPLAY_LIMITS)[number]);
	function stepLimit(field: (typeof LIMIT_ROWS)[number]['field'], direction: number) {
		const index = limitIndex(field);
		autoplaySettings[field] = autoplayLimitAt((index < 0 ? AUTOPLAY_LIMITS.length - 1 : index) + direction);
	}
	let {
		count = $bindable(100),
		start,
		preview = false,
	}: {
		count?: number;
		start: () => void;
		preview?: boolean;
	} = $props();
	const countIndex = $derived(AUTOPLAY_COUNTS.indexOf(count));
	function stepCount(direction: number) {
		count = autoplayCountAt(Math.max(0, countIndex) + direction);
	}
	const speed = $derived(selectedSpeed(stateBet, stateConfig.jurisdiction));
	function toggleSpeed(next: Speed) {
		if (
			stateConfig.jurisdiction.disabledTurbo ||
			(next === 'turbo' && stateConfig.jurisdiction.disabledSuperTurbo)
		)
			return;
		const previous = speed;
		const selected = speed === next ? 'normal' : next;
		stateBet.isTurbo = selected === 'fast';
		stateBet.isSuperTurbo = selected === 'turbo';
		speedChanged(previous);
	}
</script>

<div class="autoplay-controls">
	<div class="autoplay-switches">
		{#if !stateConfig.jurisdiction.disabledTurbo}<label
				><span>{t('FAST SPIN')}</span><input
					type="checkbox"
					checked={speed === 'fast'}
					onchange={() => toggleSpeed('fast')}
				/></label
			>{/if}
		{#if !stateConfig.jurisdiction.disabledTurbo && !stateConfig.jurisdiction.disabledSuperTurbo}<label
				><span>{t('INSTANT SPIN')}</span><input
					type="checkbox"
					checked={speed === 'turbo'}
					onchange={() => toggleSpeed('turbo')}
				/></label
			>{/if}
		<label
			><span>{t('AUTOPLAY BONUS')}</span><input
				type="checkbox"
				bind:checked={autoplaySettings.continueOnBonus}
				aria-describedby="autoplay-bonus-note"
			/></label
		>
	</div>
	<p id="autoplay-bonus-note" class="autoplay-policy">
		{t(autoplaySettings.continueOnBonus ? 'AUTO BONUS CONTINUE' : 'AUTO BONUS STOP')}
	</p>
	<div class="autoplay-count-picker" role="group" aria-label={t('ROUND COUNT')}>
		<span class="autoplay-count-title">{t('ROUND COUNT')}</span>
		<div class="autoplay-count-stepper">
			<button
				type="button"
				class="autoplay-count-button"
				aria-label={`${t('ROUND COUNT')} −`}
				disabled={countIndex <= 0}
				onclick={() => stepCount(-1)}
			>
				<img class="chevron-down" draggable="false" src="./assets/the-gates/buy/bet-chevron.svg" alt="" />
			</button>
			<output aria-live="polite" aria-atomic="true">{count}</output>
			<button
				type="button"
				class="autoplay-count-button"
				aria-label={`${t('ROUND COUNT')} +`}
				disabled={countIndex >= AUTOPLAY_COUNTS.length - 1}
				onclick={() => stepCount(1)}
			>
				<img draggable="false" src="./assets/the-gates/buy/bet-chevron.svg" alt="" />
			</button>
		</div>
	</div>
	<!-- Stop limits, multiples of the per-spin cost; ∞ = no limit. Enforced by the shared auto-bet machine. -->
	<div class="autoplay-limits" role="group" aria-label={t('STOP LIMITS')}>
		{#each LIMIT_ROWS as row}{@const index = limitIndex(row.field)}<div class="autoplay-limit">
				<span>{t(row.title)}</span>
				<div class="autoplay-count-stepper autoplay-limit-stepper">
					<button
						type="button"
						class="autoplay-count-button"
						aria-label={`${t(row.title)} −`}
						disabled={index === 0}
						onclick={() => stepLimit(row.field, -1)}
					>
						<img class="chevron-down" draggable="false" src="./assets/the-gates/buy/bet-chevron.svg" alt="" />
					</button>
					<output
						aria-live="polite"
						aria-atomic="true"
						aria-label={Number.isFinite(autoplaySettings[row.field]) ? undefined : t('NO LIMIT')}
						>{autoplayLimitLabel(autoplaySettings[row.field])}</output
					>
					<button
						type="button"
						class="autoplay-count-button"
						aria-label={`${t(row.title)} +`}
						disabled={index === AUTOPLAY_LIMITS.length - 1}
						onclick={() => stepLimit(row.field, 1)}
					>
						<img draggable="false" src="./assets/the-gates/buy/bet-chevron.svg" alt="" />
					</button>
				</div>
			</div>{/each}
	</div>
	<button
		class="gold-button autoplay-start"
		disabled={preview || !validAutoplayCount(count) || stateConfig.jurisdiction.disabledAutoplay}
		onclick={start}><ButtonLabel text={t('START AUTOPLAY')} /></button
	>
</div>
