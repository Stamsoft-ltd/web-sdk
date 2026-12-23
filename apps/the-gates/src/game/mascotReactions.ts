/**
 * Which reaction Sefi plays in the base game (mascotRig.ts draws them).
 *
 * Big Win > Keys > Spin. She can turn from any pose into any other, so a more important reaction takes
 * over at once; a less important one is dropped. Every round without a win makes her sad (user
 * 2026-12-23), every third one more deeply; that gives way to anything, and a new spin ends it.
 */
export type MascotReaction = 'bigwin' | 'keys' | 'spin' | 'sad' | 'loss';
const RANK: Record<MascotReaction, number> = { bigwin: 3, keys: 2, spin: 1, sad: 0, loss: 0 };
/** Fast and turbo rounds are shorter than the spin clip: react to one spin in this many. */
export const FAST_SPIN_EVERY = 3;
/** One losing round in this many gets the long sulk, never on fast / turbo rounds. */
export const LOSS_EVERY = 3;

export function createMascotReactions() {
	let playing: MascotReaction | null = null,
		sadNext = false,
		winArmed = false,
		keysArmed = false,
		lossArmed = false,
		fastSpins = 0,
		losses = 0;
	const start = (reaction: MascotReaction) => {
		if (!playing || RANK[reaction] > RANK[playing]) playing = reaction;
		return playing;
	};
	return {
		/** A base-game spin started. */
		spin(fast: boolean) {
			winArmed = keysArmed = lossArmed = true;
			sadNext = false;
			if (playing === 'sad' || playing === 'loss') playing = null;
			if (!fast) fastSpins = 0;
			else if (fastSpins++ % FAST_SPIN_EVERY) return playing;
			return start('spin');
		},
		/** Key symbols are on the board and it has stopped; once per spin. Skipped if a win comes next. */
		keys(winNext = false) {
			if (!keysArmed) return playing;
			keysArmed = false;
			if (winNext) return playing;
			return start('keys');
		},
		/** The first win of the spin. */
		win() {
			lossArmed = false;
			if (!winArmed) return playing;
			winArmed = false;
			return start('bigwin');
		},
		/** The round is over and paid nothing. */
		lost(fast: boolean) {
			if (!lossArmed) return playing;
			lossArmed = false;
			// Excited about the Keys first, then sees that they were not enough.
			if (playing === 'keys') sadNext = true;
			// A fast round is over before the key is caught.
			else if (!(fast && playing === 'spin')) playing = fast || ++losses % LOSS_EVERY ? 'sad' : 'loss';
			return playing;
		},
		/** `reaction` finished; ignored if another one has replaced it meanwhile. */
		ended(reaction: MascotReaction) {
			if (reaction !== playing) return playing;
			playing = sadNext ? 'sad' : null;
			sadNext = false;
			return playing;
		},
		/** Left the base game (bonus, another layout): the idle and its reactions are gone. */
		reset() {
			playing = null;
			sadNext = winArmed = keysArmed = lossArmed = false;
			return playing;
		},
	};
}
