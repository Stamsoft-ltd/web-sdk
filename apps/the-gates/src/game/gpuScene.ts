import { createLogoArt, fitLogoArt, pulseLogo, LOGO_ART } from './logoArt';
import {
	landingIntroFrame,
	ornamentDrop,
	landingExitFrame,
	interpolateBox,
	LANDING_EXIT_MS,
} from './entryMotion';
/** Scene-only GPU adapters. DOM hosts own semantics/input, never visible artwork. */
import {
	CanvasTextMetrics,
	Container,
	FillGradient,
	fontStringFromTextStyle,
	Graphics,
	Sprite,
	Text,
	Texture,
	Rectangle,
} from 'pixi.js';
import type { GpuEngine } from './gpuRenderer';
import { loadAssetImage } from './imageAssets';
import { UI_ART_ROOT, BASE_BACKGROUND, PORTRAIT_BASE_BACKGROUND, SYMBOL_ICONS } from './art';
import {
	fitWelcome,
	WELCOME_CARDS,
	SPLASH_GATES,
	SPLASH_TITLE,
	SPLASH_COPY,
	SPLASH_LOGO,
	SPLASH_PLATE,
	SPLASH_PORTRAIT_GATE,
	SPLASH_ROOT,
} from './welcome';
import { motionReduced } from './dialogMotion';
import {
	splashIdleWeight,
	captionPulse,
	gemGlints,
	starPoints,
} from './splashIdle';

import { fitSceneImage, type SceneBox } from './sceneLayout';
import { sceneArt, sceneLife } from './sceneLife';
import { canvasTexture, createSceneLife } from './gpuSceneLife';
import { createSplashLife, SPLASH_SYMBOLS } from './gpuSplashLife';
import { visualRect } from './visualRect';

function fitSprite(sprite: Sprite, box: SceneBox, cover = false) {
	const target = fitSceneImage(sprite.texture.width, sprite.texture.height, box, cover);
	sprite.position.set(target.x, target.y);
	sprite.width = target.width;
	sprite.height = target.height;
}
async function image(engine: GpuEngine, src: string, crop?: Rectangle) {
	const base = engine.texture(await loadAssetImage(src));
	return new Sprite(crop ? new Texture({ source: base.source, frame: crop }) : base);
}
/** A small SVG drawn at 6x its own size: its natural size (70 x 14 px) looked blurry on screen. */
async function vector(src: string) {
	const art = await loadAssetImage(src);
	return new Sprite(
		canvasTexture(Math.ceil(art.naturalWidth * 6), Math.ceil(art.naturalHeight * 6), (c) =>
			c.drawImage(art, 0, 0, c.canvas.width, c.canvas.height),
		),
	);
}
function text(value: string, size: number, color = 0xffffff, body = false) {
	const node = new Text({
		text: value,
		style: {
			fontFamily: body ? 'GatesBody, sans-serif' : 'GatesCartoon, sans-serif',
			fontSize: size,
			fontWeight: body ? '900' : 'normal',
			fill: color,
			align: 'center',
			stroke: body ? undefined : { color: 0x071b3e, width: 2, join: 'round' },
			wordWrap: true,
			wordWrapWidth: 320,
			breakWords: true,
			padding: 4,
		},
	});
	node.anchor.set(0.5);
	return node;
}
function labelFit(node: Text, value: string, size: number, width: number) {
	node.text = value;
	node.style.fontSize = size;
	node.style.wordWrapWidth = width;
	node.scale.set(1);
	node.scale.set(Math.min(1, width / Math.max(1, node.width)));
}

