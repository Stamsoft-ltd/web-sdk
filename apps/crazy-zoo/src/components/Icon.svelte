<script lang="ts">
	let { name }: { name: string } = $props();
	const faces: Record<string, string> = {
		gorilla: '🦍',
		parrot: '🦜',
		snake: '🐍',
		kangaroo: '🦘',
		giraffe: '🦒',
		chameleon: '🦎',
		hedgehog: '🦔',
		lion: '🦁',
		monkey: '🐵',
		elephant: '🐘',
	};
</script>

<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
	{#if faces[name]}<text x="32" y="51" text-anchor="middle" font-size="52">{faces[name]}</text>
	{:else}<use href={'#' + name} fill="url(#gold)" />{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
		filter: drop-shadow(0 2px 1px #05181388);
	}
</style>
