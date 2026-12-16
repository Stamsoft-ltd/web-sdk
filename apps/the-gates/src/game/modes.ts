import { MATH_COSTS } from './mathContract.ts';
export type MathMode = keyof typeof MATH_COSTS;
export const ONE_SHOT_MODES = ['BONUS', 'SUPER', 'MYSTERY', 'MYSTERY_EXTREME'] as const;
export const PERSISTENT_MODES = ['CHANCE', 'FEATURE', 'DEGEN'] as const;
export const isPersistentMode = (mode: string) => (PERSISTENT_MODES as readonly string[]).includes(mode);
export const isOneShotMode = (mode: string) => (ONE_SHOT_MODES as readonly string[]).includes(mode);
export const MODE_OPTIONS = (Object.keys(MATH_COSTS) as MathMode[]).filter((mode) => mode !== 'BASE');

/** Resolve only published IDs; inherited object keys are not game modes. */
export function canonicalMode(value: unknown): MathMode | null {
	if (typeof value !== 'string') return null;
	const mode = value.toUpperCase();
	return Object.hasOwn(MATH_COSTS, mode) ? mode as MathMode : null;
}

/** Historical replays retain the RGS's recorded cost; current costs are the fallback. */
export function replayModeCost(value: unknown, recordedCost?: number): number {
	if (typeof recordedCost === 'number' && Number.isFinite(recordedCost) && recordedCost > 0)
		return recordedCost;
	return MATH_COSTS[canonicalMode(value) ?? 'BASE'];
}
