import { ART_ROOT, BASE_GATE_ROOT, MOTION_ROOT, PORTRAIT_ART_ROOT } from './art.ts';
import { BOARD_PORTAL_FILES, MULT_RING_FILES } from './multiplierRing.ts';
import { WIN_LAYERS, winLayerSrc } from './winLayers.ts';
import { loadAssetImage } from './imageAssets.ts';
import { loadRig } from './spine.ts';

/**
 * Background warm-up that starts once the splash is on screen (the player is reading it,
 * the network is idle). Playback waits for an animation's files before it starts, so a
 * cold first gate / big win / bonus shows as a pause; this removes that pause without
 * making the loader any longer.
 *
 * Two depths, to keep phones' memory in check:
 * - `decode`: fully loaded and decoded now, for what a first base spin can hit.
 * - `fetch`: bytes only, into the HTTP cache, for bonus tiers and rare wins. When one
 *   plays, its decode then reads from cache instead of the network.
 */
export type WarmStep =
	| { kind: 'rig'; name: string; atlas: string; root?: string }
	| { kind: 'image'; src: string }
	| { kind: 'rigFiles'; name: string; atlas: string; root: string }
	| { kind: 'file'; src: string };

const TIERS = ['normal', 'super', 'hidden'] as const;

export function warmupPlan(portrait: boolean): { decode: WarmStep[]; fetch: WarmStep[] } {
	const decode: WarmStep[] = [
		// A base gate can open on the very first spin.
		{ kind: 'rig', name: 'gate-base', atlas: 'gate-base', root: BASE_GATE_ROOT },
		{ kind: 'rig', name: 'WILD', atlas: 'symbols' },
		// Gate portal v6 art (Figma 11901:24242), drawn by every gate.
		...MULT_RING_FILES.map((src): WarmStep => ({ kind: 'image', src })),
		// The board's removal portal plays on the first winning spin.
		...Object.values(BOARD_PORTAL_FILES).map((src): WarmStep => ({ kind: 'image', src })),
		// The two win tiers a base spin reaches most often (layered art, decoded up front).
		...(['sweet', 'epic'] as const).flatMap((art) =>
			WIN_LAYERS[art].map((layer): WarmStep => ({ kind: 'image', src: winLayerSrc(art, layer.name) })),
		),
		{ kind: 'image', src: './assets/the-gates/win-coins/coin.png' },
	];
	const fetch: WarmStep[] = [];
	for (const tier of TIERS) {
		fetch.push(
			{ kind: 'file', src: `${ART_ROOT}backgrounds/${tier}-original.png` },
			{ kind: 'rigFiles', name: `bonus-${tier}`, atlas: `bonus-${tier}`, root: MOTION_ROOT },
			{ kind: 'rigFiles', name: `gate-${tier}`, atlas: `gate-${tier}`, root: MOTION_ROOT },
			{ kind: 'rigFiles', name: 'GUARDIAN_MASK', atlas: `symbols-${tier}`, root: MOTION_ROOT },
		);
		if (portrait)
			fetch.push(
				{ kind: 'file', src: `${PORTRAIT_ART_ROOT}${tier}-background.png` },
				{ kind: 'rigFiles', name: `gate-${tier}`, atlas: `gate-${tier}`, root: PORTRAIT_ART_ROOT },
			);
	}
	for (const art of ['wild', 'mythic', 'legendary', 'max'] as const)
		for (const layer of WIN_LAYERS[art])
			if (layer.name !== 'amount-plate') fetch.push({ kind: 'file', src: winLayerSrc(art, layer.name) });
	return { decode, fetch };
}

/** Page names listed in a Spine .atlas (lines that end in an image extension). */
export function atlasPages(text: string) {
	return text
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => /\.(png|webp|jpe?g|avif)$/i.test(line));
}

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

async function prefetch(src: string, signal: AbortSignal, get: Fetcher) {
	const url = new URL(src, document.baseURI).href;
	const response = await get(url, { signal, priority: 'low' } as RequestInit);
	if (!response.ok) throw new Error(`${response.status}: ${url}`);
	return response;
}

async function run(step: WarmStep, signal: AbortSignal, get: Fetcher) {
	if (step.kind === 'rig') await loadRig(step.name, step.atlas, step.root);
	else if (step.kind === 'image') await loadAssetImage(step.src);
	else if (step.kind === 'file') await (await prefetch(step.src, signal, get)).arrayBuffer();
	else {
		const atlasUrl = new URL(`${step.root}${step.atlas}.atlas`, document.baseURI).href;
		const [atlas] = await Promise.all([
			prefetch(atlasUrl, signal, get).then((r) => r.text()),
			prefetch(`${step.root}${step.name}.json`, signal, get).then((r) => r.arrayBuffer()),
		]);
		for (const page of atlasPages(atlas)) {
			if (signal.aborted) return;
			await (await prefetch(new URL(page, atlasUrl).href, signal, get)).arrayBuffer();
		}
	}
}

/** True when the player asked to save data or the link is slow (Network Information API). */
export function leanConnection(
	connection: { saveData?: boolean; effectiveType?: string } | undefined,
) {
	return !!connection?.saveData || /(^|-)2g$|^3g$/.test(connection?.effectiveType ?? '');
}

/** Runs the plan one step at a time; returns a stop function. Failures are only logged. */
export function startAssetWarmup(
	options: { portrait: boolean; lean?: boolean; get?: Fetcher } = { portrait: false },
) {
	const controller = new AbortController(),
		get = options.get ?? ((url, init) => fetch(url, init));
	const plan = warmupPlan(options.portrait);
	// Lean (data saver / slow link): warm what the first spin needs, skip the ~13 MB of
	// speculative bonus downloads.
	const steps = options.lean ? plan.decode : [...plan.decode, ...plan.fetch];
	const done = (async () => {
		for (const step of steps) {
			if (controller.signal.aborted) return;
			try {
				await run(step, controller.signal, get);
			} catch (error) {
				if (!controller.signal.aborted) console.warn('Asset warm-up skipped', step, error);
			}
		}
	})();
	return { stop: () => controller.abort(), done };
}
