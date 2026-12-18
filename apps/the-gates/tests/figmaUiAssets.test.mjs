import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../static/assets/the-gates/ui/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('asset-manifest.json', root), 'utf8'));
test('Figma UI native files retain original hash, dimensions and non-empty bytes', () => {
	for (const a of manifest.assets) {
		const b = readFileSync(new URL(a.path, root));
		assert.equal(b.length, a.bytes, a.path);
		assert.ok(b.length > 30, a.path);
		assert.equal(createHash('sha256').update(b).digest('hex'), a.sha256, a.path);
		if (a.format === 'png') {
			assert.equal(b.toString('ascii', 12, 16), 'IHDR', a.path);
			assert.equal(b.readUInt32BE(16), a.width, a.path);
			assert.equal(b.readUInt32BE(20), a.height, a.path);
		} else {
			const svg = b.toString();
			assert.ok(svg.includes(`<svg`));
			assert.equal(Number(svg.match(/ width="([\d.]+)"/)[1]), a.width, a.path);
			assert.equal(Number(svg.match(/ height="([\d.]+)"/)[1]), a.height, a.path);
		}
	}
});
test('every fetched UI image has an inventory entry and the requested source file', () => {
	assert.equal(manifest.fileKey, 'XnhcL9KfnIfkShPq3yF1EK');
	const names = new Set(manifest.assets.map((a) => a.path));
	for (const name of readdirSync(root).filter((n) => /\.(png|svg)$/.test(n)))
		assert.ok(names.has(name), name);
	for (const name of [
		// logo-*.png (old logo parts) and landing-card-frame.png (old splash card) retired
		// 2026-12-07 with logo v2 and splash v2 (ledger: reports/asset-source-cleanup.json).
		// bet-plus.svg and spin.svg were the old HUD's; retired 2026-11-26 with the Press Play
		// bar (ledger: reports/asset-source-cleanup.json).
		// modal-close.png (the pre-v2 frame art, hidden in every dialog but still downloaded) retired
		// 2026-12-17 (ledger: reports/asset-source-cleanup.json).
		'modal-frame.png',
	])
		assert.ok(names.has(name), name);
});
