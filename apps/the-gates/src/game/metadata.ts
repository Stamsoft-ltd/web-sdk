import { isPersistentMode } from './modes.ts';
import { stateMeta } from 'state-shared';
import { COSTS, type Mode } from './contract';
import { MATH_RELEASE } from './mathContract.ts';
export function initMetadata(translate: (key: string) => string = (key) => key) {
	stateMeta.betModeMeta = Object.fromEntries(
		(Object.entries(COSTS) as [Mode, number][]).map(([mode, cost]) => [
			mode,
			{
				mode,
				costMultiplier: cost,
				type:
					mode === 'BASE' ? 'default' : isPersistentMode(mode) ? 'activate' : 'buy',
				parent: '',
				children: '',
				maxWin: MATH_RELEASE.modes[mode].maxWin,
				assets: { icon: '', volatility: '', button: '', dialogImage: '', dialogVolatility: '' },
				text: {
					title: translate(mode),
					dialog: translate(`${mode} DESC`),
					button: translate(
						mode === 'BASE' ? 'PLAY' : isPersistentMode(mode) ? 'ACTIVATE' : 'BUY',
					),
					tickerIdle: 'THE GATES',
					tickerSpin: 'THE GATES',
				},
			},
		]),
	);
}
export const modeKeys = Object.keys(COSTS) as Mode[];
