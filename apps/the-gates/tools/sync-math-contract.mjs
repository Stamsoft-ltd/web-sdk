/** Bind UI metadata to a verified math bundle. Never imports books or generates outcomes. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODE_NAMES = ['BASE', 'CHANCE', 'FEATURE', 'BONUS', 'SUPER', 'MYSTERY', 'MYSTERY_EXTREME', 'DEGEN'];
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function buildMathContract({ index, frontend, plan, validation, hashes }) {
	if (JSON.stringify(index.modes.map((mode) => mode.name)) !== JSON.stringify(MODE_NAMES))
		throw new Error('Expected the eight approved Gates modes, in publication order');
	if (frontend.bookScale !== 100 || frontend.walletScale !== 1_000_000)
		throw new Error('Unsupported book/wallet amount scales');
	if (
		validation.status !== 'PASS_LOCAL_UPLOAD_FORMAT_AND_EXACT_MATH' ||
		!validation.statisticalProductionSignoff ||
		validation.warnings.length
	)
		throw new Error('Math package has not passed its local validation gates');
	if (
		validation.model !== plan.modelVersion ||
		frontend.theGates.modelVersion !== plan.modelVersion
	)
		throw new Error('Math model identity differs between frontend config and build plan');
	const costs = {};
	const modes = {};
	for (const mode of index.modes) {
		const config = frontend.betModes[mode.name];
		const proof = validation.modes[mode.name];
		if (
			!Number.isFinite(mode.cost) ||
			mode.cost < 1 ||
			config?.cost !== mode.cost ||
			config.rtp !== 0.961 ||
			proof?.rtp !== config.rtp ||
			config.max_win !== 25000 ||
			proof.records !== plan.modeCounts[mode.name] ||
			proof.records < plan.minimumBooksPerMode
		)
			throw new Error(`Math mode contract differs: ${mode.name}`);
		costs[mode.name] = mode.cost;
		modes[mode.name] = {
			cost: mode.cost,
			rtp: config.rtp,
			maxWin: config.max_win,
			records: proof.records,
		};
	}
	const degenProof = validation.modes.DEGEN;
	if (costs.DEGEN !== 1000 || degenProof.guaranteedStartingMultiplier !== 1000 ||
		degenProof.onePaidSpin !== true || degenProof.noGuaranteedPayout !== true ||
		degenProof.noBonusOrKeys !== true ||
		degenProof.allPublicOutcomesIndependentlyMathematicallyReplayed !== true)
		throw new Error('DEGEN single-spin contract differs');
	const degen = { startingMultiplier: 1000, onePaidSpin: true, guaranteedPayout: false, freeSpins: false };
	const { mysteryMix, mysteryExtreme, superDurationPolicy } = frontend.theGates;
	if (
		JSON.stringify(mysteryMix) !== JSON.stringify({ normal: 0.65, super: 0.3, hidden: 0.05 }) ||
		JSON.stringify(mysteryExtreme.mix) !==
			JSON.stringify({ none: 0.5, super: 0.35, hidden: 0.15 }) ||
		mysteryExtreme.cost !== costs.MYSTERY_EXTREME ||
		!mysteryExtreme.separateHiddenWeights ||
		costs.MYSTERY !== costs.MYSTERY_EXTREME
	)
		throw new Error('Mystery contracts differ from the approved mixes/cost relationship');
	if (
		superDurationPolicy.longSpins !== 30 ||
		superDurationPolicy.minimumBonusPayoutX !== 500 ||
		superDurationPolicy.maxConditionalProbability !== 0.01 ||
		superDurationPolicy.mediumSpins !== 20 ||
		superDurationPolicy.recoupBonusPayoutX !== costs.SUPER ||
		superDurationPolicy.minimumConditionalRecoupProbability !== 0.8
	)
		throw new Error('Super duration contract differs');
	const mysteryEntryPolicy = frontend.theGates.mysteryEntryPolicy;
	if (
		!mysteryEntryPolicy ||
		JSON.stringify(mysteryEntryPolicy.firstKeyReels) !== '[0,1]' ||
		JSON.stringify(mysteryEntryPolicy.anticipationReels) !== '[2,3,4,5]' ||
		mysteryEntryPolicy.lastBonusKeyReel !== 5 ||
		mysteryEntryPolicy.noBonusPayout !== 0
	)
		throw new Error('Mystery entry contract differs');
	return {
		costs,
		release: {
			modelVersion: plan.modelVersion,
			buildProfile: plan.buildProfile ?? plan.modelVersion,
			minimumBooksPerMode: plan.minimumBooksPerMode,
			bookScale: frontend.bookScale,
			walletScale: frontend.walletScale,
			modes,
			mysteryMix,
			mysteryExtreme,
			superDurationPolicy,
			mysteryEntryPolicy,
			degen,
			bonusDensityPolicy: frontend.theGates.bonusDensityPolicy,
			sourceHashes: hashes,
		},
	};
}

export function readMathBundle(bundlePath) {
	const bundle = resolve(bundlePath);
	const ready = JSON.parse(readFileSync(resolve(bundle, 'READY.json'), 'utf8'));
	const hashes = {};
	const readVerified = (name) => {
		const bytes = readFileSync(resolve(bundle, name));
		const digest = sha256(bytes);
		if (ready.sha256[name] !== digest) throw new Error(`Math manifest hash mismatch: ${name}`);
		hashes[name] = digest;
		return JSON.parse(bytes.toString('utf8'));
	};
	const input = {
		index: readVerified('maths/index.json'),
		frontend: readVerified('validation/configs/config_fe_0_0_the_gates.json'),
		plan: readVerified('validation/production_plan.json'),
		validation: readVerified('validation/configs/production_validation.json'),
		hashes,
	};
	return { input, contract: buildMathContract(input) };
}

export function renderMathContract({ costs, release }) {
	return (
		`// Generated by tools/sync-math-contract.mjs from verified math artifacts.\n` +
		`// Mode metadata only. Outcomes and wallet settlement remain RGS-authoritative.\n` +
		`export const MATH_COSTS = ${JSON.stringify(costs, null, '\t')} as const;\n\n` +
		`export const MATH_RELEASE = ${JSON.stringify(release, null, '\t')} as const;\n`
	);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const flag = process.argv.indexOf('--bundle');
	if (flag < 0 || !process.argv[flag + 1])
		throw new Error('Usage: node tools/sync-math-contract.mjs --bundle <bundle-root>');
	const { contract } = readMathBundle(process.argv[flag + 1]);
	const target = fileURLToPath(new URL('../src/game/mathContract.ts', import.meta.url));
	writeFileSync(target, renderMathContract(contract));
	console.log(
		`Synced ${Object.keys(contract.costs).length} mode contracts from ${basename(resolve(process.argv[flag + 1]))}`,
	);
}
