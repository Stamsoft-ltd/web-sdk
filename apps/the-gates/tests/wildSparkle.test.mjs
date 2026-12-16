import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wildSparkleFrame, WILD_STAR_COUNT, WILD_ORBIT_MS } from '../src/game/wildSparkle.ts';

test('an active Wild has drifting, twinkling stars that stay around its card', () => {
	const a = wildSparkleFrame(0, '2:3'),
		b = wildSparkleFrame(WILD_ORBIT_MS / 4, '2:3');
	assert.equal(a.stars.length, WILD_STAR_COUNT);
	assert.notDeepEqual(a.stars[0], b.stars[0], 'stars move');
	for (let t = 0; t < 12000; t += 97)
		for (const s of wildSparkleFrame(t, '1:1').stars) {
			assert.ok(Math.hypot(s.x, s.y) <= 0.43, 'inside the cell');
			assert.ok(s.alpha >= 0.25 && s.alpha <= 1 && s.size > 0 && s.size <= 0.086);
		}
	// Neighbouring Wilds are out of step; reduced motion has no stars.
	assert.notDeepEqual(wildSparkleFrame(500, '0:0').stars[0], wildSparkleFrame(500, '0:1').stars[0]);
	assert.deepEqual(wildSparkleFrame(500, '0:0', true).stars, []);
});
test('the board keeps animating while a sticky Wild is on it, and draws the stars only there', () => {
	const board = readFileSync(new URL('../src/game/gpuBoard.ts', import.meta.url), 'utf8');
	assert.match(board, /!\(state\.sticky\.length && !state\.reduced && !state\.paused\) &&/);
	assert.match(board, /state\.sticky\.includes\(key\) && tile\.name === 'WILD' && !state\.reduced && !state\.paused/);
});
