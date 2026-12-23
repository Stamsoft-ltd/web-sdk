/** The moving parts of the splash gates (timing: splashIdle.ts). Coordinates are each gate's own. */
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { canvasTexture, softDot } from './gpuSceneLife';
import type { SymbolName } from './contract';
import {
	DUST_MS,
	bulbLight,
	bulbRing,
	cascadeFrame,
	dustPuff,
	sheenAt,
	starPoints,
} from './splashIdle';
import { SPLASH_CASCADE, SPLASH_WINDOWS, type SplashCard } from './welcome';

const TAU = Math.PI * 2;
/** Soft sun rays, lit centre fading to nothing. */
const raysTexture = () =>
	canvasTexture(1024, 1024, (c) => {
		c.translate(512, 512);
		c.scale(2, 2);
		c.filter = 'blur(3px)';
		const g = c.createRadialGradient(0, 0, 0, 0, 0, 256);
		g.addColorStop(0, '#fff');
		g.addColorStop(0.35, '#fff9');
		g.addColorStop(1, '#fff0');
		c.fillStyle = g;
		for (let i = 0; i < 14; i++) {
			const a = (i / 14) * TAU,
				w = i % 2 ? 0.07 : 0.12;
			c.beginPath();
			c.moveTo(0, 0);
			c.lineTo(Math.cos(a - w) * 256, Math.sin(a - w) * 256);
			c.lineTo(Math.cos(a + w) * 256, Math.sin(a + w) * 256);
			c.fill();
		}
	});
const sheenTexture = () =>
	canvasTexture(64, 8, (c) => {
		const g = c.createLinearGradient(0, 0, 64, 0);
		g.addColorStop(0, '#fff0');
		g.addColorStop(0.5, '#fff');
		g.addColorStop(1, '#fff0');
		c.fillStyle = g;
		c.fillRect(0, 0, 64, 8);
	});
const BULBS = 28;
/** Beads and sparkle cut from the designer's max-win medallion (px in illus-maxwin.webp). */
const BEAD = { gold: [303, 188, 27], gem: [264, 182, 33] } as const;

