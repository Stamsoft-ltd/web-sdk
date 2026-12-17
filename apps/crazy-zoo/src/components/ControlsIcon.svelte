<script lang="ts">
	let { name }: { name: string } = $props();
</script>

<svg
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2.2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === 'spin'}<path
			d="M4 10a8.3 8.3 0 0 1 14.8-3.1L21 10m0-6v6h-6M20 14a8.3 8.3 0 0 1-14.8 3.1L3 14m0 6v-6h6"
			stroke-width="2.8"
		/>
	{:else if name === 'fast'}<path d="M4 5l7 7-7 7m9-14 7 7-7 7" stroke-width="3" />
	{:else if name === 'stop'}<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" />
	{:else if name === 'info'}<circle cx="12" cy="12" r="9" /><path d="M12 12v5m0-10v.4" />
	{:else if name === 'close'}<path d="M5 5l14 14M19 5L5 19" />
	{:else if name === 'code'}<path d="M7 6l-5 6 5 6M17 6l5 6-5 6M14 4l-4 16" />
	{:else if name === 'menu'}<path d="M3 5h18M3 12h18M3 19h18" />
	{:else if name === 'plus'}<path d="M4 12h16M12 4v16" />
	{:else if name === 'minus'}<path d="M4 12h16" />
	{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
