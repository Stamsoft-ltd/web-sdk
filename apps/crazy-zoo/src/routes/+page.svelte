<script lang="ts">
	import { onMount, tick } from 'svelte';
	import * as api from 'rgs-requests';
	import Board from '../components/Board.svelte';
	import Art from '../components/Art.svelte';
	import Icon from '../components/Icon.svelte';
	import Control from '../components/ControlsIcon.svelte';
	import Mascot from '../components/Mascot.svelte';
	import {
		modes,
		costs,
		names,
		bookScale,
		paytable,
		bands,
		rtp,
		maxWin,
		type Mode,
		type Round,
	} from '../game/contract.ts';
	import { assets } from '$app/paths';
	import { playRound } from '../game/playback.ts';
	import { initial, restore, title } from '../game/reducer.ts';
	import { connect, demoRound, fixtures, winMicro, MICRO, studio } from '../game/session.ts';
	import './game.css';

	type Connection = Awaited<ReturnType<typeof connect>>;
	const icons = {
		base: 'paw',
		boost: 'boost',
		scatter: 'gate',
		gemfall: 'gem',
		stoneheart: 'heart',
		mystery: 'mystery',
	};
	const symbols = Object.keys(paytable) as (keyof typeof paytable)[];
	// Decorative landing board, independent of any outcome or wallet.
	const idle = initial(
		Array.from({ length: 54 }, (_, i) => symbols[(i * 3 + Math.floor(i / 9) * 2) % symbols.length]),
	);
	let client = $state.raw<Connection>();
	let session = $derived(client?.session);
	let balance = $state<number | null>(null);
	let amount = $state(MICRO);
	let mode = $state<Mode>('base');
	let scenario = $state(0);
	let frame = $state.raw({ ...idle, message: 'Match 5 or more symbols' });
	let round = $state.raw<Round>();
	let pending = $state.raw<Round | null>(null);
	let phase = $state<'loading' | 'ready' | 'playing' | 'settling' | 'error'>('loading');
	let error = $state('');
	let fast = $state(false);
	let skip = false;
	const controller = new AbortController();
	let dialog: HTMLDialogElement;
	let panel = $state<'info' | 'inspect' | 'confirm' | 'modes'>('info');
	let cursor = $state(0);
	let preview = $state.raw<Round>();
	let inspected = $derived(preview ? restore(preview.events, cursor + 1) : null);
	let replay = $derived(session?.kind === 'replay');
	const modeLabel = (m: Mode) => (session?.social && m === 'mystery' ? 'Mystery Play' : names[m]);
	let demo = $derived(!studio && session?.kind === 'demo');
	let locked = $derived(phase !== 'ready' || !!pending || replay);
	let stake = $derived(pending?.amount ?? amount);
	let cost = $derived(stake * costs[mode]);
	let insufficient = $derived(!pending && balance !== null && cost > balance);
	let canSkip = $derived(phase === 'playing' && session?.skip);
	let status = $derived(
		phase === 'loading'
			? 'Connecting…'
			: phase === 'settling'
				? 'Finishing round…'
				: pending && phase === 'ready' && !round
					? replay
						? 'Replay ready'
						: 'Resume round'
					: frame.message,
	);
	const format = (value: number) =>
		(value / MICRO).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
	const coins = (value: number) =>
		format(value) + (session?.currency ? ' ' + session.currency : '');
	const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

	function fail(err: unknown) {
		error = err instanceof Error ? err.message : 'Round unavailable';
		phase = 'error';
	}
	onMount(() => {
		connect(new URLSearchParams(location.search), api)
			.then((result) => {
				if (controller.signal.aborted) return;
				client = result;
				const s = result.session;
				balance = s.balance;
				amount = s.amount;
				pending = s.pending;
				mode = pending?.mode ?? s.available[0];
				phase = 'ready';
			})
			.catch(fail);
		return () => {
			controller.abort();
			skip = true;
		};
	});
	function choose(m: Mode, index = 0) {
		if (locked) return;
		mode = m;
		scenario = index;
		round = undefined;
		frame = {
			...idle,
			message: m === 'base' ? 'Match 5 or more symbols' : modeLabel(m) + '  •  ' + costs[m] + '×',
		};
	}
	function step(delta: number) {
		if (!session || locked) return;
		amount = session.levels[session.levels.indexOf(amount) + delta] ?? amount;
	}
	function show(target: typeof panel, upcoming = false) {
		panel = target;
		if (target === 'inspect') {
			preview = (upcoming ? undefined : round) ?? demoRound(mode, amount, scenario);
			cursor = !upcoming && round ? round.events.length - 1 : 1;
		}
		dialog.showModal();
	}
	function spin() {
		if (canSkip) {
			skip = true;
			return;
		}
		if (phase !== 'ready' || insufficient) return;
		if (!pending && !demo && costs[mode] > 1) {
			show('confirm');
			return;
		}
		void run();
	}
	async function run() {
		if (phase !== 'ready' || !client || !session) return;
		phase = 'playing';
		skip = false;

		try {
			const next = pending ?? (await client.play(mode, amount, scenario));
			if (controller.signal.aborted) return;
			round = next;
			balance = session.balance;
			await playRound(client, next, {
				signal: controller.signal,
				fast: () => fast,
				skip: () => skip,
				render: (value, _event, ms) => {
					frame = value;
					if (ms) return wait(ms);
				},
				settling: () => {
					phase = 'settling';
				},
			});
			if (controller.signal.aborted) return;
			balance = session.balance;
			if (!replay) pending = null;
			if (demo) scenario = (scenario + 1) % fixtures[mode].length;
			if (session.kind === 'live' && (costs[mode] > 2 || !session.available.includes(mode)))
				mode = session.available[0];
			phase = 'ready';
		} catch (err) {
			fail(err);
		}
	}
	async function playExample() {
		dialog.close();
		await tick();
		void run();
	}
