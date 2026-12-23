/**
 * Board symbols since the 2026-12-07 restyle: the designer's card-less symbol (`view`, driven by
 * the Spine rig: landing, portal suction, alpha) and its card (`card`, a separate layer the
 * board pins to the cell so it never falls, tilts or vanishes with the symbol). The paying
 * gesture: the card gets the coloured glow rim and the shine sweep; the symbol performs its own act
 * (symbolGesture.ts: wings flap, the eye looks and blinks, the sun turns, the heart beats...) on a
 * small bent mesh. Static textures only: a moving symbol re-uploads just its ~100 mesh points.
 */
import { Container, Sprite, Graphics, Texture, CanvasSource, Matrix, Mesh, MeshGeometry } from 'pixi.js';
import type { SymbolName } from './contract';
import type { GpuPose } from './gpuRenderer';
import { loadAssetImage } from './imageAssets';
import { SYMBOL_CARDS, SYMBOL_ICONS, SYMBOL_TILE_SIZE } from './art';
import { CLUSTER_SYMBOLS, clusterFrame } from './symbolClusterMotion';
import { EYE, ICON, IDLE_STRENGTH, ORB_GLASS, SUN_DISC, bend, symbolGesture } from './symbolGesture';

/** Icon grid: 12x8 points stays under Pixi's 100-point limit for batching meshes with sprites. */
const COLS = 12,
	ROWS = 8;
function grid(x0: number, y0: number, x1: number, y1: number, cols = COLS, rows = ROWS) {
	const positions = new Float32Array(cols * rows * 2),
		uvs = new Float32Array(cols * rows * 2),
		indices = new Uint32Array((cols - 1) * (rows - 1) * 6);
	for (let r = 0, v = 0; r < rows; r++)
		for (let c = 0; c < cols; c++, v += 2) {
			positions[v] = x0 + ((x1 - x0) * c) / (cols - 1);
			positions[v + 1] = y0 + ((y1 - y0) * r) / (rows - 1);
			uvs[v] = positions[v] / ICON.width;
			uvs[v + 1] = positions[v + 1] / ICON.height;
		}
	for (let r = 0, i = 0; r < rows - 1; r++)
		for (let c = 0; c < cols - 1; c++, i += 6) {
			const a = r * cols + c;
			indices.set([a, a + 1, a + cols, a + 1, a + cols + 1, a + cols], i);
		}
	return new MeshGeometry({ positions, uvs, indices });
}
/** A disc cut from an icon, soft at the rim, in full-icon coordinates. */
function discOf(image: HTMLImageElement, { x, y, r }: { x: number; y: number; r: number }) {
	const c = canvasOf(image),
		g = c.getContext('2d')!;
	g.globalCompositeOperation = 'destination-in';
	const edge = g.createRadialGradient(x, y, r - 1.5, x, y, r + 0.5);
	edge.addColorStop(0, '#000');
	edge.addColorStop(1, '#0000');
	g.fillStyle = edge;
	g.fillRect(0, 0, c.width, c.height);
	return c;
}

const { width: W, height: H } = SYMBOL_TILE_SIZE;
/** Card corner radius in tile units (Figma tiles: ~12px on a 220px card). */
export const TILE_RADIUS = 12;

function canvasOf(image: HTMLImageElement) {
	const c = document.createElement('canvas');
	c.width = image.naturalWidth;
	c.height = image.naturalHeight;
	c.getContext('2d')!.drawImage(image, 0, 0);
	return c;
}

