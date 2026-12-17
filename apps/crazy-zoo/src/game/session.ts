import type * as Requests from 'rgs-requests';
import { bookScale, costs, modeOf, modes, readEvents, type Mode, type Round } from './contract.ts';
import demo from './demo.json' with { type: 'json' };

// Vite folds this at build time. Node contract tests have no Vite environment.
export const studio = import.meta.env?.MODE === 'studio';
export const fixtures: typeof demo = studio
	? {
			base: [],
			boost: [],
			scatter: [],
			gemfall: [],
			stoneheart: [],
			mystery: [],
		}
	: demo;
export const MICRO = 1_000_000;
type API = Pick<
	typeof Requests,
	'requestAuthenticate' | 'requestBet' | 'requestReplay' | 'requestEndRound' | 'requestEndEvent'
>;
type RemoteRound = {
	state?: unknown;
	events?: unknown;
	active?: boolean;
	mode?: unknown;
	event?: unknown;
	amount?: number;
	roundID?: unknown;
	betID?: unknown;
};
type Wallet = { amount: number; currency: string };
const positive = (n: unknown): n is number =>
	typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
const required = (q: URLSearchParams, key: string) => {
	const v = q.get(key);
	if (!v) throw Error('Missing ' + key);
	return v;
};

export function demoRound(mode: Mode, amount: number, index: number): Round {
	const book = fixtures[mode][index];
	if (!book) throw Error('Showcase unavailable');
	return {
		mode,
		amount,
		id: String(book.id),
		events: readEvents(book.events, book.payoutMultiplier),
		active: false,
		start: 0,
	};
}

function remote(data: RemoteRound, mode: Mode, amount: number, resume = false): Round {
	const events = readEvents(data.state ?? data.events);
	const start = resume ? Number(data.event ?? 0) : 0;
	if (!Number.isInteger(start) || start < 0 || start > events.length || !positive(amount))
		throw Error('Invalid round metadata');
	if (data.mode && modeOf(data.mode) !== mode) throw Error('RGS mode mismatch');
	return {
		events,
		mode,
		amount,
		id: String(data.betID ?? data.roundID ?? ''),
		active: data.active === true,
		start,
	};
}

export function winMicro(round: Round, total: number) {
	return Math.round((round.amount * total) / bookScale);
}

export async function connect(q: URLSearchParams, api: API) {
	const session = {
		kind: 'demo' as 'demo' | 'live' | 'replay',
		levels: [100000, 200000, 500000, MICRO, 2 * MICRO, 5 * MICRO, 10 * MICRO],
		amount: MICRO,
		balance: null as number | null,
		currency: '',
		available: modes,
		pending: null as Round | null,
		fast: true,
		skip: true,
		minMs: 0,
		social: q.get('social') === 'true',
	};
	function wallet(b?: Wallet) {
		if (!b || !Number.isSafeInteger(b.amount) || b.amount < 0 || !b.currency)
			throw Error('Invalid RGS balance');
		session.balance = b.amount;
		session.currency = b.currency;
	}
	const replay = q.get('replay') === 'true';
	const live = studio || q.has('sessionID') || q.has('rgs_url');
	const rgsUrl =
		live || replay
			? required(q, 'rgs_url')
					.replace(/^https?:\/\//, '')
					.replace(/\/$/, '')
			: '';
	const language = q.get('lang') || 'en';
	const auth = { rgsUrl, sessionID: live && !replay ? required(q, 'sessionID') : '' };
	if (replay) {
		session.kind = 'replay';
		const mode = modeOf(required(q, 'mode'));
		const param = (key: string) => encodeURIComponent(required(q, key));
		const result = await api.requestReplay({
			rgsUrl,
			mode,
			language,
			game: param('game'),
			event: param('event'),
			version: param('version'),
		});
		if (result.error) throw Error('Replay unavailable');
		session.currency = result.balance?.currency || result.currency || q.get('currency') || '';
		session.amount = Number(q.get('amount') ?? result.amount ?? MICRO);
		session.pending = { ...remote(result, mode, session.amount), active: false };
		session.available = [mode];
	} else if (live) {
		session.kind = 'live';
		const result = await api.requestAuthenticate({ ...auth, language });
		if (result.error || !result.config) throw Error('Authentication failed');
		wallet(result.balance);
		const c = result.config;
		const j = c.jurisdiction;
		session.social ||= !!j?.socialCasino;
		session.fast = !j?.disabledTurbo;
		session.skip = !j?.disabledSlamstop;
		session.minMs = Math.max(0, j?.minimumRoundDuration || 0);
		session.levels = [...new Set(c.betLevels?.filter(positive))].sort((a, b) => a - b);
		if (!session.levels.length) throw Error('RGS returned no play levels');
		session.amount = session.levels.includes(c.defaultBetLevel!)
			? c.defaultBetLevel!
			: session.levels[0];
		const offers = Object.entries(c.betModes ?? {}).map(([name, value]) => ({
			name: (value.mode ?? name).toLowerCase(),
			cost: value.costMultiplier,
		}));
		session.available = modes.filter((m) => {
			const offer = offers.find((o) => o.name === m);
			return (
				(!offers.length || !!offer) &&
				(offer?.cost === undefined || offer.cost === costs[m]) &&
				(!j?.disabledBuyFeature || m === 'base')
			);
		});
		if (!session.available.length) throw Error('No matching Crazy Zoo modes');
		const r = result.round;
		if (r?.active) session.pending = remote(r, modeOf(r.mode), r.amount!, true);
	}
	let outstanding: Round | null = session.pending?.active ? session.pending : null;
	let busy = false;
	return {
		session,
		async play(mode: Mode, amount: number, index = 0) {
			if (
				busy ||
				outstanding ||
				replay ||
				!session.available.includes(mode) ||
				!session.levels.includes(amount)
			)
				throw Error('Play unavailable');
			if (!live) return demoRound(mode, amount, index);
			if (session.balance! < amount * costs[mode]) throw Error('Insufficient balance');
			busy = true;
			// A failed request may have been accepted. Keep controls locked until re-authentication.
			const response = await api.requestBet({
				...auth,
				mode,
				currency: session.currency,
				amount: amount / MICRO,
			});
			if (response.error || !response.round || typeof response.round.active !== 'boolean')
				throw Error('Play failed');
			const round = remote(response.round, mode, amount);
			wallet(response.balance);
			if (round.active) outstanding = round;
			busy = false;
			return round;
		},
		async checkpoint(round: Round, eventIndex: number) {
			if (round === outstanding && !busy) {
				const res = await api.requestEndEvent({ ...auth, eventIndex });
				if (res.error) throw Error('Checkpoint failed');
			}
		},
		async settle(round: Round) {
			if (!round.active) return;
			if (busy || round !== outstanding) throw Error('No active round');
			busy = true;
			const res = await api.requestEndRound(auth);
			if (res.error) throw Error('Settlement failed');
			wallet(res.balance);
			outstanding = null;
			busy = false;
		},
	};
}
