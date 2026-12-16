import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('board removal portal: the old swirl restyled, in the v6 ring (Figma 11901:24243)', async () => {
	const portal = src('game/boardPortal.ts');
	// Restyled swirl on the swirl slot (it keeps the old spin), ring + gems + sparkles on the rim.
	assert.match(portal, /'portal-vortex': \['vortex'\]/);
	assert.match(portal, /'portal-rim': \['ring', 'gems', 'sparkles'\]/);
	const { BOARD_PORTAL_FILES } = await import('../src/game/multiplierRing.ts');
	assert.deepEqual(Object.keys(BOARD_PORTAL_FILES), ['vortex', 'ring', 'gems', 'sparkles']);
	assert.doesNotMatch(Object.values(BOARD_PORTAL_FILES).join(), /plaque|text/);
	for (const file of Object.values(BOARD_PORTAL_FILES))
		assert.ok(readFileSync(new URL(`../static/${file.slice(2)}`, import.meta.url)).length > 1000, file);
	// The rig's own rim/swirl attachments are made transparent; scaled to the 128-unit symbol rim.
	assert.match(portal, /old\.color\.a = 0/);
	assert.match(portal, /BOARD_PORTAL_SCALE = 128 \/ 340/);
	const board = src('game/gpuBoard.ts');
	assert.match(board, /attachBoardPortal\(tile\.pose, portal\)/);
	assert.match(board, /tile\.pose\?\.view\.destroy\(\{ children: true \}\)/);
});
