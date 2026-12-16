import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { winTrumpetBlast, WIN_BLAST_START, WIN_BLAST_MS, HORN_BELL, HORN_MOUTH } from '../src/game/winCoins.ts';
const src = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('trumpet blasts wait for the horns to land, then repeat with a fast attack', () => {
	assert.deepEqual(winTrumpetBlast(WIN_BLAST_START - 1), { value: 0, cycle: -1 });
	assert.equal(winTrumpetBlast(5000, true).value, 0);
	const peak = winTrumpetBlast(WIN_BLAST_START + 0.07 * WIN_BLAST_MS);
	assert.ok(Math.abs(peak.value - 1) < 1e-9);
	assert.equal(peak.cycle, 0);
	assert.ok(winTrumpetBlast(WIN_BLAST_START + 0.8 * WIN_BLAST_MS).value < 0.01);
	assert.equal(winTrumpetBlast(WIN_BLAST_START + 2.5 * WIN_BLAST_MS).cycle, 2);
	// The bell is the wide outer end of every horn-left PNG; the mouthpiece the narrow inner end.
	assert.ok(HORN_BELL.u < 0.5 && HORN_MOUTH.u > 0.5);
});

test('coins fire from the banner tips on the blast beat; the bonus summary keeps the centre fountain', () => {
	const art = src('components/GpuWinArt.svelte'),
		coins = src('components/WinCoins.svelte');
	// Emitters exist from the first frame, so the centre fallback never fires under a win screen.
	assert.match(art, /hornBells\.list = reduced \? \[\] : gemBells\(0\)/);
	assert.match(art, /hornBells\.list = state\.reduced \|\| state\.exitAt \? \[\] : gemBells\(root\.y\)/);
	assert.match(art, /WIN_COIN_ORIGINS\.map\(\(o\) => \(\{/);
	assert.match(coins, /if \(bells\.length\)/);
	assert.match(coins, /hornBells\.cycle !== lastBlast/);
	assert.match(coins, /for \(const bell of bells\)/);
});
