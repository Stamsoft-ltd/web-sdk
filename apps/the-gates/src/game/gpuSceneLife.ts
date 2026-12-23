/**
 * Draws the living layer over a background picture (sceneLife.ts). Everything is vector or a small shared
 * canvas texture, so it stays sharp at any zoom and nothing is uploaded per frame except the palm meshes.
 */
import { CanvasSource, Container, Graphics, MeshPlane, Rectangle, Sprite, Texture } from 'pixi.js';
import { createFire } from './gpuFire';
import {
	FLOCK_SPOTS,
	cloudAt,
	driftAt,
	emberAt,
	flockAt,
	palmSway,
	sceneLife,
	seeded,
	wingBeat,
	wrap,
	type SceneArt,
} from './sceneLife';

export function canvasTexture(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	draw(canvas.getContext('2d')!);
	return new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, scaleMode: 'linear' }) });
}
/** Flat-shaded cartoon cloud in white/greys (the scene tints it): lit crown, body, flat shaded foot. */
function cloudTexture(seed: number) {
	const puffs = Array.from({ length: 7 }, (_, i) => {
		const f = i / 6,
			swell = Math.sin(Math.PI * (0.12 + f * 0.76));
		return { x: 80 + f * 480, r: 26 + swell * (44 + seeded(seed * 9 + i) * 40) };
	});
	const foot = 226;
	return canvasTexture(640, 260, (c) => {
		const body = (dy: number, grow: number) => {
			c.beginPath();
			for (const { x, r } of puffs) {
				c.moveTo(x + r + grow, foot - r * 0.98 + dy);
				c.arc(x, foot - r * 0.98 + dy, Math.max(1, r + grow), 0, Math.PI * 2);
			}
			c.roundRect(50, foot - 44 + dy, 540, 44, 22);
			c.fill();
		};
		c.fillStyle = '#ffffff';
		body(0, 0);
		c.globalCompositeOperation = 'source-atop';
		c.fillStyle = '#f0eef6';
		body(30, -4);
		c.fillStyle = '#dcdaec';
		body(66, -6);
	});
}
export const softDot = () =>
	canvasTexture(64, 64, (c) => {
		const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
		g.addColorStop(0, '#fff');
		g.addColorStop(0.22, '#fffd');
		g.addColorStop(0.5, '#fff4');
		g.addColorStop(1, '#fff0');
		c.fillStyle = g;
		c.fillRect(0, 0, 64, 64);
	});
const beam = () =>
	canvasTexture(128, 256, (c) => {
		const x = c.createLinearGradient(0, 0, 128, 0);
		x.addColorStop(0, '#fff0');
		x.addColorStop(0.5, '#ffff');
		x.addColorStop(1, '#fff0');
		c.fillStyle = x;
		c.fillRect(0, 0, 128, 256);
		c.globalCompositeOperation = 'destination-in';
		const y = c.createLinearGradient(0, 0, 0, 256);
		y.addColorStop(0, '#000');
		y.addColorStop(1, '#0000');
		c.fillStyle = y;
		c.fillRect(0, 0, 128, 256);
	});

/** One wing, hinged at (0, 0), reaching to -x; the other is mirrored. */
const wing = (color: number) =>
	new Graphics()
		.moveTo(0, -2)
		.quadraticCurveTo(-13, -13, -30, -7)
		.quadraticCurveTo(-15, -5, 0, 4)
		.closePath()
		.fill(color);
