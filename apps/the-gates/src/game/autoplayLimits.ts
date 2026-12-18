/**
 * Autoplay stop limits as multiples of the per-spin cost (review 2026-12-17: autoplay offered only
 * a round count). The shared auto-bet machine enforces them through
 * stateBet.autoSpinsLossLimitAmount / autoSpinsSingleWinLimitAmount; Infinity means no limit.
 */
export const AUTOPLAY_LIMITS = [5, 10, 25, 50, 100, Infinity] as const;
export type AutoplayLimit = (typeof AUTOPLAY_LIMITS)[number];
export const NO_LIMIT_MARK = '∞';

export function autoplayLimitAt(index: number): AutoplayLimit {
	const i = Math.round(Number.isFinite(index) ? index : AUTOPLAY_LIMITS.length - 1);
	return AUTOPLAY_LIMITS[Math.max(0, Math.min(AUTOPLAY_LIMITS.length - 1, i))];
}
export const autoplayLimitLabel = (limit: number) =>
	Number.isFinite(limit) ? `${limit}×` : NO_LIMIT_MARK;
/** Balance amount the machine compares against; never a non-positive limit. */
export function autoplayLimitAmount(limit: number, spinCost: number) {
	if (!Number.isFinite(limit) || !(spinCost > 0)) return Infinity;
	return limit * spinCost;
}