export async function loadClusterSymbols() {
	const textures: Texture[] = [];
	const texture = (canvas: HTMLCanvasElement) => {
		const t = new Texture({
			source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, scaleMode: 'linear' }),
		});
		textures.push(t);
		return t;
	};
	const tiles = new Map<SymbolName, { card: Texture; symbol: Texture }>();
	// Moving parts, cut from the same icons: the iris, the sun's disc, the flame behind glass.
	const parts = new Map<SymbolName, Texture>();
	try {
		const images = await Promise.all(
			CLUSTER_SYMBOLS.map(
				async (name) =>
					[
						name,
						await Promise.all([
							loadAssetImage(SYMBOL_CARDS[name]),
							loadAssetImage(SYMBOL_ICONS[name]),
						]),
					] as const,
			),
		);
		for (const [name, [card, symbol]] of images)
		{
			tiles.set(name, { card: texture(canvasOf(card)), symbol: texture(canvasOf(symbol)) });
			const disc =
				name === 'SACRED_EYE' ? EYE.iris : name === 'SUN_MEDALLION' ? SUN_DISC : name === 'CRYSTAL_ORB' ? ORB_GLASS : null;
			if (disc) parts.set(name, texture(discOf(symbol, disc)));
		}
	} catch (error) {
		for (const t of textures) t.destroy(true);
		throw error;
	}
	// One soft diagonal light band, masked to the card while a symbol pays.
	const band = document.createElement('canvas');
	band.width = 64;
	band.height = 4;
	const b = band.getContext('2d')!,
		g = b.createLinearGradient(0, 0, 64, 0);
	g.addColorStop(0, '#fff0');
	g.addColorStop(0.5, '#fffbe0cc');
	g.addColorStop(1, '#fff0');
	b.fillStyle = g;
	b.fillRect(0, 0, 64, 4);
	const bandTexture = texture(band);

	function create(name: SymbolName) {
		const tile = tiles.get(name);
		if (!tile) return;
		const view = new Container(),
			art = new Container(),
			// Pinned to the cell by the board, Y-down in tile units, centred.
			cardLayer = new Container();
		view.eventMode = 'none';
		cardLayer.eventMode = 'none';
		view.addChild(art);
		// Parent follows Spine's Y-up body; content is authored Y-down in tile units.
		art.scale.set(1, -1);
		const card = new Sprite(tile.card);
		card.anchor.set(0.5);
		card.width = W;
		card.height = H;
		card.eventMode = 'none';
		// The symbol in icon pixels (440x360), scaled to the tile. Pivot and position move per gesture.
		const symbol = new Container(),
			unit = W / ICON.width,
			geometry = grid(0, 0, ICON.width, ICON.height),
			rest = geometry.positions.slice(),
			body = new Mesh({ geometry, texture: tile.symbol }),
			flash = new Mesh({ geometry, texture: tile.symbol });
		flash.blendMode = 'add';
		flash.visible = false;
		symbol.scale.set(unit);
		symbol.pivot.set(ICON.width / 2, ICON.height / 2);
		// Light that sweeps across the symbol's own shape: slanted strips of its picture, added.
		const strips = [130, 84, 40].map((width) => {
			const strip = new Mesh({ geometry: grid(0, 0, 1, 1, 2, 2), texture: tile.symbol });
			strip.blendMode = 'add';
			strip.alpha = 0.3;
			return { strip, width };
		});
		const sweep = new Container();
		sweep.addChild(...strips.map((s) => s.strip));
		sweep.visible = false;
		const part = parts.get(name),
			extra = part ? new Container() : null;
		let act: ((g: ReturnType<typeof symbolGesture>) => void) | undefined;
		if (part && extra) {
			extra.visible = false;
			if (name === 'SACRED_EYE') {
				const opening = [...EYE.opening],
					mask = new Graphics().poly(opening).fill(0xffffff),
					iris = new Sprite(part),
					lid = new Graphics()
						.rect(120, 40, 200, 90).fill(0xf2a516)
						.rect(120, 122, 200, 8).fill(0xc97a08)
						.rect(120, 129, 200, 6).fill(0x04143c);
				extra.addChild(new Graphics().poly(opening).fill(0xf9dcb8), iris, lid, mask);
				extra.mask = mask;
				act = (g) => {
					iris.x = g.look;
					// Lid edge travels from the brow line to the lower lash.
					lid.y = g.lid * 80;
				};
			} else if (name === 'SUN_MEDALLION') {
				extra.addChild(new Sprite(part));
				act = (g) => {
					for (const layer of [body, flash]) {
						layer.pivot.set(SUN_DISC.x, SUN_DISC.y);
						layer.position.set(SUN_DISC.x, SUN_DISC.y);
						layer.rotation = g.rays;
					}
				};
			} else {
				const { x, y, r } = ORB_GLASS,
					glass = grid(x - r, y - r, x + r, y + r, 9, 9),
					calm = glass.positions.slice(),
					flame = new Mesh({ geometry: glass, texture: part }),
					hot = new Mesh({ geometry: glass, texture: part });
				hot.blendMode = 'add';
				extra.addChild(flame, hot);
				act = (g) => {
					const live = glass.positions;
					for (let v = 0; v < live.length; v += 2) {
						const u = (calm[v] - x) / r,
							w = (calm[v + 1] - y) / r,
							hold = Math.max(0, 1 - u * u - w * w);
						live[v] = calm[v] + Math.sin(w * 4 + g.phase * 34) * g.flame * hold * 1.5;
						live[v + 1] = calm[v + 1] - Math.sin(u * 3 + g.phase * 26) * g.flame * hold;
					}
					glass.getBuffer('aPosition').update();
					hot.alpha = 0.15 + 0.35 * Math.abs(Math.sin(g.phase * 21));
				};
			}
		}
		symbol.addChild(body);
		// The eye's lid and iris cover the flash (it carries the painted iris); other parts glow under it.
		if (name === 'SACRED_EYE') symbol.addChild(flash, extra!, sweep);
		else if (extra) symbol.addChild(extra, flash, sweep);
		else symbol.addChild(flash, sweep);
		let acting = false;
		/** Poses the symbol `p` 0..1 through its act; 0 or 1 is the untouched rest picture. */
		function perform(p: number, strength: number) {
			const live = p > 0 && p < 1;
			if (!live && !acting) return;
			acting = live;
			const g = symbolGesture(name, p, strength),
				[px, py] = g.pivot;
			symbol.pivot.set(px, py);
			symbol.position.set((px - ICON.width / 2 + g.x) * unit, (py - ICON.height / 2 + g.y) * unit);
			symbol.scale.set(unit * g.scaleX, unit * g.scaleY);
			symbol.rotation = g.rotation;
			const points = geometry.positions;
			if (g.flap || g.jelly || g.bloom || !live) {
				for (let v = 0; v < points.length; v += 2) {
					const [x, y] = bend(name, g, rest[v], rest[v + 1]);
					points[v] = x;
					points[v + 1] = y;
				}
				geometry.getBuffer('aPosition').update();
			}
			flash.visible = g.flash > 0.01;
			flash.alpha = g.flash;
			if (extra) extra.visible = live;
			act?.(g);
			// The sun's own turn carries its light; a strip across turning rays would not line up.
			sweep.visible = live && name !== 'SUN_MEDALLION' && name !== 'SACRED_EYE' && !g.flap && !g.bloom && !g.jelly;
			if (sweep.visible)
				for (const { strip, width } of strips) {
					const at = -120 + p * 760,
						lean = 70,
						{ positions, uvs } = strip.geometry as MeshGeometry,
						clampX = (x: number) => Math.max(0, Math.min(ICON.width, x)),
						xs = [at - width / 2 + lean, at + width / 2 + lean, at - width / 2 - lean, at + width / 2 - lean];
					xs.forEach((x, i) => {
						positions[i * 2] = clampX(x);
						positions[i * 2 + 1] = i < 2 ? 0 : ICON.height;
						uvs[i * 2] = clampX(x) / ICON.width;
						uvs[i * 2 + 1] = i < 2 ? 0 : 1;
					});
					strip.geometry.getBuffer('aPosition').update();
					strip.geometry.getBuffer('aUV').update();
				}
		}
		const shape = () =>
			new Graphics().roundRect(-W / 2, -H / 2, W, H, TILE_RADIUS).fill(0xffffff);
		const glow = new Graphics();
		cardLayer.addChild(glow, card);
		art.addChild(symbol);
		const light = new Container(),
			clip = shape();
		const shine = new Sprite(bandTexture);
		shine.anchor.set(0.5);
		shine.width = W * 0.42;
		shine.height = H * 1.9;
		shine.rotation = 0.42;
		shine.blendMode = 'screen';
		light.addChild(shine);
		light.mask = clip;
		cardLayer.addChild(light, clip);
		// Stars that burst out of a paying symbol.
		const sparks = Array.from({ length: 7 }, (_, i) => {
			const star = new Graphics()
				.poly([0, -14, 3, -3, 14, 0, 3, 3, 0, 14, -3, 3, -14, 0, -3, -3])
				.fill(0xfff9ce);
			star.visible = false;
			art.addChild(star);
			return { star, angle: (i * Math.PI * 2) / 7 + 0.5, delay: (i % 3) * 0.07 };
		});
		let glowColor = -1;
		const transform = new Matrix();
		return {
			view,
			card: cardLayer,
			update(pose: GpuPose, age: number, reduced: boolean, color = 0xffde47) {
				const body = pose.actor.skeleton.findBone('body'),
					slot = pose.actor.skeleton.findSlot('body');
				if (!body || !slot) throw Error(`Missing symbol body: ${name}`);
				// Preserve landing / portal suction transforms and alpha from the original rig.
				transform.set(body.a, body.c, body.b, body.d, body.worldX, body.worldY);
				view.setFromMatrix(transform);
				view.alpha = slot.color.a * pose.actor.skeleton.color.a;
				slot.color.a = 0;
				const f = clusterFrame(age, reduced);
				perform(f.p, 1);
				shine.x = -W * 0.75 + (f.shineX + 110) / 520 * W * 1.5;
				light.alpha = f.active;
				for (const { star, angle, delay } of sparks) {
					const q = (f.p - 0.12 - delay) / 0.6;
					star.visible = q > 0 && q < 1;
					if (!star.visible) continue;
					const out = 1 - (1 - q) ** 3;
					star.position.set(Math.cos(angle) * W * (0.16 + 0.36 * out), Math.sin(angle) * H * (0.16 + 0.36 * out));
					star.scale.set(1.15 * Math.sin(Math.PI * q));
					star.rotation = q * 2.4;
				}
				if (glowColor !== color) {
					glowColor = color;
					// Rim sits ON the card edge (stroke centred 3 inside, so 1 unit outside at most):
					// centred 5 outside it reached 9 past each card and overlapped the neighbour's
					// rim across the ~14-unit cell gap (user, 2026-12-07).
					glow
						.clear()
						.roundRect(-W / 2 + 3, -H / 2 + 3, W - 6, H - 6, Math.max(2, TILE_RADIUS - 3))
						.stroke({ color, width: 8, alpha: 0.9 });
				}
				glow.alpha = f.active;
			},
			/** A small stir on a resting board. Call after `update`; 0 rests. */
			stir(p: number) {
				perform(p, IDLE_STRENGTH);
			},
			/** The symbol only: the board keeps the card until the next one replaces it. */
			destroy() {
				view.destroy({ children: true });
				geometry.destroy();
				for (const { strip } of strips) strip.geometry?.destroy();
			},
		};
	}
	return {
		create,
		destroy() {
			for (const t of textures) t.destroy(true);
		},
	};
}
export type ClusterSymbol = NonNullable<
	ReturnType<Awaited<ReturnType<typeof loadClusterSymbols>>['create']>
>;
