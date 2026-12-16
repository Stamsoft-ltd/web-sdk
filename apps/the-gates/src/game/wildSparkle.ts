/**
 * An active (sticky) Wild stays alive on the board (user 2026-12-08: "make the stars around it
 * move or make it more alive"): small four-point stars drift slowly around the card on an
 * ellipse and twinkle out of phase, and the card's gold edge breathes. Positions are fractions
 * of the cell, centred on it, so the same frame fits every layout. Each cell gets its own phase
 * so neighbouring Wilds never sparkle in step.
 */
export const WILD_STAR_COUNT = 5;
/** One full orbit takes this long; slow enough to read as drifting, not spinning. */
export const WILD_ORBIT_MS = 9000;

export type WildStar = { x: number; y: number; size: number; alpha: number; rotation: number };

const hash = (key: string) => {
	let h = 2166136261;
	for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
	return ((h >>> 0) % 1000) / 1000;
};

export function wildSparkleFrame(age: number, key: string, reduced = false) {
	const seed = hash(key),
		t = Math.max(0, age);
	if (reduced) return { stars: [] as WildStar[], edge: 0.5 };
	const stars: WildStar[] = [];
	for (let i = 0; i < WILD_STAR_COUNT; i++) {
		const phase = seed + i / WILD_STAR_COUNT,
			angle = (t / WILD_ORBIT_MS + phase) * Math.PI * 2,
			// Twinkle: each star swells and fades on its own ~1.6-2.4 s beat.
			beat = 1600 + i * 200,
			tw = Math.sin(((t + phase * beat) / beat) * Math.PI * 2) * 0.5 + 0.5,
			radius = 0.36 + 0.06 * Math.sin(t / 1300 + i * 1.7);
		stars.push({
			x: Math.cos(angle) * radius,
			y: Math.sin(angle) * radius * 0.82,
			size: 0.035 + 0.05 * tw * tw,
			alpha: 0.25 + 0.75 * tw,
			rotation: angle * 0.5,
		});
	}
	return { stars, edge: 0.45 + 0.35 * (Math.sin((t / 1400 + seed) * Math.PI * 2) * 0.5 + 0.5) };
}
