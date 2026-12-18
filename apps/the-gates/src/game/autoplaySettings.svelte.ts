/** Presentation preference only: never buys features or skips wager confirmations. */
export const autoplaySettings = $state<{
	continueOnBonus: boolean;
	lossLimit: number;
	singleWinLimit: number;
}>({ continueOnBonus: false, lossLimit: Infinity, singleWinLimit: Infinity });
