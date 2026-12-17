import {
	bookScale,
	maxWin,
	type BookEvent,
	type Tile,
	type SymbolName,
	type Tier,
} from './contract.ts';

export const initial = (board: SymbolName[] = []) => ({
	board,
	marks: [] as number[],
	highlight: [] as number[],
	tiles: {} as Partial<Record<number, Tile>>,
	wilds: {} as Record<number, number>,
	gates: [] as number[],
	total: 0,
	remaining: 0,
	spin: 0,
	tier: '' as Tier | '',
	message: 'Match 5 or more symbols',
	index: -1,
	active: -1,
});
export type Frame = ReturnType<typeof initial>;
export const title = (key: string) =>
	key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const positions = (tiles: Tile[]) => tiles.map((t) => t.pos);
const update = (tiles: Partial<Record<number, Tile>>, changes: Tile[]) => ({
	...tiles,
	...Object.fromEntries(changes.map((t) => [t.pos, t])),
});

// Pure, seekable presentation state. Never roll symbols or score a board here.
export function apply(prev: Frame, e: BookEvent): Frame {
	const state = { ...prev, index: e.index };
	switch (e.type) {
		case 'spinStart':
			return { ...initial(prev.board), index: 0, message: 'Spinning…' };
		case 'reveal':
			return {
				...state,
				board: e.board,
				marks: e.marks,
				tiles: {},
				active: -1,
				highlight: [],
				gates: e.gates,
				wilds: Object.fromEntries(e.wilds.map((w) => [w.pos, w.multiplier])),
				message: e.cascade
					? 'Tumble ' + e.cascade
					: e.roundIndex
						? 'Free spin ' + e.roundIndex
						: 'Spinning…',
			};
		case 'winInfo':
			return {
				...state,
				highlight: e.wins.flatMap((w) => w.positions ?? []),
				active: -1,
				message:
					(e.kind === 'cluster' ? 'Cluster' : 'Collection') + '  +' + e.totalWin / bookScale + '×',
			};
		case 'gorilla':
			return {
				...state,
				marks: e.marks,
				active: e.pos,
				highlight: e.marks,
				message: 'Gorilla • Coin feature',
			};
		case 'coinReveal':
			return {
				...state,
				tiles: update(prev.tiles, e.tiles),
				active: -1,
				highlight: positions(e.tiles),
				message: e.reason === 'wave' ? 'Revealing coins' : prev.message,
			};
		case 'animal':
			return {
				...state,
				active: e.pos,
				tiles: update(prev.tiles, e.changes),
				marks: [...new Set([...prev.marks, ...e.expand])],
				gates: e.gates ?? prev.gates,
				highlight: [...positions(e.changes), ...e.refill, ...e.expand, ...(e.copied ?? [])],
				message:
					title(e.animal) +
					(e.spins
						? '  +' + e.spins + ' spins'
						: e.gates
							? '  +1 per gate'
							: e.expand.length
								? '  +' + e.expand.length + ' tiles'
								: ''),
			};
		case 'gateSettlement':
			return {
				...state,
				gates: e.gates,
				active: -1,
				highlight: [],
				message: 'Coins ' + e.subtotal / bookScale + '×  •  Gates ' + e.multiplier + '×',
			};
		case 'freeSpinTrigger':
			return {
				...state,
				tier: e.tier,
				remaining: e.spins,
				message: title(e.tier) + '  •  ' + e.spins + ' free spins',
			};
		case 'enterBonus':
			return { ...state, tier: e.tier };
		case 'updateFreeSpin':
			return { ...state, spin: e.played, remaining: e.remaining };
		case 'freeSpinRetrigger':
			return {
				...state,
				remaining: e.remaining,
				message: title(e.source) + '  +' + e.added + ' free spins',
			};
		case 'freeSpinEnd':
			return { ...state, remaining: 0, message: 'Free spins complete' };
		case 'setTotalWin':
		case 'setWin':
			return { ...state, total: e.amount };
		case 'finalWin':
			return {
				...state,
				total: e.amount,
				highlight: [],
				active: -1,
				remaining: 0,
				message:
					e.amount === maxWin * bookScale
						? 'Max win! 25,000×'
						: e.amount
							? 'Round win  ' + e.amount / bookScale + '×'
							: 'No win • Play again',
			};
	}
}
export function restore(events: BookEvent[], count: number) {
	return events.slice(0, count).reduce(apply, initial());
}
export function duration(e: BookEvent) {
	switch (e.type) {
		case 'reveal':
			return e.cascade ? 300 : 440;
		case 'animal':
		case 'gorilla':
		case 'gateSettlement':
		case 'winInfo':
			return 550;
		case 'coinReveal':
			return 260;
		case 'freeSpinTrigger':
		case 'freeSpinRetrigger':
			return 800;
		default:
			return 0;
	}
}
