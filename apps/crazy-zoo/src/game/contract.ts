import config from './config.json' with { type: 'json' };

export const { costs, bookScale, maxWin, paytable, bands, rtp } = config;
export type Mode = keyof typeof costs;
export const modes = Object.keys(costs) as Mode[];
export const names: Record<Mode, string> = {
	base: 'Base Game',
	boost: 'Bonus Boost',
	scatter: 'Scatter Spins',
	gemfall: 'Gemfall',
	stoneheart: 'Stoneheart',
	mystery: 'Mystery Buy',
};
export const animals = [
	'parrot',
	'snake',
	'kangaroo',
	'giraffe',
	'chameleon',
	'hedgehog',
	'lion',
	'monkey',
	'elephant',
] as const;
export type Animal = (typeof animals)[number];
export type SymbolName = keyof typeof paytable | 'gate' | 'wild' | 'super' | 'epic' | 'gorilla';
export type Tier = 'gemfall' | 'stoneheart' | 'epic' | 'parrot';
export type Tile = {
	pos: number;
	kind: Animal | 'coin';
	face?: number;
	amount?: number;
	multiplier?: number;
};
type Wild = { pos: number; multiplier: number };
type Award = {
	positions?: number[];
	symbol?: SymbolName;
	multiplier?: number;
	raw: number;
	win: number;
};
export type BookEvent = { index: number; roundIndex: number } & (
	| { type: 'spinStart' }
	| {
			type: 'reveal';
			gameType: 'basegame' | 'freegame';
			board: SymbolName[];
			marks: number[];
			cascade: number;
			wilds: Wild[];
			gates: number[];
	  }
	| { type: 'winInfo'; kind: 'cluster' | 'coins'; wins: Award[]; totalWin: number }
	| { type: 'gorilla'; pos: number; marks: number[] }
	| { type: 'coinReveal'; reason: 'wave' | 'expand' | 'refill'; tiles: Tile[] }
	| {
			type: 'animal';
			animal: Animal;
			pos: number;
			expand: number[];
			refill: number[];
			changes: Tile[];
			copied?: number[];
			gates?: number[];
			spins?: number;
	  }
	| { type: 'gateSettlement'; subtotal: number; multiplier: number; gates: number[] }
	| { type: 'freeSpinTrigger'; tier: Tier; spins: number; wilds: Wild[] }
	| { type: 'enterBonus'; tier: Tier }
	| { type: 'updateFreeSpin'; played: number; remaining: number }
	| {
			type: 'freeSpinRetrigger';
			added: number;
			remaining: number;
			source: 'parrot' | 'wild';
			pos?: number;
	  }
	| { type: 'freeSpinEnd'; amount: number; capped: boolean }
	| { type: 'setWin' | 'setTotalWin' | 'finalWin'; amount: number }
);
export type Round = {
	events: BookEvent[];
	id: string;
	mode: Mode;
	amount: number;
	active: boolean;
	start: number;
};

export function modeOf(value: unknown) {
	const key = String(value).toLowerCase() as Mode;
	if (!modes.includes(key)) throw Error('Unsupported Crazy Zoo mode');
	return key;
}

const symbols = new Set([...Object.keys(paytable), 'gate', 'wild', 'super', 'epic', 'gorilla']);
const cell = (p: number) => Number.isInteger(p) && p >= 0 && p < 54;
const amount = (n: number) => Number.isSafeInteger(n) && n >= 0;
const validTile = (t: Tile) =>
	cell(t.pos) &&
	(t.kind === 'coin'
		? amount(t.amount!)
		: animals.includes(t.kind) && (t.amount === undefined || amount(t.amount)));

// Validate before playback, including the prefix skipped on a resumed round.
// Book payouts are centi-multipliers. RGS payoutMultiplier is NOT a book amount.
export function readEvents(state: unknown, bookPayout?: number): BookEvent[] {
	if (!Array.isArray(state) || state[0]?.type !== 'spinStart' || state.at(-1)?.type !== 'finalWin')
		throw Error('Incomplete Crazy Zoo round');
	let total = 0,
		revealed = false,
		checkpoint = 0,
		spin = 0;
	const events = state as BookEvent[];
	for (const [i, e] of events.entries()) {
		const check = (ok: boolean) => {
			if (!ok) throw Error('Invalid ' + e.type + ' event at ' + i);
		};
		check(e.index === i && e.roundIndex === spin + (e.type === 'updateFreeSpin' ? 1 : 0));
		switch (e.type) {
			case 'spinStart':
				check(i === 0);
				break;
			case 'reveal':
				check(
					e.board.length === 54 &&
						e.board.every((s) => symbols.has(s)) &&
						e.marks.every(cell) &&
						e.wilds.every((w) => cell(w.pos)) &&
						e.gates.every(amount),
				);
				revealed = true;
				break;
			case 'winInfo':
				check(
					e.wins.every(
						(w) =>
							amount(w.win) && w.win <= w.raw && (e.kind === 'coins' || !!w.positions?.every(cell)),
					) && e.totalWin === e.wins.reduce((sum, w) => sum + w.win, 0),
				);
				total += e.totalWin;
				check(total <= maxWin * bookScale);
				break;
			case 'gorilla':
				check(cell(e.pos) && e.marks.every(cell));
				break;
			case 'coinReveal':
				check(e.tiles.every(validTile));
				break;
			case 'animal':
				check(
					animals.includes(e.animal) &&
						cell(e.pos) &&
						e.changes.every(validTile) &&
						e.refill.every(cell) &&
						e.expand.every(cell),
				);
				break;
			case 'gateSettlement':
				check(amount(e.subtotal) && e.gates.every(amount) && e.multiplier > 0);
				break;
			case 'freeSpinTrigger':
				check(e.spins > 0 && e.wilds.every((w) => cell(w.pos)));
				break;
			case 'enterBonus':
				check(['gemfall', 'stoneheart', 'epic', 'parrot'].includes(e.tier));
				break;
			case 'updateFreeSpin':
				spin++;
				check(e.played === spin && amount(e.remaining));
				break;
			case 'freeSpinRetrigger':
				check(e.added > 0 && amount(e.remaining));
				break;
			case 'freeSpinEnd':
				check(amount(e.amount));
				break;
			case 'setTotalWin':
				checkpoint = e.amount;
				check(e.amount === total);
				break;
			case 'setWin':
				check(e.amount === total);
				break;
			case 'finalWin':
				check(
					revealed &&
						i === events.length - 1 &&
						checkpoint === total &&
						e.amount === total &&
						(bookPayout === undefined || bookPayout === total),
				);
				break;
			default:
				throw Error('Unknown Crazy Zoo event at ' + i);
		}
	}
	return events;
}
