import { isPersistentMode } from './modes.ts';
import { COSTS, type Mode } from './contract.ts';

/** Display only. Wagers and win multipliers always retain their base-bet units. */
export const hudBetAmount = (baseBet: number, mode: Mode) =>
	baseBet * (isPersistentMode(mode) ? COSTS[mode] : 1);
/** Narrow bet column: a long whole amount goes without its empty decimals ($1,000.00 -> $1,000) and reads bigger. */
export const shortWholeAmount = (text: string) =>
	text.length > 7 ? text.replace(/(\d)[.,]00(?!\d)/, '$1') : text;
