<script lang="ts">
	import Icon from './Icon.svelte';
	import { bookScale } from '../game/contract.ts';
	import { title, type Frame } from '../game/reducer.ts';
	let { frame }: { frame: Frame } = $props();
</script>

<div class="board">
	<div class="grid" role="group" aria-label="Crazy Zoo 6 by 9">
		{#each frame.board as symbol, p}
			{@const tile = frame.tiles[p]}
			{@const key = tile?.kind ?? symbol}
			{@const value =
				tile?.amount !== undefined
					? tile.amount / bookScale + '×'
					: key === 'wild'
						? frame.wilds[p] + '×'
						: key === 'gate'
							? (frame.gates[0] ?? 1) + '×'
							: ''}
			<div
				class="cell"
				class:glow={frame.marks.includes(p)}
				class:hot={frame.highlight.includes(p)}
				class:active={frame.active === p}
				title={title(key) + ' ' + value + ' • ' + p}
				role="img"
				aria-label={title(key) + ' ' + value}
			>
				{#key frame.board}
					<div class="art" style:--delay={(p % 9) * 9 + 'ms'}>
						{#if key === 'wild' || key === 'super' || key === 'epic'}
							<strong class:wild={key === 'wild'}>{key === 'wild' ? 'W' : key.toUpperCase()}</strong
							>
						{:else}<Icon name={key} />{/if}
					</div>
				{/key}
				{#if value}<b class:coin={key === 'coin'} class:long={value.length >= 5}>{value}</b>{/if}
			</div>
		{/each}
	</div>
	{#each [0, 1, 2, 3] as i}<i
			style={'top:' +
				(i < 2 ? '2px' : 'auto') +
				';bottom:' +
				(i >= 2 ? '2px' : 'auto') +
				';' +
				(i % 2 ? 'right' : 'left') +
				':2px'}
		></i>{/each}
</div>

<style>
	.board {
		position: relative;
		width: 100%;
		height: 100%;
		border-radius: 5%;
		padding: clamp(7px, 1.3vh, 14px);
		box-sizing: border-box;
		background: linear-gradient(120deg, #ffdf81, #b76924 23%, #f7b348 50%, #a14b1d 84%, #e69430);
		box-shadow:
			0 3px 0 #ffe38d inset,
			0 -4px 0 #92441e inset,
			0 0 0 3px #552914,
			0 6px 0 3px #432311,
			0 18px 34px #001c1bd9;
	}
	.grid {
		width: 100%;
		height: 100%;
		background: #062322;
		border-radius: 3%;
		box-shadow:
			0 0 0 3px #693216,
			0 0 0 5px #ffe18f;
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		grid-template-rows: repeat(9, 1fr);
		grid-auto-flow: column;
		overflow: hidden;
		gap: 2px;
		box-sizing: border-box;
		padding: 3px;
	}
	.cell {
		min-width: 0;
		min-height: 0;
		display: grid;
		place-items: center;
		position: relative;
		container-type: size;
		border-radius: 13%;
		background: linear-gradient(160deg, #245350, #0d3939);
		box-shadow:
			0 2px 0 #b6ffe312 inset,
			0 -3px 0 #04151955 inset;
	}
	.cell:nth-child(even) {
		background: linear-gradient(150deg, #1d4947, #103333);
	}
	.art {
		position: absolute;
		inset: 4%;
		display: grid;
		place-items: center;
		animation: drop 0.26s var(--delay) backwards;
	}
	.art :global(svg) {
		position: absolute;
		inset: 0;
	}
	.cell.glow {
		background: #62632b;
		box-shadow: inset 0 0 0 2px #ffc844;
	}
	.cell.hot,
	.cell.active {
		background: #ad6f1e;
		box-shadow:
			inset 0 0 0 3px #fff596,
			0 0 14px #ffae29;
		z-index: 1;
	}
	.hot .art,
	.active .art {
		animation: pop 0.4s ease both;
	}
	b {
		position: absolute;
		bottom: 2%;
		right: 2%;
		border-radius: 6px;
		padding: 1px 3px;
		color: #ffef77;
		background: #09201e;
		font-size: 26cqmin;
		line-height: 1.04;
	}
	b.coin {
		inset: auto;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		background: transparent;
		color: #6b300c;
		text-shadow: 0 1px #fff891;
		font-size: 29cqmin;
	}
	b.long,
	b.coin.long {
		font-size: 20cqmin;
	}
	strong {
		color: #ffdc76;
		font-size: 25cqmin;
		text-shadow: 1px 2px #6b270c;
	}
	strong.wild {
		font-size: 78cqmin;
		line-height: 1;
		color: #ffe660;
	}
	i {
		position: absolute;
		width: 2%;
		aspect-ratio: 1;
		border-radius: 50%;
		background: radial-gradient(circle at 30% 22%, #ffffc6, #fbb526 40%, #713010 80%);
		box-shadow: 0 1px 1px #5d300e;
	}
	@keyframes drop {
		from {
			transform: translateY(-65%);
			opacity: 0.2;
		}
		to {
			transform: none;
		}
	}
	@keyframes pop {
		50% {
			transform: scale(1.17);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.cell .art {
			animation: none;
		}
	}
</style>