function bird(color: number) {
	const node = new Container(),
		left = wing(color),
		right = wing(color);
	right.scale.x = -1;
	node.addChild(new Graphics().ellipse(0, 0, 4, 9).fill(color), left, right);
	node.children[0].rotation = Math.PI / 2;
	return { node, left, right };
}
/** Nile felucca: wooden hull, one tall lateen sail with a red band. Keel line at y 0, bow to the right. */
function boat() {
	const node = new Container(),
		hull = new Container();
	hull.addChild(
		new Graphics()
			.moveTo(-8, -26).lineTo(-3, -196).lineTo(3, -196).lineTo(4, -26).closePath().fill(0x5b3413),
		new Graphics()
			.moveTo(-62, -40).quadraticCurveTo(-46, -130, 26, -214).quadraticCurveTo(66, -120, 58, -44)
			.quadraticCurveTo(0, -30, -62, -40).fill(0xf6e3bd),
		new Graphics()
			.moveTo(26, -214).quadraticCurveTo(66, -120, 58, -44).quadraticCurveTo(38, -39, 18, -37)
			.quadraticCurveTo(40, -120, 26, -214).fill(0xdcbd8c),
		new Graphics()
			.moveTo(-55, -66).quadraticCurveTo(0, -58, 60, -68).lineTo(61, -88).quadraticCurveTo(2, -78, -47, -86)
			.closePath().fill(0xc4372c),
		new Graphics()
			.moveTo(-104, -38).quadraticCurveTo(-88, -4, -58, 0).lineTo(64, 0).quadraticCurveTo(98, -6, 116, -46)
			.quadraticCurveTo(84, -24, 0, -24).quadraticCurveTo(-72, -24, -104, -38).fill(0x8a4f1f),
		new Graphics()
			.moveTo(-104, -38).quadraticCurveTo(-72, -24, 0, -24).quadraticCurveTo(84, -24, 116, -46)
			.lineTo(110, -34).quadraticCurveTo(80, -15, 0, -15).quadraticCurveTo(-70, -15, -98, -28).closePath()
			.fill(0xe9ab45),
	);
	const wake = new Graphics()
		.ellipse(0, 3, 96, 5).fill({ color: 0xffffff, alpha: 0.35 })
		.ellipse(-120, 7, 54, 3).fill({ color: 0xffffff, alpha: 0.25 });
	node.addChild(wake, hull);
	return { node, hull, wake };
}
/**
 * Temple fire bowl, standing on y 0 with its rim at -98 (user 2026-12-22: "i like the idea but can we improve
 * it"): lotus cup in gold and enamel, banded stem and stepped foot with the game art's dark outline, coals
 * inside, GPU fire (gpuFire.ts) and sparks.
 */
function lamp(seed: number) {
	const INK = 0x2b1409,
		GOLD = 0xe9a62f,
		LIGHT = 0xffd978,
		SHADE = 0xb06a17,
		BLUE = 0x1f5fc4,
		line = { color: INK, width: 3, join: 'round' } as const;
	const node = new Container(),
		glow = new Sprite(),
		fire = createFire(104, 138, seed + 1.3),
		sparks = new Graphics(),
		bloom = new Sprite(),
		coals = new Graphics();
	const back = new Graphics()
		.ellipse(0, -98, 45, 9).fill(SHADE).stroke(line)
		.ellipse(0, -97, 38, 6.5).fill(0x3a1408);
	// Lumps of coal along the back of the bowl; their glow breathes with the fire.
	for (const [x, y, r] of [[-26, -98, 6], [-13, -100, 7], [1, -101, 7.5], [15, -100, 7], [27, -98, 6]])
		coals.circle(x, y, r).fill(0x7a1f0c).circle(x - 1, y - 1.5, r * 0.62).fill(0xff6a1f);
	const cup = (g: Graphics) =>
		g.moveTo(-43, -96).bezierCurveTo(-40, -70, -22, -58, 0, -58).bezierCurveTo(22, -58, 40, -70, 43, -96).closePath();
	const bowl = new Graphics();
	// Foot: two steps.
	bowl.roundRect(-29, -9, 58, 9, 3).fill(GOLD).stroke(line).roundRect(-26, -8, 52, 2.6, 1.3).fill(LIGHT);
	bowl.roundRect(-20, -17, 40, 9, 3).fill(GOLD).stroke(line).roundRect(-17, -16, 34, 2.4, 1.2).fill(LIGHT);
	// Stem, narrow in the middle, with an enamel collar.
	bowl.moveTo(-9, -60).quadraticCurveTo(-4, -38, -12, -17).lineTo(12, -17).quadraticCurveTo(4, -38, 9, -60).closePath()
		.fill(GOLD).stroke(line)
		.moveTo(2, -59).quadraticCurveTo(1, -38, 3, -18).lineTo(10.5, -18).quadraticCurveTo(3, -38, 7.6, -59).closePath().fill(SHADE)
		.roundRect(-10, -45, 20, 8, 3).fill(BLUE).stroke(line).roundRect(-7, -43.6, 9, 2.2, 1.1).fill(0x8ec5ff);
	// Cup: gold, shaded on the right, with lotus petals.
	cup(bowl).fill(GOLD).stroke(line);
	bowl.moveTo(41.5, -95).bezierCurveTo(38, -71, 21, -59.5, 4, -59.5).bezierCurveTo(20, -66, 25, -80, 26, -95).closePath().fill(SHADE);
	for (const [x, lean, w] of [[-25, -8, 8], [25, 8, 8], [0, 0, 10]]) {
		bowl.moveTo(x * 0.32, -60)
			.quadraticCurveTo(x - w + lean * 0.2, -70, x + lean, -87)
			.quadraticCurveTo(x + w + lean * 0.2, -70, x * 0.32, -60)
			.closePath().fill(x ? BLUE : 0x2f7fe6).stroke({ color: INK, width: 2, join: 'round' });
	}
	bowl.circle(0, -71, 3.6).fill(0xe23b2e).stroke({ color: INK, width: 1.6 }).circle(-1.1, -72.2, 1.1).fill(0xffc2b0);
	// Front lip over the coals.
	const lip = new Graphics()
		.roundRect(-47, -99, 94, 11, 5.5).fill(GOLD).stroke(line)
		.roundRect(-43, -97.4, 86, 3.4, 1.7).fill(LIGHT);
	for (const x of [-32, -16, 0, 16, 32]) lip.circle(x, -91.4, 1.7).fill(SHADE);
	const lit = new Graphics().roundRect(-44, -98, 88, 4, 2).fill(0xfff3c0);
	lit.blendMode = 'add';
	fire.node.y = -92;
	sparks.y = -98;
	sparks.blendMode = 'add';
	bloom.anchor.set(0.5);
	bloom.y = -122;
	bloom.blendMode = 'add';
	glow.anchor.set(0.5);
	glow.y = -128;
	glow.blendMode = 'add';
	node.addChild(glow, back, coals, fire.node, bloom, sparks, bowl, lip, lit);
	return {
		node,
		glow,
		bloom,
		destroy: fire.destroy,
		draw(t: number, i: number) {
			const flicker = Math.sin(t * 9 + i * 3) * 0.5 + Math.sin(t * 14.3 + i) * 0.3 + Math.sin(t * 23) * 0.2;
			fire.draw(t);
			sparks.clear();
			for (let k = 0; k < 9; k++) {
				const e = emberAt(t, k, i);
				if (e.size > 0.3)
					sparks
						.circle(e.x, e.y, e.size * 2.2).fill({ color: 0xff7a1a, alpha: 0.28 * (1 - e.life) })
						.circle(e.x, e.y, e.size).fill({ color: e.life < 0.5 ? 0xffe08a : 0xff8a3a, alpha: 1 - e.life * 0.6 });
			}
			bloom.width = 120 + flicker * 10;
			bloom.height = 150 + flicker * 14;
			bloom.alpha = 0.26 + flicker * 0.05;
			coals.alpha = 0.85 + 0.15 * flicker;
			lit.alpha = 0.45 + 0.25 * flicker;
			glow.width = glow.height = 330 + flicker * 26;
			glow.alpha = 0.5 + flicker * 0.09;
		},
	};
}

