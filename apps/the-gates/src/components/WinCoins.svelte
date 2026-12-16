<script lang="ts">
	import { visualRect } from '../game/visualRect';
	import { runtime } from '../game/playback.svelte';
	import { Container, Sprite } from 'pixi.js';
	import { loadAssetImage } from '../game/imageAssets';
	import { useGpu } from '../game/gpuContext';
	import { winCoinFountain, WIN_COIN_ORIGIN_Y, hornBells } from '../game/winCoins';
	import { winCoinSize } from '../game/visualRandom';
	let {
		tier,
		reduced = false,
		origin,
	}: { tier: number; reduced?: boolean; origin?: HTMLElement } = $props();
	const gpu = useGpu();
	let marker = $state<HTMLDivElement>();
	$effect(() => {
		const engine = gpu.engine,
			source = origin,
			element = marker,
			level = tier;
		if (!engine || !element || reduced) return;
		let dead = false,
			remove = () => {},
			width = 0,
			height = 0,
			originX = 0,
			originY = 0;
		const layout = () => {
			width = engine.app.screen.width;
			height = engine.app.screen.height;
			const canvas = engine.origin,
				art = source ? visualRect(source) : undefined;
			originX = art ? art.left - canvas.left + art.width / 2 : width / 2;
			originY = art ? art.top - canvas.top + art.height * WIN_COIN_ORIGIN_Y : height / 2;
			element.dataset.originX = String(originX);
			element.dataset.originY = String(originY);
		};
		const observer = new ResizeObserver(() => {
			layout();
			engine.invalidate();
		});
		observer.observe(element);
		if (source) observer.observe(source);
		void loadAssetImage('./assets/the-gates/win-coins/coin.png')
			.then((image) => {
				if (dead) return;
				const root = new Container(),
					texture = engine.texture(image),
					{ max, frequency, burst } = winCoinFountain(level),
					gravity = 520;
				const pool = Array.from({ length: max }, () => {
					const sprite = new Sprite(texture);
					sprite.anchor.set(0.5);
					sprite.visible = false;
					root.addChild(sprite);
					return { sprite, x: 0, y: 0, vx: 0, vy: 0, angle: 0, turn: 0, size: 0, age: 0, grow: 0, drag: 0 };
				});
				const free = pool.map((_, i) => i),
					active: number[] = [];
				let emission = frequency * burst,
					lastBlast = -1,
					trickle = 0;
				const spawn = (x: number, y: number, vx: number, vy: number, grow: number, drag: number, sizeScale = 1) => {
					if (!free.length) return;
					const id = free.pop()!,
						p = pool[id];
					p.x = x;
					p.y = y;
					p.vx = vx;
					p.vy = vy;
					p.angle = Math.random() * Math.PI;
					p.turn = 3 + Math.random() * 6;
					p.size = winCoinSize(level, Math.random(), width) * sizeScale;
					p.age = 0;
					p.grow = grow;
					p.drag = drag;
					p.sprite.visible = true;
					p.sprite.alpha = 1;
					active.push(id);
				};
				/** One coin out of a trumpet bell: a cone around the bell's axis, lifted so it arcs. */
				const fromBell = (bell: (typeof hornBells.list)[number], power: number) => {
					// Lean the bell's axis outward so the spray arcs over the sides instead of off the top.
					// Narrow (portrait) screens get a steeper, slower-sideways spray so the coins stay on stage.
					const across = Math.min(1.1, Math.max(0.35, width / 1200)),
						lift = Math.min(1.1, Math.max(0.7, height / 850)),
						outward = Math.sign(bell.dx) || 1,
						axisX = bell.dx * 0.6 + outward * 0.4 * across,
						axisY = bell.dy * 0.6,
						axis = Math.hypot(axisX, axisY) || 1,
						spread = ((Math.random() - 0.5) * 30 * Math.PI) / 180,
						cos = Math.cos(spread),
						sin = Math.sin(spread),
						dx = (axisX * cos - axisY * sin) / axis,
						dy = (axisX * sin + axisY * cos) / axis,
						speed = (360 + Math.random() * 300) * power,
						side = (Math.random() - 0.5) * bell.radius;
					spawn(
						bell.x - bell.dy * side,
						bell.y + bell.dx * side,
						dx * speed * across,
						dy * speed * lift - (90 + Math.random() * 170) * lift,
						0.2,
						0.7,
						0.75,
					);
				};
				remove = engine.register({
					root,
					overlay: element.closest<HTMLElement>('[data-pixi-overlay]'),
					priority: 10,
					layout,
					draw: (delta, now) => {
						const dt = Math.min(delta, 0.04),
							bells = hornBells.list;
						if (bells.length) {
							// Trumpets on stage: a volley out of both bells on every blast, a light trickle between.
							if (!runtime.winExitAt) {
								if (hornBells.cycle >= 0 && hornBells.cycle !== lastBlast) {
									lastBlast = hornBells.cycle;
									for (const bell of bells)
										for (let n = 0; n < burst; n++) fromBell(bell, 0.85 + Math.random() * 0.4);
								}
								trickle += dt * (0.35 + hornBells.blast);
								while (trickle >= frequency * 2.2) {
									trickle -= frequency * 2.2;
									fromBell(bells[Math.floor(Math.random() * bells.length)], 0.7 + Math.random() * 0.25);
								}
							}
						} else {
							if (!runtime.winExitAt) emission += dt;
							while (emission >= frequency) {
								emission -= frequency;
								const angle = ((Math.random() - 0.5) * (22 + level * 4) * Math.PI) / 180,
									speed =
										Math.sqrt(2 * gravity * (Math.max(100, originY) + 60)) *
										(1 + Math.random() * 0.12);
								spawn(
									originX + (Math.random() - 0.5) * Math.min(width * 0.08, 80),
									originY,
									Math.sin(angle) * speed,
									-Math.cos(angle) * speed,
									0,
									0,
								);
							}
						}
						for (let i = active.length - 1; i >= 0; i--) {
							const id = active[i],
								p = pool[id];
							p.age += dt;
							if (p.drag) p.vx *= Math.max(0, 1 - p.drag * dt);
							p.x += p.vx * dt;
							p.vy += gravity * dt;
							p.y += p.vy * dt;
							p.angle += p.turn * dt;
							if (p.age > 8 || p.y > height + p.size) {
								p.sprite.visible = false;
								free.push(id);
								active[i] = active[active.length - 1];
								active.pop();
								continue;
							}
							p.sprite.position.set(p.x, p.y);
							p.sprite.rotation = p.angle * 0.25;
							// Bell coins swell from the opening instead of popping in at full size.
							const pop = p.grow ? 0.3 + 0.7 * (1 - (1 - Math.min(1, p.age / p.grow)) ** 3) : 1,
								unit = (p.size / image.naturalWidth) * pop;
							p.sprite.scale.set(unit * Math.max(0.16, Math.abs(Math.cos(p.angle))), unit);
						}
						return true;
					},
				});
			})
			.catch((error) => console.error('Pixi coin art unavailable', error));
		return () => {
			dead = true;
			observer.disconnect();
			remove();
		};
	});
</script>

{#if !reduced}<div
		bind:this={marker}
		class="win-coins"
		data-renderer="pixi-webgl"
		aria-hidden="true"
	></div>{/if}

<style>
	.win-coins {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		z-index: 0;
	}
</style>
