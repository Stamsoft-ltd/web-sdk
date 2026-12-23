import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
	AUDIO_FILES,
	installGameAudio,
	playGameSound,
	stopGameSounds,
	syncGameAudio,
	STOP_FADE_SECONDS,
	DUPLICATE_WINDOW_SECONDS,
	TEASE_LANDING_SECONDS,
	TEASE_STEPS,
} from '../src/game/audio.ts';
import { teaseWindows } from '../src/game/motion.ts';
import { readFileSync } from 'node:fs';
test("all 24 cues map to the composer's 18 files + the built Mystery tease and two mascot cues", () => {
	assert.equal(Object.keys(AUDIO_FILES).length, 24);
	assert.equal(new Set(Object.values(AUDIO_FILES)).size, 21);
	for (const file of Object.values(AUDIO_FILES))
		assert.ok(
			existsSync(new URL(`../static/assets/the-gates/audio/${file}.mp3`, import.meta.url)),
			file,
		);
});
test('gesture unlock, decoding, mute, overlap cap, hidden tab and cleanup', async () => {
	const old = {
		document: globalThis.document,
		AudioContext: globalThis.AudioContext,
		fetch: globalThis.fetch,
	};
	const handlers = new Map(),
		sources = [],
		contexts = [];
	let volume = 75;
	const document = {
		visibilityState: 'visible',
		addEventListener(n, f) {
			handlers.set(n, f);
		},
		removeEventListener(n) {
			handlers.delete(n);
		},
	};
	const param = () => ({
		value: 0,
		setValueAtTime() {},
		linearRampToValueAtTime() {},
		cancelScheduledValues() {},
	});
	class Context {
		state = 'suspended';
		currentTime = 0;
		destination = {};
		closed = false;
		constructor() {
			contexts.push(this);
		}
		createGain() {
			return { gain: param(), connect() {}, disconnect() {} };
		}
		createDynamicsCompressor() {
			return {
				threshold: param(),
				knee: param(),
				ratio: param(),
				attack: param(),
				release: param(),
				connect() {},
			};
		}
		createBufferSource() {
			const s = {
				buffer: null,
				stopped: false,
				args: null,
				connect() {},
				disconnect() {},
				start(...args) {
					this.args = args;
				},
				stop(when) {
					this.stopped = true;
					this.stopAt = when;
				},
			};
			sources.push(s);
			return s;
		}
		async decodeAudioData() {
			return { duration: 0.7 };
		}
		async resume() {
			this.state = 'running';
		}
		async suspend() {
			this.state = 'suspended';
		}
		async close() {
			this.closed = true;
		}
	}
	globalThis.document = document;
	globalThis.AudioContext = Context;
	globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) });
	let destroy;
	try {
		destroy = installGameAudio(() => volume);
		playGameSound('spin');
		assert.equal(contexts.length, 0);
		handlers.get('pointerdown')({ isTrusted: false });
		assert.equal(contexts.length, 0);
		handlers.get('pointerdown')({ isTrusted: true });
		await new Promise((r) => setImmediate(r));
		playGameSound('fall', { group: 'reel' });
		assert.equal(sources.at(-1).args[2], 0.7, 'plays the whole file');
		// A win stinger layers over running cues instead of cutting them (composer 2026-12-18).
		const fall = sources.at(-1);
		playGameSound('sweet', { group: 'win' });
		assert.equal(fall.stopped, false);
		const sweet = sources.at(-1);
		playGameSound('epic', { group: 'win' });
		assert.equal(sweet.stopped, true, 'one stinger at a time');
		assert.equal(sweet.stopAt, 0.12, 'replaced stinger fades, never chops');
		const epic = sources.at(-1);
		stopGameSounds('win');
		assert.equal(epic.stopAt, STOP_FADE_SECONDS, 'overlay dismissal fades the stinger out');
		// Five Keys in one frame are one chime; a later Key chimes again.
		contexts[0].currentTime = 1;
		const before = sources.length;
		for (let i = 0; i < 5; i++) playGameSound('key');
		assert.equal(sources.length, before + 1);
		contexts[0].currentTime = 1 + DUPLICATE_WINDOW_SECONDS + 0.01;
		playGameSound('key');
		assert.equal(sources.length, before + 2);
		// Door slam starts into the file so the slam lands on impact.
		playGameSound('gate-close');
		assert.equal(sources.at(-1).args[1], 0.6);
		// Spin button: spin-start only, no click on top; its stop mode and other buttons still click.
		const press = (spin, stop = false) =>
			handlers.get('click')({
				target: {
					closest: () => ({
						disabled: false,
						matches: () => spin && !stop,
					}),
				},
			});
		contexts[0].currentTime = 5;
		const n = sources.length;
		press(true);
		assert.equal(sources.length, n);
		press(false);
		assert.equal(sources.length, n + 1);
		contexts[0].currentTime = 6;
		press(true, true);
		assert.equal(sources.length, n + 2);
		for (let i = 0; i < 20; i++) playGameSound('cascade');
		assert.ok(sources.filter((s) => !s.stopped).length <= 10);
		volume = 0;
		syncGameAudio();
		assert.ok(sources.every((s) => s.stopped));
		const count = sources.length;
		playGameSound('spin');
		assert.equal(sources.length, count);
		volume = 75;
		syncGameAudio();
		assert.equal(sources.length, count, 'no queued sound on unmute');
		playGameSound('spin');
		document.visibilityState = 'hidden';
		handlers.get('visibilitychange')();
		assert.ok(sources.every((s) => s.stopped));
		assert.equal(contexts[0].state, 'suspended');
		stopGameSounds();
		destroy();
		assert.equal(handlers.size, 0);
		assert.ok(contexts[0].closed);
	} finally {
		destroy?.();
		Object.assign(globalThis, old);
	}
});

// User 2026-12-18: "invent some sound for the mystery teaser based on current sounds".
test('Mystery tease: one cue per waiting reel, rising in C-major steps, peaking on each contact', () => {
	assert.deepEqual(
		TEASE_STEPS.map((t) => Math.round(12 * Math.log2(t.rate))),
		[0, 2, 4, 7],
	);
	for (let i = 1; i < TEASE_STEPS.length; i++) assert.ok(TEASE_STEPS[i].gain > TEASE_STEPS[i - 1].gain);
	const wave = { speed: 'normal', kind: 'spin', cut: null, tail: 130, mysteryTease: true };
	const windows = teaseWindows(wave, Array.from({ length: 6 }, () => Array(5).fill(500)));
	assert.equal(windows.length, 4);
	for (const [i, w] of windows.entries()) {
		const start = w.to - (TEASE_LANDING_SECONDS / TEASE_STEPS[i].rate) * 1000;
		// Starts no earlier than the previous tease's peak: the four build-ups never overlap.
		if (i) assert.ok(start >= windows[i - 1].to - 1, `reel ${w.reel}`);
	}
	const board = readFileSync(new URL('../src/game/gpuBoard.ts', import.meta.url), 'utf8');
	assert.match(board, /playGameSound\('tease', \{ group: 'tease', rate: tone.rate, gain: tone.gain \}\)/);
	assert.match(board, /teaseSounding && state.wave.cut !== null[\s\S]{0,80}stopGameSounds\('tease'\)/);
});
