import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
	createMusicBus,
	MUSIC_FILES,
	MUSIC_LOOP_SECONDS,
	MUSIC_MIX,
	MUSIC_RELEASE_MS,
	musicForScene,
} from '../src/game/music.ts';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function rig() {
	const sources = [],
		gains = [];
	let volume = 75,
		visible = true;
	const context = {
		state: 'running',
		currentTime: 3,
		createGain() {
			const gain = {
				gain: {
					value: 0,
					cancelScheduledValues() {},
					setValueAtTime(v) {
						this.value = v;
					},
					linearRampToValueAtTime(v) {
						this.value = v;
					},
				},
				connect() {},
				disconnect() {},
			};
			gains.push(gain);
			return gain;
		},
		createBufferSource() {
			const s = {
				loop: false,
				started: 0,
				stopped: 0,
				connect() {},
				disconnect() {},
				start() {
					this.started++;
				},
				stop() {
					this.stopped++;
				},
			};
			sources.push(s);
			return s;
		},
	};
	const requested = [];
	const music = createMusicBus(
		context,
		{},
		() => volume,
		() => visible,
		(key) => requested.push(key),
	);
	return {
		music,
		requested,
		context,
		sources,
		gains,
		volume(v) {
			volume = v;
		},
		visible(v) {
			visible = v;
		},
	};
}
test('approved music assets and exact musical loop lengths', () => {
	assert.deepEqual(MUSIC_LOOP_SECONDS, { base: 68.444, bonus: 75.294, super: 72.865, hidden: 70.588 });
	assert.equal(MUSIC_MIX, 0.595, "music 15% under the 0.7 mix (user 2026-12-21)");
	for (const file of Object.values(MUSIC_FILES))
		assert.ok(existsSync(new URL(`../static/assets/the-gates/audio/${file}.mp3`, import.meta.url)));
});
test('base/bonus crossfade; repeated scene does not create duplicate loops', () => {
	const r = rig();
	r.music.load('base', { duration: 20 });
	assert.equal(r.sources.length, 0, 'landing is silent and keeps no unrequested loop');
	r.music.scene('base');
	assert.deepEqual(r.requested, ['base']);
	r.music.load('base', { duration: 20 });
	assert.equal(r.sources.length, 1);
	assert.equal(r.sources[0].loop, true);
	assert.equal(r.sources[0].loopEnd, 20);
	assert.equal(r.gains[0].gain.value, 0.75 * MUSIC_MIX);
	r.music.scene('bonus');
	assert.deepEqual(r.requested, ['base', 'bonus']);
	r.music.load('bonus', { duration: 16 });
	assert.equal(r.sources.length, 2);
	assert.equal(r.sources[1].loopEnd, 16);
	assert.equal(r.gains[0].gain.value, 0);
	assert.equal(r.gains[1].gain.value, 0.75 * MUSIC_MIX);
	for (let i = 0; i < 20; i++) {
		r.music.scene('bonus');
		r.music.sync();
	}
	assert.equal(r.sources.length, 2);
	r.music.destroy();
	assert.ok(r.sources.every((s) => s.stopped === 1));
});
test('music never ducks; volume and hidden-tab silence preserve phase', () => {
	const r = rig();
	r.music.scene('base');
	r.music.load('base', { duration: 20 });
	// Composer 2026-12-18: wins layer over the music, the bus has no duck at all.
	assert.equal(r.music.duck, undefined);
	assert.equal(r.gains[0].gain.value, 0.75 * MUSIC_MIX);
	r.volume(0);
	r.music.sync();
	assert.equal(r.gains[0].gain.value, 0);
	r.volume(75);
	r.music.sync();
	assert.equal(r.gains[0].gain.value, 0.75 * MUSIC_MIX);
	assert.equal(r.sources.length, 1);
	r.visible(false);
	r.music.sync();
	assert.equal(r.gains[0].gain.value, 0);
	r.visible(true);
	r.music.sync();
	assert.equal(r.gains[0].gain.value, 0.75 * MUSIC_MIX);
	r.music.destroy();
	r.music.load('bonus', { duration: 16 });
	r.music.scene('bonus');
	assert.equal(r.sources.length, 1);
});
test('late load starts only current scene after unlock; mute prevents initial source creation', () => {
	const r = rig();
	r.volume(0);
	r.music.scene('base');
	r.music.load('base', { duration: 20 });
	assert.equal(r.sources.length, 0);
	r.music.scene('bonus');
	r.volume(75);
	r.music.sync();
	assert.equal(r.sources.length, 0);
	r.music.load('bonus', { duration: 16 });
	assert.equal(r.sources.length, 1);
	assert.equal(r.sources[0].loopEnd, 16);
	r.music.destroy();
});

test('each bonus tier has its own loop; entry follows visible scene, not buy selection', () => {
	assert.equal(musicForScene(false, 'hidden'), null);
	assert.equal(musicForScene(true, null), 'base');
	assert.equal(musicForScene(true, 'normal'), 'bonus');
	assert.equal(musicForScene(true, 'super'), 'super');
	assert.equal(musicForScene(true, 'hidden'), 'hidden');
	assert.equal(new Set(Object.values(MUSIC_FILES)).size, 4);
});
// iOS memory (2026-12-18): four ~60 s loops are ~94 MB as PCM; only the visible scene stays resident.
test('leaving a scene frees its loop after the crossfade; late decodes for a left scene are dropped', async () => {
	const r = rig();
	r.music.scene('base');
	r.music.load('base', { duration: MUSIC_LOOP_SECONDS.base });
	r.music.scene('super');
	r.music.load('hidden', { duration: 60 });
	assert.equal(r.sources.length, 1, 'hidden was never requested: not kept');
	r.music.load('super', { duration: MUSIC_LOOP_SECONDS.super });
	assert.equal(r.sources.length, 2);
	assert.equal(r.sources[0].stopped, 0, 'old loop keeps playing through its fade');
	await sleep(MUSIC_RELEASE_MS + 50);
	assert.equal(r.sources[0].stopped, 1, 'base freed after the crossfade');
	assert.equal(r.sources[1].stopped, 0);
	r.music.scene('base');
	assert.deepEqual(r.requested, ['base', 'super', 'base'], 'base decoded again on return');
	r.music.load('base', { duration: MUSIC_LOOP_SECONDS.base });
	assert.equal(r.sources.length, 3);
	assert.equal(r.sources[2].loopEnd, MUSIC_LOOP_SECONDS.base);
	r.music.scene('super');
	r.music.scene('base');
	await sleep(MUSIC_RELEASE_MS + 50);
	assert.equal(r.sources[2].stopped, 0, 'returning before release cancels it');
	r.music.destroy();
});
