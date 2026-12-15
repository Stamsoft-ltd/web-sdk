import type { BookEvent } from './contract';
/** Authoritative flags plus visible board shape. No RNG or payout decisions here. */
export function isMysteryEntry(e: Extract<BookEvent, { type: 'reveal' }>) {
	if (
		e.mysteryEntry !== true ||
		e.spinId !== 0 ||
		e.cascadeIndex !== 0 ||
		e.gameType !== 'basegame'
	)
		return false;
	if (e.anticipation?.join(',') !== '0,0,1,1,1,1') return false;
	const counts = e.board.map((col) => col.filter((cell) => cell?.name === 'KEY').length);
	const total = counts.reduce((a, b) => a + b, 0);
	return (
		counts.length === 6 &&
		counts[0] === 1 &&
		counts[1] === 1 &&
		counts.every((n) => n <= 1) &&
		total >= 2 &&
		total <= 5 &&
		(total === 2 || counts[5] === 1)
	);
}