/** Splash v2 text shadow: 0 3px 4px rgba(0,0,0,.55). */
const SHADOW = { color: 0x000000, alpha: 0.55, blur: 4, distance: 3, angle: Math.PI / 2 };
/** Splash v2 gold title: #ffed99 → #ffc233 (55%) → #e58514, top to bottom, with the shadow. */
function goldTitle(node: Text) {
	node.style.stroke = { color: 0, width: 0 };
	// Gradient-filled text with style padding draws its glyphs a padding-width left of its box
	// (measured in pixi 8.8.1: "PRESS TO CONTINUE" sat ~7 px left of the plate; user, 2026-12-07).
	// No padding, and pull back half the shadow distance Pixi adds to the right of the box.
	node.style.padding = 0;
	node.pivot.x = -SHADOW.distance / 2;
	node.style.dropShadow = SHADOW;
	node.style.fill = new FillGradient({
			type: 'linear',
			start: { x: 0, y: 0 },
			end: { x: 0, y: 1 },
			colorStops: [
				{ offset: 0, color: '#ffed99' },
				{ offset: 0.55, color: '#ffc233' },
				{ offset: 1, color: '#e58514' },
			],
		textureSpace: 'local',
	});
}
let inkContext: CanvasRenderingContext2D | null | undefined;
/**
 * How far a one-line label's letters sit from the middle of its box (anchor 0.5). Pixi places the
 * baseline by the font's cached "|ÉqÅ" metrics, so a hand-tuned offset is only right for one font state.
 */
