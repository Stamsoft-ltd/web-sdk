import type { Reward } from './contract';

/** Operation is visible before settlement; never infer it from the awarded total. */
export function multiplierRewardText(reward: Reward) {
	if (!('value' in reward)) return null;
	return reward.kind === 'addMultiplier' ? `+${reward.value}×` : `×${reward.value}`;
}

/**
 * "+N×" on the portal plaque (Figma 11901:24242): the 64px label at this scale puts the cream
 * digits ~36 rig units tall, 39% of the 92.7-unit plaque, as in the design. Long values shrink
 * to PLAQUE_TEXT_MAX_WIDTH and the plaque widens around them.
 */
export const PLAQUE_TEXT_FIT = 0.8;
export const PLAQUE_TEXT_MAX_WIDTH = 168;

export function rewardVisual(reward: Reward | null | undefined) {
	if (reward?.kind === 'multiplyMultiplier')
		return { fill: 0xd2f8ff, accent: 0x39c8ff, background: 0x163a96, badge: 'diamond' as const };
	if (reward?.kind === 'addMultiplier')
		// Figma 11901:24242: cream lettering with a gold outline on the blue plaque.
		return { fill: 0xfbefd3, accent: 0xe8ac48, background: 0x1d4fc0, badge: 'rounded' as const };
	return { fill: 0xfff6ae, accent: 0xffe24a, background: 0x331346, badge: null };
}

/** Both variants share the existing bounded clock and arrival time. */
export function rewardMotion(
	kind: Reward['kind'] | undefined,
	age: number,
	progress = 0,
	reduced = false,
) {
	if (reduced || (kind !== 'addMultiplier' && kind !== 'multiplyMultiplier'))
		return { scale: 1, y: 0, rotation: 0, flightRotation: 0 };
	const t = Math.max(0, Math.min(1, age / 500)),
		p = Math.max(0, Math.min(1, progress));
	return kind === 'addMultiplier'
		? {
				scale: 1 + Math.sin(t * Math.PI) * 0.08,
				y: -12 * Math.sin(t * Math.PI),
				rotation: 0,
				flightRotation: 0,
			}
		: {
				scale: 1 + Math.sin(t * Math.PI * 2) * 0.12,
				y: 0,
				rotation: Math.sin(t * Math.PI * 2) * 0.12,
				flightRotation: Math.sin(p * Math.PI * 2) * 0.28,
			};
}
