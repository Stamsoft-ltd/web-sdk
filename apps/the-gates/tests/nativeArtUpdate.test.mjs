import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
	TextureAtlas,
	FakeTexture,
	AtlasAttachmentLoader,
	SkeletonJson,
} from '@esotericsoftware/spine-core';
import { SpinePose } from '../src/game/spine.ts';
import { projectFullscreenGate } from '../src/game/gateViewport.ts';
const root = new URL('../static/assets/the-gates/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root));
const source = (path) => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
test('board tiles keep their aspect: one uniform scale per cell', () => {
	assert.match(source('game/gpuBoard.ts'), /tile.width \/ SYMBOL_TILE_SIZE.width,\s*tile.height \/ SYMBOL_TILE_SIZE.height/);
});
test('base chevron preserves native bytes and gate coverage at every orientation', () => {
	const dir = 'gates-base/';
	const provenance = JSON.parse(read(dir + 'provenance.json'));
	assert.equal(
		createHash('sha256')
			.update(read(dir + 'base-leaf.png'))
			.digest('hex'),
		provenance.sha256,
	);
	const atlas = new TextureAtlas(read(dir + 'gate-base.atlas').toString());
	for (const page of atlas.pages)
		page.setTexture(new FakeTexture({ width: page.width, height: page.height }));
	const data = new SkeletonJson(new AtlasAttachmentLoader(atlas)).readSkeletonData(
		JSON.parse(read(dir + 'gate-base.json')),
	);
	for (const [width, height] of [
		[1200, 784],
		[390, 844],
		[844, 390],
		[320, 568],
	]) {
		const pose = new SpinePose(data, 'idle');
		pose.sample('cycle', 0.54);
		const scale = projectFullscreenGate(pose.skeleton, width, height);
		for (const name of ['door-left', 'door-right']) {
			const slot = pose.skeleton.findSlot(name),
				v = new Float32Array(8);
			slot.getAttachment().computeWorldVertices(slot, v, 0, 2);
			const ys = [v[1], v[3], v[5], v[7]].map((y) => height / 2 - y * scale);
			assert.ok(Math.min(...ys) <= 0 && Math.max(...ys) >= height, `${width}x${height} ${name}`);
		}
	}
	assert.match(source('components/TempleGate.svelte'), /tier === 'base'\s*\? BASE_GATE_ROOT/);
});
test('Wild keeps its motion rig and Key-style layer; stat titles stay translated', () => {
	const rig = JSON.parse(read('wild/WILD.json'));
	assert.ok(rig.animations.paying.bones.body.rotate.length >= 4);
	assert.match(read('wild/symbols.atlas').toString(), /^\.\.\/art\/animations\/symbol-body-stub\.png\nsize: 2,2/);
	assert.match(source('game/gpuBoard.ts'), /tile.name === 'KEY' \|\| tile.name === 'WILD'/);
	for (const title of ['TUMBLES', 'MULTIPLIER', 'FREE SPINS', 'TOTAL WIN'])
		assert.ok(source('game/gpuPanels.ts').includes(`state.translate('${title}').toUpperCase()`));
	assert.match(source('game/gpuPanels.ts'), /label\(20, titleGold\)/);
});

test('stat fills stay inset behind the native ornamental frame at every breakpoint', () => {
	const panels = source('game/gpuPanels.ts');
	// frame_1: blue fill inset a quarter rim (8.57 of 34.29), radius 0.55 rim, under 80px 2x slices.
	assert.match(panels, /roundRect\(rim \* 0.25, rim \* 0.25, width - rim \* 0.5, height - rim \* 0.5, rim \* 0.55\)/);
	assert.match(panels, /leftWidth: 80,/);
	assert.doesNotMatch(panels, /roundRect\(2, 2, width - 4, height - 4, 10\)/);
});
