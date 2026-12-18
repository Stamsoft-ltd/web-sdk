/** RGS owns levels, wallet, currency and results. Defaults only fill absent jurisdiction flags. */
export const JURISDICTION_DEFAULTS = {
	socialCasino: false,
	disabledFullscreen: false,
	disabledTurbo: false,
	disabledSuperTurbo: false,
	disabledAutoplay: false,
	disabledSlamstop: false,
	disabledSpacebar: false,
	disabledBuyFeature: false,
	displayNetPosition: false,
	displayRTP: false,
	displaySessionTimer: false,
	minimumRoundDuration: 0,
};
export function normalizeGatesJurisdiction(input: unknown, socialURL = false) {
	const source = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
	const result = { ...JURISDICTION_DEFAULTS };
	for (const key of Object.keys(result).filter((k) => k !== 'minimumRoundDuration') as Exclude<
		keyof typeof result,
		'minimumRoundDuration'
	>[])
		result[key] = source[key] === true;
	result.socialCasino ||= socialURL;
	const duration = Number(source.minimumRoundDuration);
	result.minimumRoundDuration = Number.isFinite(duration) && duration >= 0 ? duration : 0;
	return result;
}
export function stepRgsBetLevel(levels: readonly number[], amount: number, direction: number) {
	const ordered = [...new Set(levels.filter((n) => Number.isFinite(n) && n > 0))].sort(
		(a, b) => a - b,
	);
	if (!ordered.length) return amount;
	return direction > 0
		? (ordered.find((n) => n > amount) ?? ordered.at(-1)!)
		: ([...ordered].reverse().find((n) => n < amount) ?? ordered[0]);
}
/** Restricted term → social replacement (Stake jurisdiction table), longest phrases first. */
const SOCIAL_TERMS: ReadonlyArray<readonly [RegExp, string]> = [
	[/\bat the cost of\b/gi, 'for'],
	[/\bpayout distribution\b/gi, 'win distribution'],
	[/\bconditional payouts\b/gi, 'conditional wins'],
	[/\bzero payout\b/gi, 'zero win'],
	[/\bpaid out\b/gi, 'won'],
	[/\bpays out\b/gi, 'won'],
	[/\bpay out\b/gi, 'win'],
	[/\bcost of\b/gi, 'can be played for'],
	[/\bpay\s*table\b/gi, 'win table'],
	[/\btotal bet\b/gi, 'total play'],
	[/\bpaid spins\b/gi, 'plays'],
	[/\bpaid spin\b/gi, 'play'],
	[/\bbuy bonus\b/gi, 'get bonus'],
	[/\bbought\b/gi, 'instantly triggered'],
	[/\bbuy(?:ing)?\b/gi, 'play'],
	[/\bpurchased\b/gi, 'instantly triggered'],
	[/\bpurchasing\b/gi, 'playing'],
	[/\bpurchases?\b/gi, 'feature play'],
	[/\bbase bets?\b/gi, 'base play'],
	[/\bbetting\b/gi, 'playing'],
	[/\bbets?\b/gi, 'play'],
	[/\bpaying\b/gi, 'winning'],
	[/\bpays?\b/gi, 'wins'],
	[/\bpayouts?\b/gi, 'wins'],
	[/\bwagers?\b/gi, 'plays'],
	[/\bmoney\b/gi, 'coins'],
	[/\bpaid\b/gi, 'won'],
	[/\bbonus buy\b/gi, 'feature'],
	[/\bgambl(?:e|ing)\b/gi, 'play'],
	[/\bcash\b/gi, 'coins'],
	[/\bcredits?\b/gi, 'balance'],
	[/\bcurrency\b/gi, 'token'],
	[/\bdeposits?\b/gi, 'get coins'],
	[/\bfunds?\b/gi, 'balance'],
	[/\bstakes?\b/gi, 'play amount'],
	[/\bwithdraw\b/gi, 'redeem'],
	[/\brebet\b/gi, 'respin'],
	[/\bpayer\b/gi, 'winner'],
];
/** Keep the matched word's case: "Payouts" → "Wins", "PAY" → "WIN", "bets" → "play". */
function matchCase(match: string, replacement: string) {
	if (match.length > 1 && match === match.toUpperCase()) return replacement.toUpperCase();
	if (match[0] !== match[0].toLowerCase()) return replacement[0].toUpperCase() + replacement.slice(1);
	return replacement;
}
/** Social terminology is presentation only; never changes wager units or currency codes. */
export function socialEnglish(text: string) {
	return SOCIAL_TERMS.reduce(
		(out, [pattern, replacement]) => out.replace(pattern, (m) => matchCase(m, replacement)),
		text,
	);
}
