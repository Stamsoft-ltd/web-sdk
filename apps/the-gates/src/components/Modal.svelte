<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import { t } from '../i18n';
	import { installModalFocus } from '../game/modalFocus';
	import { backdropIn, backdropOut, panelIn, panelOut } from '../game/dialogMotion';
	let {
		title,
		close,
		children,
		locked = false,
		wide = false,
		presentation = false,
		scrollable = false,
		rules = false,
		compact = false,
		framed = false,
		autoplay = false,
		fitted,
	}: {
		title: string;
		close: () => void;
		children: Snippet;
		locked?: boolean;
		wide?: boolean;
		presentation?: boolean;
		scrollable?: boolean;
		rules?: boolean;
		compact?: boolean;
		framed?: boolean;
		autoplay?: boolean;
		fitted?: { width: number; height: number; scale: number; columns: number };
	} = $props();
	let overlay: HTMLDivElement;
	onMount(() => installModalFocus(overlay, { close, locked }));
</script>

<div
	class="modal-overlay"
	bind:this={overlay}
	role="dialog"
	aria-modal="true"
	aria-label={title}
	tabindex="-1"
	data-pixi-overlay
	in:backdropIn
	out:backdropOut
>
	{#if !locked && !rules}<button
			class="modal-screen-close icon-button"
			aria-label={t('CLOSE')}
			onclick={close}><Icon name="close" /></button
		>{/if}
	<div
		in:panelIn
		out:panelOut
		class="cartoon-modal"
		class:asset-confirm={framed}
		class:autoplay-sheet={autoplay}
		class:rules
		class:long-content={scrollable}
		class:wide
		class:presentation
		class:compact-confirm={compact}
		class:fit-wide={!!fitted}
		style={fitted
			? `width:${fitted.width * fitted.scale}px;height:${fitted.height * fitted.scale}px;--buy-columns:${fitted.columns}`
			: undefined}
	>
		<div
			class="modal-content"
			class:fitted={!!fitted}
			style={fitted
				? `width:${fitted.width}px;height:${fitted.height}px;zoom:${fitted.scale}`
				: undefined}
		>
			<!-- Frame v2 draws the rim with ::before/::after; the old 2896x2172 frame PNG was hidden
			     in every dialog but still downloaded (1.1 MB), so it is no longer referenced. -->
			<div class="modal-frame" aria-hidden="true"></div>
			<div class="modal-head"><h2>{title}</h2></div>
			<!-- The rules book's close sits inside its sheet, top right (Figma 11932:160834). -->
			{#if !locked && rules}<button class="rules-close" aria-label={t('CLOSE')} onclick={close}
					><Icon name="close" /></button
				>{/if}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="modal-body"
				tabindex={scrollable ? 0 : undefined}
				role={scrollable ? 'region' : undefined}
				aria-label={scrollable ? title : undefined}
			>
				{@render children()}
			</div>
		</div>
	</div>
</div>

<style>
	.modal-content {
		display: contents;
	}
	.modal-content.fitted {
		display: flex;
		flex-direction: column;
		padding: 12px;
	}
</style>