export function createSplashLife(
	specs: readonly SplashCard[],
	art: { medallion: Texture; key: Sprite; icons: Record<string, Texture> },
) {
	const rays = raysTexture(),
		dot = softDot(),
		strip = sheenTexture();
	const owned: Texture[] = [];
	const glow = (texture: Texture, tint: number) => {
		const s = new Sprite(texture);
		s.anchor.set(0.5);
		s.tint = tint;
		s.blendMode = 'add';
		return s;
	};
	// Round cut: the medallion's own baked rays would show as a faint square round each bead.
	const cut = ([x, y, size]: readonly [number, number, number]) => {
		const t = canvasTexture(size, size, (c) => {
			c.arc(size / 2, size / 2, size / 2 - 0.5, 0, TAU);
			c.clip();
			c.drawImage(art.medallion.source.resource as CanvasImageSource, -x, -y);
		});
		owned.push(t);
		return t;
	};
	const gold = cut(BEAD.gold),
		gem = cut(BEAD.gem);

	const gates = specs.map((spec, i) => {
		const w = SPLASH_WINDOWS[i],
			cx = (w.left + w.right) / 2,
			cy = (w.top + w.bottom) / 2;
		// Behind the art, clipped to the gate's picture window.
		const scene = new Container(),
			hole = new Graphics()
				.roundRect(w.left, w.top, w.right - w.left, w.bottom - w.top, 9)
				.fill(0xffffff);
		scene.mask = hole;
		const burst = glow(rays, 0xffffff),
			halo = glow(dot, 0xffffff);
		burst.position.set(cx, cy);
		burst.width = burst.height = 330;
		halo.position.set(cx, cy);
		scene.addChild(burst, halo);
		// Light running over the whole gate, clipped to its outline.
		const { width, height } = spec.box,
			shine = new Container(),
			outline = new Graphics()
				.poly([0.034, 0.016, 0.951, 0.016, 0.892, 0.123, 0.925, 0.933, 0.062, 0.933, 0.098, 0.123].map(
					(v, k) => v * (k % 2 ? height : width),
				))
				.fill(0xffffff),
			sheen = glow(strip, 0xfff1c4);
		shine.mask = outline;
		sheen.width = 70;
		sheen.height = height * 1.3;
		sheen.rotation = 0.35;
		shine.addChild(sheen);
		const sparks = new Graphics();
		return { spec, cx, cy, w, scene, hole, burst, halo, shine, outline, sheen, sparks };
	});

	const trio = SPLASH_CASCADE.spots.map(([x, y, width]) => {
		const s = new Sprite(art.icons[SPLASH_CASCADE.sets[0][0]]);
		s.anchor.set(0.5);
		s.position.set(x, y);
		return { s, x, y, unit: width / 440 };
	});
	gates[0].scene.addChild(...trio.map((v) => v.s));

	const ring = new Container();
	ring.position.set(gates[1].cx, gates[1].cy);
	const bulbs = bulbRing(BULBS, 93, 63).map((at, i) => {
		const jewel = i % 4 === 0,
			s = new Sprite(jewel ? gem : gold),
			light = glow(dot, jewel ? 0x8fd0ff : 0xfff0b0);
		s.anchor.set(0.5);
		s.position.set(at.x, at.y);
		s.width = s.height = jewel ? 16 : 12.5;
		light.position.set(at.x, at.y);
		ring.addChild(s, light);
		return { light, jewel };
	});
	gates[1].scene.addChild(ring);

	const key = art.key;
	key.anchor.set(0.5);
	key.position.set(gates[2].cx, gates[2].cy);
	const keyScale = 0.94 * (182.589 / key.texture.width);
	gates[2].scene.addChild(key);

	const dust = new Container(),
		PUFFS = 11;
	const puffs = gates.map(() =>
		Array.from({ length: PUFFS }, () => {
			const s = new Sprite(dot);
			s.anchor.set(0.5);
			s.tint = 0xf3d9a8;
			s.visible = false;
			dust.addChild(s);
			return s;
		}),
	);
	const logoRays = glow(rays, 0xffd98a);
	/** Bonus tiers in turn: Normal violet, Super gold, Hidden ember. */
	const TIERS = [0xc58bff, 0xffd25a, 0xff7a4a];

	return {
		gates,
		dust,
		logoRays,
		/** Splash button: glow behind the plate and light across it. */
		button(width: number, height: number, y: number) {
			const back = glow(dot, 0xffb52e),
				shine = new Container(),
				hole = new Graphics()
					.roundRect(-width / 2, y - height / 2, width, height, height / 2)
					.fill(0xffffff),
				sheen = glow(strip, 0xffffff);
			back.position.set(0, y);
			shine.mask = hole;
			sheen.width = 46;
			sheen.height = height * 1.6;
			sheen.rotation = 0.4;
			sheen.y = y;
			shine.addChild(sheen);
			return {
				back,
				shine,
				hole,
				draw(t: number, live: number) {
					const wave = 0.5 + 0.5 * Math.sin((t / 1600) * TAU);
					back.width = width * (1.35 + wave * 0.1);
					back.height = height * (2.5 + wave * 0.4);
					back.alpha = live * (0.3 + wave * 0.25);
					const p = sheenAt(t, 700, 2800, 750);
					sheen.visible = p !== null;
					sheen.x = ((p ?? 0) - 0.5) * (width + 80);
					sheen.alpha = 0.6 * live;
				},
			};
		},
		/** `t` = ms since the entrance finished (<= 0 while landing), `live` = 0..1 idle strength. */
		draw(t: number, live: number, clock: number) {
			gates.forEach((g, i) => {
				g.burst.rotation = clock * 0.00022 * (i === 1 ? -1 : 1);
				g.burst.alpha = (i === 1 ? 0.24 : 0.32) + 0.06 * Math.sin(clock / 700 + i * 2);
				g.halo.width = g.halo.height = 190 + 14 * Math.sin(clock / 700 + i * 2);
				g.halo.alpha = i === 1 ? 0.08 : 0.32;
				const p = live ? sheenAt(t, 250 + i * 190, 5200, 900) : null;
				g.sheen.visible = p !== null;
				g.sheen.position.set(((p ?? 0) * 1.6 - 0.3) * g.spec.box.width, g.spec.box.height / 2);
				g.sheen.alpha = 0.34 * live;
				g.sparks.clear();
			});
			const stars = gates[0].sparks;
			trio.forEach((v, i) => {
				const f = cascadeFrame(live ? t : 0, i),
					set = SPLASH_CASCADE.sets[f.set % SPLASH_CASCADE.sets.length],
					texture = art.icons[set[i]];
				if (v.s.texture !== texture) v.s.texture = texture;
				v.s.scale.set(v.unit * f.scaleX, v.unit * f.scaleY);
				v.s.y = v.y - f.fall * 190 + (1 - f.scaleY) * 26;
				if (f.burst > 0)
					for (let k = 0; k < 6; k++) {
						const a = (k / 6) * TAU + i,
							r = 14 + 34 * f.burst;
						stars
							.poly(starPoints(v.x + Math.cos(a) * r, v.y + Math.sin(a) * r, 9 * (1 - f.burst), a))
							.fill({ color: 0xfff4c8, alpha: 1 - f.burst * 0.5 });
					}
			});
			bulbs.forEach(({ light, jewel }, i) => {
				const b = bulbLight(clock, i, BULBS);
				light.width = light.height = (jewel ? 40 : 32) * (0.6 + 0.4 * b);
				light.alpha = b;
			});
			const swing = Math.sin(clock / 620) * live;
			key.rotation = swing * 0.12;
			key.y = gates[2].cy + Math.sin(clock / 900) * 3 * live;
			key.scale.set(keyScale * (1 + 0.03 * live * Math.sin(clock / 900)));
			const tier = Math.floor(Math.max(0, clock) / 2200);
			const mix = Math.min(1, ((clock / 2200) % 1) * 4);
			gates[2].burst.tint = gates[2].halo.tint = blend(TIERS[(tier + 2) % 3], TIERS[tier % 3], mix);
			const twinkle = gates[2];
			for (let k = 0; k < 4; k++) {
				const s = Math.max(0, Math.sin(clock / 420 + k * 1.7)) * live,
					a = k * 1.75 + 0.5;
				if (s > 0.05)
					twinkle.sparks
						.poly(starPoints(twinkle.cx + Math.cos(a) * 74, twinkle.cy + Math.sin(a) * 48, 9 * s, clock / 1500))
						.fill({ color: 0xffffff, alpha: s });
			}
			logoRays.rotation = clock * 0.00012;
			logoRays.alpha = 0.14 * live;
		},
		/** Dust under each gate; ages are ms since it touched down. */
		land(boxes: { x: number; y: number; width: number; height: number; age: number }[]) {
			puffs.forEach((row, i) =>
				row.forEach((s, k) => {
					const box = boxes[i],
						d = box.age < DUST_MS ? dustPuff(box.age, k, PUFFS) : null;
					s.visible = !!d;
					if (!d) return;
					s.position.set(box.x + box.width * (0.5 + d.x), box.y + box.height * 0.935 + d.y);
					s.width = s.height = d.size;
					s.alpha = d.alpha;
				}),
			);
		},
		destroy() {
			for (const texture of [...owned, rays, dot, strip]) texture.destroy(true);
		},
	};
}
function blend(a: number, b: number, p: number) {
	const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - p) + ((b >> s) & 255) * p) << s;
	return ch(16) | ch(8) | ch(0);
}
export const SPLASH_SYMBOLS = [...new Set(SPLASH_CASCADE.sets.flat())] as SymbolName[];