</script>

<Art />
<main style:--jungle={'url(' + assets + '/jungle.svg)'}>
	<div class="tools">
		{#if demo}
			<button
				class="demo"
				onclick={() => show('inspect')}
				disabled={phase !== 'ready'}
				title="Inspect math events"
				><span class="dot"></span>Demo <span class="code"><Control name="code" /></span></button
			>
		{:else if replay}<span class="demo">Replay</span>{/if}
		<div class="spacer"></div>
		<button
			class="circle"
			aria-label="Fast playback"
			title="Fast playback"
			disabled={!session?.fast}
			aria-pressed={fast}
			onclick={() => (fast = !fast)}><Control name="fast" /></button
		>
		<button class="circle" aria-label="Game rules" title="Game rules" onclick={() => show('info')}
			><Control name="info" /></button
		>
	</div>
	<div class="stage">
		<aside class="brand">
			<h1><span>Crazy</span><span>Zoo</span></h1>
			<div class="mascot"><Mascot /></div>
		</aside>
		<section class="center">
			<div class="status" aria-live="polite">{status}</div>
			<div class="playfield"><Board {frame} /></div>
			<div class="track">
				{#if frame.tier && phase === 'playing'}<span
						>{title(frame.tier)} • {frame.remaining} left</span
					>{/if}
				{#if frame.gates.length}
					{#each frame.gates as gate}<span class="gate"><Icon name="gate" />{gate}×</span>{/each}
				{:else if !frame.tier || phase === 'ready'}<span
						>{frame.marks.length ? frame.marks.length + ' marked' : '6 × 9  •  Clusters'}</span
					>{/if}
			</div>
		</section>
		<aside class="selector">
			<h2>{replay ? 'Replay mode' : 'Game mode'}</h2>
			{@render modeList()}
			{#if demo}<button class="example" onclick={() => show('inspect', true)} disabled={locked}
					>Next: {fixtures[mode][scenario].label} <span>›</span></button
				>{/if}
		</aside>
	</div>
	<div class="mobileSummary">
		{#if balance !== null}<span>Balance {coins(balance)}</span>{/if}
		<span>Cost {coins(cost)}</span>
	</div>
	<footer>
		<button
			class="mobileMode"
			aria-label="Game mode"
			disabled={locked}
			onclick={() => show('modes')}
			><Icon name={icons[mode]} /><span>{modeLabel(mode)}</span></button
		>
		<div class="field context">
			{#if balance !== null}<small>Balance</small><strong>{coins(balance)}</strong>
			{:else}<small>Mode</small><strong>{modeLabel(mode)}</strong>{/if}
		</div>
		<div class="bet">
			<button
				class="circle"
				aria-label="Decrease amount"
				disabled={locked || amount === session?.levels[0]}
				onclick={() => step(-1)}><Control name="minus" /></button
			>
			<div class="field">
				<small>{session?.social ? 'Play' : 'Base bet'}</small><strong>{format(stake)}</strong>
			</div>
			<button
				class="circle"
				aria-label="Increase amount"
				disabled={locked || amount === session?.levels.at(-1)}
				onclick={() => step(1)}><Control name="plus" /></button
			>
		</div>
		<div class="field cost"><small>Cost</small><strong>{format(cost)}</strong></div>
		<div class="field win">
			<small>Win</small><strong>{round ? format(winMicro(round, frame.total)) : '0.00'}</strong>
		</div>
		<button
			class="spin"
			aria-label={canSkip ? 'Skip' : replay ? 'Play replay' : pending ? 'Resume round' : 'Spin'}
			disabled={(!canSkip && phase !== 'ready') || insufficient}
			onclick={spin}><Control name={canSkip ? 'stop' : 'spin'} /></button
		>
	</footer>
	{#if insufficient}<div class="warning">Insufficient balance</div>{/if}
	{#if error}<section class="error" role="alert">
			<h2>Round unavailable</h2>
			<p>{error}</p>
			<button class="cta" onclick={() => location.reload()}>Reconnect</button>
		</section>{/if}
</main>

{#snippet modeList()}
	<div class="modes">
		{#each modes as m}
			<button
				class="option"
				aria-pressed={mode === m}
				disabled={locked || !session?.available.includes(m)}
				onclick={() => {
					choose(m);
					dialog.close();
				}}
			>
				<span class="mini"><Icon name={icons[m]} /></span>{modeLabel(m)}<b>{costs[m]}×</b>
			</button>
		{/each}
	</div>
{/snippet}

<dialog bind:this={dialog} class:inspect={panel === 'inspect'}>
	<button class="circle close" aria-label="Close" onclick={() => dialog.close()}
		><Control name="close" /></button
	>
	{#if panel === 'modes'}
		<h2>Game mode</h2>
		{@render modeList()}
	{:else if panel === 'confirm'}
		<h2>{modeLabel(mode)}</h2>
		<p>Play one round for {coins(cost)} ({costs[mode]}×)?</p>
		<button
			class="cta"
			onclick={() => {
				dialog.close();
				void run();
			}}>Confirm</button
		>
	{:else if !studio && panel === 'inspect' && preview && inspected}
		<h2>Book inspector</h2>
		<p>Scripted examples from Crazy Zoo math. Not weighted play.</p>
		<div class="examples">
			{#each fixtures[mode] as fixture, i}
				<button
					aria-pressed={preview.id === String(fixture.id)}
					onclick={() => {
						choose(mode, i);
						preview = demoRound(mode, amount, i);
						cursor = 1;
					}}>{fixture.label}</button
				>
			{/each}
		</div>
		<div class="inspectBody">
			<div class="miniBoard"><Board frame={inspected} /></div>
			<div class="details">
				<b>{modeLabel(mode)} #{preview.id} • {preview.events[cursor].type}</b>
				<p>{inspected.message} • {inspected.total / bookScale}×</p>
				<pre>{JSON.stringify(preview.events[cursor], null, 2)}</pre>
			</div>
		</div>
		<label
			>Event {cursor + 1} / {preview.events.length}<input
				aria-label="Event"
				type="range"
				min="0"
				max={preview.events.length - 1}
				bind:value={cursor}
			/></label
		>
		<button
			class="cta"
			onclick={() => {
				scenario = fixtures[mode].findIndex((f) => String(f.id) === preview?.id);
				void playExample();
			}}>Play this book</button
		>
	{:else}
		<h2>Crazy Zoo</h2>
		<p>
			Match 5+ symbols horizontally or vertically. Winning clusters tumble and mark tiles. Gorilla
			reveals coins and animals on marked tiles. Gates multiply the final collection.
		</p>
		<p>
			Three gates start six free spins with sticky wilds. New wilds add two spins. Stoneheart and
			Epic keep marks after collections. Parrot adds 1–3 spins.
		</p>
		<p>
			Scatter Spins guarantees a collection. Bonus Boost doubles the tier entry chance. Mystery
			selects Gemfall (10%), Stoneheart (80%) or Epic (10%).
		</p>
		<h3>Cluster awards • × base play</h3>
		<table>
			<thead
				><tr
					><th></th>{#each bands as n}<th>{n}+</th>{/each}</tr
				></thead
			>
			<tbody
				>{#each Object.entries(paytable) as [key, awards]}<tr
						><th title={title(key)}><Icon name={key} /></th>{#each awards as a}<td
								>{a / bookScale}</td
							>{/each}</tr
					>{/each}</tbody
			>
		</table>
		<p>
			Target RTP {(rtp * 100).toFixed(2)}% • Maximum {maxWin.toLocaleString('en-US')}× base play.
		</p>
		<p>Malfunction voids all pays and plays.</p>
	{/if}
</dialog>