export function createSceneLife(art: SceneArt, picture: Texture) {
	const life = sceneLife(art),
		root = new Container(),
		textures: Texture[] = [];
	const own = (texture: Texture) => (textures.push(texture), texture);
	const dot = own(softDot()),
		shaft = own(beam()),
		density = art.portrait ? 0.6 : 1;
	const clipped = (polygon: number[]) => {
		const layer = new Container(),
			mask = new Graphics().poly(polygon).fill(0xffffff);
		layer.mask = mask;
		root.addChild(layer, mask);
		return layer;
	};

	// Sun bloom behind everything that lives in the sky.
	const sky = clipped(life.sky);
	const sun = new Sprite(dot);
	sun.anchor.set(0.5);
	sun.position.set(life.sun.x, life.sun.y);
	sun.tint = life.glow;
	sun.blendMode = 'add';
	root.addChildAt(sun, 0);
	const stars = life.stars
		? Array.from({ length: 34 }, (_, i) => {
				const s = new Sprite(dot);
				s.anchor.set(0.5);
				s.position.set(seeded(i + 200) * life.width, seeded(i + 300) * life.skyBand[1] * 0.75);
				sky.addChild(s);
				return s;
			})
		: [];
	const cloudArt = [1, 2, 3].map((seed) => own(cloudTexture(seed)));
	const clouds = Array.from({ length: art.portrait ? 2 : 3 }, (_, i) => {
		const s = new Sprite(cloudArt[i % 3]);
		s.tint = life.cloud.tint;
		sky.addChild(s);
		return s;
	});
	const flock = new Container(),
		birds = FLOCK_SPOTS.map(([x, y], i) => {
			const b = bird(life.bird);
			b.node.position.set(x, y);
			b.node.scale.set(1.2 - i * 0.12);
			flock.addChild(b.node);
			return b;
		});
	sky.addChild(flock);

	// Palms: the crown's patch of the picture bends, its edges stay pinned, so no seam shows.
	const palms = life.palms.map(([l, t, r, b], i) => {
		const kx = picture.width / life.width,
			ky = picture.height / life.height,
			texture = new Texture({
				source: picture.source,
				frame: new Rectangle(l * kx, t * ky, (r - l) * kx, (b - t) * ky),
			});
		textures.push(texture);
		const mesh = new MeshPlane({ texture, verticesX: 9, verticesY: 9 });
		mesh.autoResize = false;
		mesh.position.set(l, t);
		mesh.scale.set(1 / kx, 1 / ky);
		root.addChild(mesh);
		return { mesh, rest: mesh.geometry.positions.slice(), w: (r - l) * kx, h: (b - t) * ky, kx, i };
	});

	const river = clipped(life.water);
	const [waterTop, waterBottom] = [1, -1].map((s) =>
		s * Math.min(...life.water.filter((_, i) => i % 2).map((y) => y * s)),
	);
	const depth = waterBottom - waterTop;
	const glints = Array.from({ length: Math.round(70 * density) }, (_, i) => {
		const s = new Graphics().roundRect(-1, -0.5, 2, 1, 0.5).fill(0xffffff),
			f = seeded(i + 500),
			// A third of them gather under the sun as its reflection.
			reflect = i % 3 === 0;
		s.position.set(
			reflect ? life.sun.x + (seeded(i + 600) - 0.5) * life.sun.r * 2.2 : seeded(i + 600) * life.width,
			waterTop + depth * (0.04 + 0.92 * f),
		);
		s.tint = reflect ? life.glow : life.glint;
		river.addChild(s);
		return { s, x: s.x, width: (14 + 30 * f) * (0.7 + seeded(i + 700) * 0.8), f };
	});
	const boats: ReturnType<typeof boat>[] = [];
	if (life.boats) {
		// Hull stays inside the river's sides; the sail may rise over the far bank.
		const left = Math.min(...life.water.filter((_, i) => i % 2 === 0)),
			right = Math.max(...life.water.filter((_, i) => i % 2 === 0));
		const fleet = clipped([left, 0, right, 0, right, waterBottom, left, waterBottom]);
		for (let i = 0; i < 2; i++) {
			const b = boat();
			fleet.addChild(b.node);
			boats.push(b);
		}
	}
	const lamps = life.lamps.map(([x, y, height], i) => {
		const l = lamp(i * 4.7);
		l.node.position.set(x, y);
		l.node.scale.set(height / 160);
		l.glow.texture = l.bloom.texture = dot;
		l.bloom.tint = 0xffa040;
		l.glow.tint = 0xff9a35;
		root.addChild(l.node);
		return l;
	});
	const beams = Array.from({ length: art.portrait ? 2 : 4 }, (_, i) => {
		const s = new Sprite(shaft);
		s.anchor.set(0.5, 0);
		s.blendMode = 'add';
		s.tint = life.glow;
		s.position.set(life.width * [0.16, 0.92, 0.3, 0.78][i], -life.height * 0.08);
		s.rotation = 0.42;
		s.width = life.width * [0.09, 0.07, 0.05, 0.1][i] * (art.portrait ? 2 : 1);
		s.height = life.height * 1.15;
		root.addChild(s);
		return s;
	});
	const petal =
		life.drift === 'petals'
			? own(
					canvasTexture(48, 64, (c) => {
						const g = c.createLinearGradient(0, 0, 0, 64);
						g.addColorStop(0, '#ff9ccb');
						g.addColorStop(1, '#fff4fa');
						c.fillStyle = g;
						c.beginPath();
						c.moveTo(24, 2);
						c.bezierCurveTo(52, 22, 44, 54, 24, 62);
						c.bezierCurveTo(4, 54, -4, 22, 24, 2);
						c.fill();
					}),
				)
			: dot;
	const DRIFT = {
		dust: { count: 34, size: 13, tint: [0xffe9b0, 0xffd27a] },
		wisps: { count: 46, size: 30, tint: [0xe58bff, 0x9f7bff] },
		petals: { count: 26, size: 26, tint: [0xffffff, 0xffffff] },
		embers: { count: 38, size: 18, tint: [0xffb03a, 0xff6a2a] },
	}[life.drift];
	const motes = Array.from({ length: Math.round(DRIFT.count * density) }, (_, i) => {
		const s = new Sprite(petal);
		s.anchor.set(0.5);
		s.tint = DRIFT.tint[i % 2];
		if (life.drift !== 'petals') s.blendMode = 'add';
		root.addChild(s);
		return s;
	});

	function draw(t: number) {
		const breathe = Math.sin(t * 0.7);
		sun.width = sun.height = life.sun.r * (3.6 + breathe * 0.2);
		sun.alpha = 0.12 + breathe * 0.02;
		stars.forEach((s, i) => {
			const twinkle = 0.5 + 0.5 * Math.sin(t * (1.2 + seeded(i) * 2.4) + i * 2);
			s.alpha = 0.25 + 0.75 * twinkle;
			s.width = s.height = (8 + seeded(i + 60) * 12) * (0.7 + 0.5 * twinkle);
		});
		clouds.forEach((s, i) => {
			const c = cloudAt(i, t, life);
			s.position.set(c.x, c.y - 226 * c.scale * 0.5);
			s.scale.set(c.scale);
			s.alpha = c.alpha * life.cloud.alpha;
		});
		const f = flockAt(t, life);
		flock.visible = !!f;
		if (f) {
			flock.position.set(f.x, f.y);
			flock.scale.set(f.direction, 1);
			birds.forEach((b, i) => {
				const beat = wingBeat(t * 0.65, i),
					[x, y] = FLOCK_SPOTS[i];
				b.left.scale.y = b.right.scale.y = 0.35 + beat;
				b.node.x = x + Math.sin(t * 0.23 + i * 2.1) * 22;
				b.node.y = y + Math.sin(t * 0.31 + i * 1.7) * 12 - beat * 3;
			});
		}
		for (const p of palms) {
			const sway = palmSway(t, p.i) * p.kx,
				live = p.mesh.geometry.positions;
			for (let v = 0; v < live.length; v += 2) {
				const u = p.rest[v] / p.w,
					w = p.rest[v + 1] / p.h,
					// 0 on every edge, full through the crown, easing to nothing down the trunk.
					hold = Math.sin(Math.PI * u) ** 0.8 * Math.min(1, w * 5) * Math.max(0, 1 - w) ** 0.7;
				live[v] = p.rest[v] + sway * hold;
				live[v + 1] = p.rest[v + 1] + Math.abs(sway) * 0.18 * hold * (u - 0.5) * 2;
			}
			p.mesh.geometry.getBuffer('aPosition').update();
		}
		glints.forEach(({ s, x, width, f: at }, i) => {
			const twinkle = Math.max(0, Math.sin(t * (0.9 + seeded(i) * 1.3) + i * 2.4));
			s.x = x + Math.sin(t * 0.5 + i) * 14;
			s.scale.set((width / 2) * (0.35 + 0.65 * twinkle), 2.5 + 3 * at);
			s.alpha = twinkle * 0.8;
		});
		boats.forEach((b, i) => {
			const { from, to, y } = life.boats!,
				margin = 240,
				span = to - from + margin * 2,
				p = wrap(t * (34 + i * 9) + span * (i ? 0.34 : 0.1), span),
				right = i === 0,
				size = (depth / 150) * (i ? 0.62 : 0.85),
				bob = Math.sin(t * 1.5 + i * 2);
			b.node.position.set(right ? from - margin + p : to + margin - p, y - (i ? depth * 0.24 : 0) + bob * 2);
			b.node.scale.set(right ? size : -size, size);
			b.hull.rotation = bob * 0.022;
			b.wake.scale.x = 1 + 0.12 * Math.sin(t * 2.6 + i);
		});
		lamps.forEach((l, i) => l.draw(t, i));
		beams.forEach((s, i) => {
			s.alpha = 0.035 + 0.025 * Math.sin(t * (0.36 + i * 0.07) + i * 1.7);
			s.rotation = 0.42 + Math.sin(t * 0.13 + i) * 0.025;
		});
		motes.forEach((s, i) => {
			const m = driftAt(life.drift, i, t),
				size = DRIFT.size * m.size * (art.portrait ? 0.85 : 1);
			s.position.set(m.x * life.width, m.y * life.height);
			s.width = size * (life.drift === 'petals' ? Math.max(0.12, Math.abs(m.flip)) * 0.75 : 1);
			s.height = size;
			s.rotation = m.rotation;
			s.alpha = Math.max(0, m.alpha);
		});
	}
	draw(0);
	return {
		root,
		draw,
		destroy() {
			root.destroy({ children: true, context: true });
			for (const l of lamps) l.destroy();
			// Palm patches share the picture's source; the rest own theirs.
			for (const texture of textures) texture.destroy(texture.source !== picture.source);
		},
	};
}