function inkOffset(node: Text) {
	inkContext ??= document.createElement('canvas').getContext('2d');
	if (!inkContext) return 0;
	const { fontProperties, height } = CanvasTextMetrics.measureText(node.text, node.style);
	inkContext.font = fontStringFromTextStyle(node.style);
	const ink = inkContext.measureText(node.text);
	return (
		fontProperties.ascent -
		(ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2 -
		height / 2 -
		// Pixi 8.8.1 draws padded text a padding-width up and left of its box.
		node.style.padding
	);
}
/** Undo that shift sideways, plus the half shadow Pixi adds to the right of the box. */
const centreShadowed = (node: Text) => (node.pivot.x = -(node.style.padding + SHADOW.distance / 2));
/** The living backdrop's clock: the splash hands it to the base game so clouds and boats carry on. */
let lifeClock = 40;
/** Background + game logo remain resident below the board, even during GPU overlays. */
export function createMainScene(
	engine: GpuEngine,
	host: HTMLElement,
	logoHost: HTMLElement,
	studioHost: HTMLElement,
	error: (error: unknown) => void,
) {
	const root = new Container(),
		backdrop = new Container(),
		logo = new Container(),
		studio = new Container();
	root.addChild(backdrop, logo, studio);
	let dead = false,
		current = '',
		request = 0;
	let pulseAge = 0;
	let idle = false,
		idleReduced = false,
		idleStartedAt = 0;
	let mainLogoBox: SceneBox = { x: 0, y: 0, width: 1, height: 1 };
	// Clouds, river, palms, fire (gpuSceneLife.ts). Its clock only runs while drawn: no jump after a pause.
	let life: (ReturnType<typeof createSceneLife> & { width: number; height: number }) | undefined;
	const layout = () => {
		const origin = engine.origin,
			bounds = visualRect(host),
			brand = visualRect(logoHost);
		const bg = backdrop.children[0] as Sprite | undefined;
		if (bg)
			fitSprite(
				bg,
				{
					x: bounds.left - origin.left,
					y: bounds.top - origin.top,
					width: bounds.width,
					height: bounds.height,
				},
				true,
			);
		if (bg && life) {
			life.root.position.copyFrom(bg.position);
			life.root.scale.set(bg.width / life.width, bg.height / life.height);
		}
		const studioBox = visualRect(studioHost);
		const wordmark = studio.children[0] as Sprite | undefined;
		const mark = studio.children[1] as Sprite | undefined;
		if (wordmark && mark) {
			const x = studioBox.left - origin.left,
				y = studioBox.top - origin.top;
			fitSprite(mark, { x, y, width: studioBox.width * 0.18, height: studioBox.height });
			fitSprite(wordmark, {
				x: x + studioBox.width * 0.2,
				y,
				width: studioBox.width * 0.8,
				height: studioBox.height,
			});
		}
		mainLogoBox = {
			x: brand.left - origin.left,
			y: brand.top - origin.top,
			width: brand.width,
			height: brand.height,
		};
		const badge = logo.children[0] as Container | undefined;
		if (badge) fitLogoArt(badge, mainLogoBox);
	};
	const stop = engine.register({
		root,
		priority: -10,
		underlay: true,
		layout,
		draw: (dt, now) => {
			const entering =
				!!engine.entry &&
				now - engine.entry.startedAt < (engine.entry.reduced ? 140 : LANDING_EXIT_MS);
			// While the splash fades out it owns the clock; follow it so both pictures match.
			if (life && entering && !engine.entry!.reduced) life.draw(lifeClock);
			else if (life && idle && !idleReduced) life.draw((lifeClock += dt));
			logo.visible = !entering;
			const badge = logo.children[0] as Container | undefined;
			const moving = idle && !idleReduced && !entering && !!badge;
			if (badge) fitLogoArt(badge, mainLogoBox);
			if (moving || entering || engine.entry)
				pulseAge = Math.max(0, now - (engine.logoPulseStartedAt ?? idleStartedAt));
			if (badge) pulseLogo(badge, pulseAge, idleReduced);
			return entering || moving || (!!life && idle && !idleReduced);
		},
	});
	void createLogoArt(engine)
		.then((badge) => {
			if (dead) {
				badge.destroy({ children: true });
				return;
			}
			logo.addChild(badge);
			engine.layout();
		})
		.catch(error);
	void Promise.all([
		vector(`${UI_ART_ROOT}studio-wordmark.svg`),
		vector(`${UI_ART_ROOT}studio-mark.svg`),
	])
		.then((nodes) => {
			if (dead) {
				for (const node of nodes) node.destroy();
				return;
			}
			studio.addChild(...nodes);
			engine.layout();
		})
		.catch(error);
	return {
		setIdle(enabled: boolean, reduced: boolean) {
			if (enabled === idle && reduced === idleReduced) return;
			idle = enabled;
			idleReduced = reduced;
			idleStartedAt = performance.now();
			engine.invalidate();
		},
		update(src: string) {
			if (src === current) {
				engine.layout();
				return;
			}
			current = src;
			const id = ++request;
			void image(engine, src)
				.then((sprite) => {
					if (dead || request !== id) {
						sprite.destroy();
						return;
					}
					life?.destroy();
					life = undefined;
					for (const child of backdrop.removeChildren()) child.destroy();
					backdrop.addChild(sprite);
					const art = sceneArt(src);
					if (art) {
						const { width, height } = sceneLife(art);
						life = Object.assign(createSceneLife(art, sprite.texture), { width, height });
						life.draw(lifeClock);
						backdrop.addChild(life.root);
					}
					engine.layout();
				})
				.catch(error);
		},
		resize: () => engine.layout(),
		destroy() {
			dead = true;
			life?.destroy();
			life = undefined;
			stop();
		},
	};
}

type EntryState = {
	active?: boolean;
	leavingAt?: number;
	logoTarget?: HTMLElement;
	width: number;
	height: number;
	slide: number;
	reduced: boolean;
	demo: boolean;
	translate: (key: string) => string;
};
/** Night-blue veil over the terrace: lighter than the design's 35-60% so the scene lives behind the gates. */
const dimTexture = () =>
	canvasTexture(8, 256, (c) => {
		const g = c.createLinearGradient(0, 0, 0, 256);
		g.addColorStop(0, 'rgba(8,10,40,.30)');
		g.addColorStop(0.55, 'rgba(8,10,34,.34)');
		g.addColorStop(1, 'rgba(5,5,20,.62)');
		c.fillStyle = g;
		c.fillRect(0, 0, 8, 256);
	});
export function createWelcomeScene(
	engine: GpuEngine,
	host: HTMLElement,
	error: (error: unknown) => void,
	ready: () => void = () => {},
) {
	const root = new Container(),
		content = new Container(),
		background = new Container(),
		cards = new Container();
	const pagination = new Graphics();
	const logoLayer = new Container(),
		cta = new Container();
	const continueText = text('', SPLASH_PLATE.size, 0xffffff),
		demoText = text('', 10, 0xffffff, true);
	goldTitle(continueText);
	continueText.style.wordWrap = false;
	root.addChild(background, content);
	content.addChild(cards, logoLayer, pagination, cta, demoText);
	// Splash v3 (Figma 11932:147953): each card is a group in its own local space (origin at the
	// card's top-left), so landscape places it 1:1 and portrait scales the same group to a column.
	const cardNodes = SPLASH_GATES.map((spec) => {
		const group = new Container(),
			title = text('', SPLASH_TITLE.size, 0xffffff),
			copy = new Text({
				text: '',
				style: {
					fontFamily: 'GatesBar, GatesBody, sans-serif',
					fontSize: SPLASH_COPY.size,
					fontWeight: '700',
					fill: 0xf5eddb,
					align: 'center',
					lineHeight: SPLASH_COPY.size * 1.3,
					wordWrap: true,
					wordWrapWidth: SPLASH_COPY.width,
					dropShadow: SHADOW,
					padding: 6,
				},
			});
		goldTitle(title);
		title.style.wordWrap = false;
		title.anchor.set(0.5, 0);
		copy.anchor.set(0.5, 0);
		title.position.set(spec.textX - spec.box.x, spec.titleY - spec.box.y);
		copy.position.set(spec.textX - spec.box.x, spec.copyY - spec.box.y);
		centreShadowed(copy);
		const figure = spec.figure ? text(spec.figure.text, 38, 0xfffaeb) : undefined;
		if (figure && spec.figure) {
			// Dark rim: the cream figure must read over the light rays.
			figure.style.stroke = { color: 0x3a1608, width: 5, join: 'round' };
			figure.style.dropShadow = SHADOW;
			figure.style.wordWrap = false;
			centreShadowed(figure);
		}
		cards.addChild(group);
		return {
			spec,
			group,
			title,
			copy,
			figure,
			// The art that hops when the last card lands: the illustration, else the figure.
			hopper: undefined as Container | undefined,
			hopperY: 0,
			baseX: 0,
			baseY: 0,
		};
	});
	let state: EntryState | undefined,
		dead = false;
	let introStartedAt = 0,
		introInstalled = false;
	content.visible = false;
	let logoBox: SceneBox = { x: 0, y: 0, width: 1, height: 1 };
	let backdrop: Sprite | undefined;
	const pictures: { sprite: Sprite; life: ReturnType<typeof createSceneLife>; width: number; height: number }[] = [];
	const dimArt = dimTexture(),
		dim = new Sprite(dimArt);
	let show: ReturnType<typeof createSplashLife> | undefined,
		button: ReturnType<ReturnType<typeof createSplashLife>['button']> | undefined;
	let shownSlide = -1,
		slideAt = 0;
	let logo: Container | undefined;
	const glints = new Graphics();
	let captionScale = 1,
		captionInk = 0;
	const layout = () => {
		if (!state) return;
		const { width, height, translate, slide, demo } = state;
		const fit = fitWelcome(width, height),
			{ portrait, scale } = fit;
		const origin = engine.origin;
		content.position.set(
			(width - fit.width * scale) / 2 - origin.left,
			(height - fit.height * scale) / 2 - origin.top,
		);
		content.scale.set(scale);
		if (pictures.length) {
			const picture = pictures[portrait ? 1 : 0];
			pictures.forEach((p) => (p.sprite.visible = p.life.root.visible = p === picture));
			backdrop = picture.sprite;
			fitSprite(backdrop, { x: -origin.left, y: -origin.top, width, height }, true);
			picture.life.root.position.copyFrom(backdrop.position);
			picture.life.root.scale.set(backdrop.width / picture.width, backdrop.height / picture.height);
			// The entrance eases back from a small zoom (see draw), about the middle of the screen.
			background.pivot.set(width / 2 - origin.left, height / 2 - origin.top);
			background.position.copyFrom(background.pivot);
			dim.position.set(-origin.left, -origin.top);
			dim.width = width;
			dim.height = height;
		}
		if (logo) {
			logoBox = portrait ? { x: 70, y: 8, width: 220, height: 165 } : { ...SPLASH_LOGO };
			fitLogoArt(logo, logoBox);
		}
		for (let i = 0; i < cardNodes.length; i++) {
			const card = cardNodes[i],
				box = card.spec.box;
			card.group.visible = !portrait || i === slide;
			const k = portrait ? SPLASH_PORTRAIT_GATE.width / box.width : 1;
			card.group.scale.set(k);
			card.baseX = portrait ? SPLASH_PORTRAIT_GATE.x : box.x;
			card.baseY = portrait ? SPLASH_PORTRAIT_GATE.y : box.y;
			card.group.position.set(card.baseX, card.baseY);
			labelFit(
				card.title,
				translate(WELCOME_CARDS[i].value).toUpperCase(),
				SPLASH_TITLE.size,
				SPLASH_TITLE.width,
			);
			card.copy.text = translate(WELCOME_CARDS[i].text);
			card.copy.scale.set(1);
			card.copy.scale.set(Math.min(1, (SPLASH_COPY.width + 20) / Math.max(1, card.copy.width)));
		}
		const plateScale = portrait ? 0.85 : 1;
		cta.scale.set(plateScale);
		cta.position.set(
			portrait ? fit.width / 2 : SPLASH_PLATE.x + SPLASH_PLATE.width / 2,
			portrait ? 558 : SPLASH_PLATE.y + SPLASH_PLATE.height / 2,
		);
		labelFit(continueText, translate('PRESS TO CONTINUE').toUpperCase(), SPLASH_PLATE.size, SPLASH_PLATE.width - 40);
		// Letters centred in the plate's blue fill, measured from the glyphs (user, 2026-12-22).
		captionScale = continueText.scale.x;
		captionInk = inkOffset(continueText);
		demoText.visible = demo;
		demoText.text = translate('DEMO');
		demoText.position.set(fit.width / 2, portrait ? 596 : 660);
		pagination.clear();
		if (portrait) {
			const firstX = 140;
			for (let i = 0; i < 3; i++)
				pagination
					.circle(firstX + i * 40, 516, 4.5)
					.fill(i === slide ? 0xffd500 : 0xffffff)
					.stroke({ color: 0x071f35, width: 1 });
		}
	};
	const stop = engine.register({
		root,
		overlay: host,
		priority: 40,
		layout,
		draw: (dt, now) => {
			if (!state || !logo) return false;
			if (!state.active || !introInstalled) {
				content.visible = false;
				return false;
			}
			content.visible = true;
			if (!introStartedAt) {
				introStartedAt = now;
				engine.logoPulseStartedAt = introStartedAt + (state.reduced ? 140 : 1250);
			}
			const leaving = !!state.leavingAt,
				elapsed = now - (state.leavingAt || introStartedAt || now);
			const intro = landingIntroFrame(
				leaving ? Math.max(0, state.leavingAt! - introStartedAt) : elapsed,
				state.reduced,
			);
			const exit = landingExitFrame(leaving ? elapsed : 0, state.reduced);
			const distance =
				state.height / content.scale.y + fitWelcome(state.width, state.height).height;
			// Caption idle starts once the entrance has landed and fades out fast on exit.
			const introAge = leaving ? state.leavingAt! - introStartedAt : elapsed,
				idle =
					splashIdleWeight(introAge - 1250, state.reduced) *
					(leaving ? Math.max(0, 1 - elapsed / 250) : 1);
			const reduced = state.reduced,
				// Gates drop in turn; when the third lands, the art inside them hops once as if the
				// ground was hit, then everything holds still (user, 2026-12-07).
				hop = ornamentDrop(leaving ? 99999 : elapsed, 0, reduced).hop;
			for (let i = 0; i < cardNodes.length; i++) {
				const card = cardNodes[i];
				const offset = reduced
					? 0
					: leaving
						? exit.cards[i] * distance
						: -intro.cards[i] * distance;
				card.group.position.set(card.baseX, card.baseY + offset);
				card.group.alpha = reduced ? (leaving ? exit.background : intro.alpha) : 1;
				if (card.hopper) card.hopper.y = card.hopperY - hop;
			}
			const portrait = state.width < state.height;
			if (!reduced) {
				if (!leaving) lifeClock += dt;
				pictures[portrait ? 1 : 0].life.draw(lifeClock);
			}
			background.scale.set(reduced ? 1 : 1 + 0.09 * (1 - Math.min(1, introAge / 1700)) ** 3);
			show?.draw(introAge - 1250, idle, reduced ? 0 : now - introStartedAt);
			show?.land(
				cardNodes.map((card, i) => ({
					x: card.baseX,
					y: card.baseY,
					width: card.spec.box.width * card.group.scale.x,
					height: card.spec.box.height * card.group.scale.y,
					age: reduced || leaving || !card.group.visible ? Infinity : elapsed - (i * 140 + 300),
				})),
			);
			const figure = cardNodes[1].figure;
			figure?.scale.set(1 + 0.045 * idle * Math.sin(now / 420));
			// Portrait turns to the next gate: it slides in instead of blinking.
			if (portrait) {
				if (state.slide !== shownSlide) {
					slideAt = shownSlide < 0 ? 0 : now;
					shownSlide = state.slide;
				}
				const p = reduced ? 1 : Math.min(1, (now - slideAt) / 320),
					card = cardNodes[state.slide];
				if (p < 1 && !leaving) {
					card.group.x = card.baseX + 60 * (1 - p) ** 3;
				}
			}
			pagination.alpha =
				cta.alpha =
				demoText.alpha =
					leaving ? exit.caption : intro.caption;
			const pulse = captionPulse(now);
			continueText.scale.set(captionScale * (1 + (pulse.scale - 1) * idle));
			continueText.y = SPLASH_PLATE.fillY - captionInk * continueText.scale.y;
			button?.draw(introAge - 1250, idle);
			if (show) show.logoRays.scale.set((logoBox.width * 2.1) / 1024);
			show?.logoRays.position.set(logoBox.x + logoBox.width / 2, logoBox.y + logoBox.height / 2);
			glints.clear();
			if (idle > 0)
				for (const glint of gemGlints(now)) {
					if (glint.size <= 0) continue;
					const size = glint.size * idle;
					glints.circle(glint.x, glint.y, 46 * size).fill({ color: 0xffffff, alpha: 0.3 * size });
					glints
						.poly(starPoints(glint.x, glint.y, 65 * size, glint.rotation))
						.fill({ color: 0xffffff, alpha: 0.95 * size });
				}
			background.alpha = leaving ? exit.background : 1;
			let from = { ...logoBox, y: logoBox.y - (reduced ? 0 : intro.logo * distance) };

			if (leaving && state.logoTarget) {
				const rect = visualRect(state.logoTarget),
					origin = engine.origin;
				const target = fitSceneImage(LOGO_ART.width, LOGO_ART.height, {
					x: (rect.left - origin.left - content.x) / content.scale.x,
					y: (rect.top - origin.top - content.y) / content.scale.y,
					width: rect.width / content.scale.x,
					height: rect.height / content.scale.y,
				});
				from = interpolateBox(from, target, exit.logo);
			}
			fitLogoArt(logo, from);
			pulseLogo(logo, Math.max(0, now - (engine.logoPulseStartedAt ?? now)), reduced);
			logo.alpha = reduced ? (leaving ? exit.background : intro.alpha) : 1;
			return leaving ? !exit.done : !intro.done || !reduced;
		},
	});
	const art = (name: string) => image(engine, `${SPLASH_ROOT}${name}.webp`); // SPLASH_FILES
	const install = async () => {
		const [scenes, badge, plate, frames, panels, illus, icons] = await Promise.all([
			Promise.all([image(engine, BASE_BACKGROUND), image(engine, PORTRAIT_BASE_BACKGROUND)]),
			createLogoArt(engine),
			art('continue-plate'),
			Promise.all(SPLASH_GATES.map((g) => art(g.frame))),
			Promise.all(SPLASH_GATES.map((g) => (g.panel ? art(g.panel.src) : Promise.resolve(undefined)))),
			Promise.all(SPLASH_GATES.map((g) => (g.illus ? art(g.illus.src) : Promise.resolve(undefined)))),
			Promise.all(SPLASH_SYMBOLS.map((name) => image(engine, SYMBOL_ICONS[name]))),
			// Canvas text keeps whatever face is ready when first drawn: load the copy face first.
			document.fonts.load(`700 ${SPLASH_COPY.size}px GatesBar`).catch(() => []),
			// The gate multiplier face is only ever drawn on canvas: have it ready before the first gate.
			document.fonts.load('64px GatesMultiplier').catch(() => []),
		]);
		if (dead) {
			for (const node of [...scenes, plate, ...frames, ...panels, ...illus, ...icons]) node?.destroy();
			badge.destroy({ children: true });
			return;
		}
		scenes.forEach((sprite, i) => {
			const scene = { name: 'base', portrait: i === 1 } as const,
				{ width, height } = sceneLife(scene),
				life = createSceneLife(scene, sprite.texture);
			life.draw(lifeClock);
			pictures.push({ sprite, life, width, height });
			background.addChild(sprite, life.root);
		});
		background.addChild(dim);
		show = createSplashLife(SPLASH_GATES, {
			medallion: illus[1]!.texture,
			key: illus[2]!,
			icons: Object.fromEntries(SPLASH_SYMBOLS.map((name, i) => [name, icons[i].texture])),
		});
		for (const icon of icons) icon.destroy();
		illus[1]!.destroy();
		content.addChildAt(show.logoRays, 0);
		logo = badge;
		logoLayer.addChild(badge);
		badge.addChild(glints);
		plate.anchor.set(0.5);
		plate.width = SPLASH_PLATE.width;
		plate.height = SPLASH_PLATE.height;
		button = show.button(SPLASH_PLATE.width - 22, 47, SPLASH_PLATE.fillY);
		cta.addChild(button.back, plate, continueText, button.shine, button.hole);
		const place = (node: Sprite, spec: { x: number; y: number; width: number; height: number }, box: { x: number; y: number }) => {
			node.position.set(spec.x - box.x, spec.y - box.y);
			node.width = spec.width;
			node.height = spec.height;
		};
		cardNodes.forEach((card, i) => {
			const { box, panel } = card.spec,
				gate = show!.gates[i],
				backing = panels[i];
			frames[i].width = box.width;
			frames[i].height = box.height;
			if (backing && panel) place(backing, panel, box);
			// The picture hops with its window's clip in place, so nothing spills over the frame.
			const picture = new Container();
			picture.addChild(gate.scene, gate.sparks);
			if (card.figure) {
				card.figure.position.set(gate.cx, gate.cy - inkOffset(card.figure));
				picture.addChild(card.figure);
			}
			card.hopper = picture;
			card.group.addChild(frames[i], ...(backing ? [backing] : []), gate.hole, picture, card.title, card.copy, gate.outline, gate.shine);
		});
		content.addChildAt(show.dust, content.getChildIndex(cards) + 1);
		introInstalled = true;
		engine.layout();
		ready();
	};
	void install().catch(error);
	return {
		update(next: EntryState) {
			state = next;
			engine.layout();
		},
		destroy() {
			dead = true;
			for (const { life } of pictures) life.destroy();
			stop();
			// Their textures go after the sprites that draw them.
			show?.destroy();
			dimArt.destroy(true);
		},
	};
}

export function createLoadingScene(
	engine: GpuEngine,
	host: HTMLElement,
	installed: () => void = () => {},
) {
	const root = new Container(),
		shade = new Graphics(),
		fallback = new Graphics(),
		brand = new Container();
	root.addChild(fallback, shade, brand);
	let dead = false,
		progress = 0,
		base: Sprite | undefined,
		portrait: Sprite | undefined,
		p: Sprite | undefined,
		frames: Texture[] = [],
		word: Sprite | undefined,
		// Shown fill eases toward real progress so the mark fills instead of jumping frames.
		shown = 0,
		lastDraw = 0,
		installedAt = 0;
	const layout = () => {
		const { width, height } = engine.app.screen;
		fallback.clear().rect(0, 0, width, height).fill(0x0c2340);
		if (base && portrait) {
			base.visible = width >= height;
			portrait.visible = width < height;
			fitSprite(width < height ? portrait : base, { x: 0, y: 0, width, height }, true);
		}
		// Never shade the bare fallback: that read as a black flash before the art arrived.
		shade.clear();
		if (base) shade.rect(0, 0, width, height).fill({ color: 0x000000, alpha: 0.62 });
		// McSchmutzo's ten native fill frames, selected by real asset progress.
		const size = Math.max(58, Math.min(108, width * 0.08)),
			gap = Math.max(10, Math.min(26, width * 0.018)),
			wordWidth = size * 2.65,
			w = size + gap + wordWidth;
		// Pivot at the centre so the idle breath scales the lock-up in place.
		brand.pivot.set(w / 2, size / 2);
		brand.position.set(width / 2, height / 2);
		if (p && word) {
			p.texture = frames[Math.min(9, Math.round(shown * 9))];
			p.position.set(0, 0);
			p.width = size;
			p.height = size;
			word.width = wordWidth;
			word.height = (word.width * 49.117) / 237.479;
			word.position.set(size + gap, (size - word.height) / 2);
		}
	};
	const stop = engine.register({
		root,
		overlay: host,
		priority: 50,
		layout,
		draw: (_dt, now) => {
			if (!p) return !dead;
			const reduced = motionReduced(),
				step = lastDraw ? now - lastDraw : 0;
			lastDraw = now;
			shown = reduced ? progress : shown + (progress - shown) * (1 - Math.exp(-step / 160));
			if (Math.abs(progress - shown) < 0.002) shown = progress;
			const frame = frames[Math.min(9, Math.round(shown * 9))];
			if (p.texture !== frame) p.texture = frame;
			installedAt ||= now;
			const age = now - installedAt;
			brand.alpha = reduced ? 1 : Math.min(1, age / 320);
			const breath = reduced ? 0 : Math.sin((age / 1500) * Math.PI * 2) * 0.03;
			brand.scale.set(1 + breath);
			return !dead && !reduced;
		},
	});
	void Promise.all([
		image(engine, BASE_BACKGROUND),
		image(engine, PORTRAIT_BASE_BACKGROUND),
		...Array.from({ length: 10 }, (_, i) =>
			image(engine, `./assets/the-gates/loading/frame-0${i}.webp`),
		),
		image(engine, './assets/the-gates/loading/press-play-wordmark.webp'),
	])
		.then(([wide, tall, ...marks]) => {
			const wordmark = marks.pop()!;
			const mark = marks[0];
			if (dead) {
				for (const node of [wide, tall, ...marks, wordmark]) node.destroy();
				return;
			}
			base = wide;
			portrait = tall;
			frames = marks.map((node) => node.texture);
			for (const node of marks.slice(1)) node.destroy();
			p = mark;
			word = wordmark;
			root.addChildAt(wide, 1);
			root.addChildAt(tall, 2);
			brand.addChild(mark, wordmark);
			engine.layout();
			engine.invalidate();
			installed();
		})
		.catch((error) => console.warn('Loading artwork unavailable', error));
	return {
		update(next: number) {
			progress = Math.max(0, Math.min(1, next));
			engine.invalidate();
		},
		destroy() {
			dead = true;
			stop();
		},
	};
}
