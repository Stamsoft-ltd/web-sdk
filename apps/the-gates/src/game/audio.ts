import { createMusicBus, MUSIC_FILES, type MusicScene } from './music.ts';
/** The composer's (Gorgo) cue set, 2026-12-18. Win stingers layer over the music: never duck or stop it. */
export const AUDIO_FILES = {
	click: 'sfx/button-click',
	spin: 'sfx/spin-start',
	fall: 'sfx/symbols-falling',
	cascade: 'sfx/symbols-disappearing',
	'gate-close': 'sfx/gates-closing',
	portal: 'sfx/gates-opening',
	reveal: 'sfx/gate-reward-reveal',
	'wisp-arrive': 'sfx/tumble-counter',
	addMultiplier: 'sfx/multiplier-addition',
	multiplyMultiplier: 'sfx/multiplier-doubling',
	stickyWild: 'sfx/wild-landing',
	extraSpin: 'sfx/tumble-counter',
	retrigger: 'sfx/tumble-counter',
	bonus: 'sfx/bonus-trigger',
	summary: 'sfx/bonus-complete',
	key: 'sfx/key-landing',
	tease: 'sfx/mystery-tease',
	// Sefi's reactions, built from the composer's clips (tools/build-audio.py) and timed to her video.
	'mascot-spin': 'sfx/mascot-spin',
	'mascot-keys': 'sfx/mascot-keys',
	sweet: 'sfx/win-small',
	wild: 'sfx/win-semi-big',
	epic: 'sfx/win-big',
	mythic: 'sfx/win-big-big',
	legendary: 'sfx/win-big-big',
} as const;
export type SoundCue = keyof typeof AUDIO_FILES;
/** Release for presentation stops (overlay dismissed, round over): never chop a stinger dead. */
export const STOP_FADE_SECONDS = 0.4;
/** The same cue twice within this window is one sound (5 Keys landing in a frame stack ~+10 dB). */
export const DUPLICATE_WINDOW_SECONDS = 0.08;
/**
 * Gates Closing builds for ~0.85 s before its slam. Start it this many seconds before the door
 * impact, from CUE_OFFSET into the file, so the slam lands on the impact (was ~0.6 s late).
 */
export const GATE_CLOSE_LEAD = 0.25;
const CUE_OFFSET: Partial<Record<SoundCue, number>> = { 'gate-close': 0.6 };
type SoundOptions = {
	group?: 'reel' | 'cue' | 'win' | 'tease' | 'mascot';
	gain?: number;
	/** Playback rate: the Mystery tease steps up in pitch per reel. */
	rate?: number;
};
/**
 * mystery-tease (tools/build-audio.py, from the composer's own clips): heartbeat + shimmer swell that
 * peaks this many seconds in (at rate 1). Started so the peak lands on the waiting reel's contact.
 */
export const TEASE_LANDING_SECONDS = 1.1;
/** Per tease reel (3..6): C-major steps (0, +2, +4, +7 semitones; the set is in C) and rising level. */
export const TEASE_STEPS = [
	{ rate: 1, gain: 0.55 },
	{ rate: 2 ** (2 / 12), gain: 0.7 },
	{ rate: 2 ** (4 / 12), gain: 0.85 },
	{ rate: 2 ** (7 / 12), gain: 1 },
] as const;
const ROOT = './assets/the-gates/audio/';
let installed: ReturnType<typeof createAudio> | undefined;
let musicScene: MusicScene | null = null;
export function setGameMusic(scene: MusicScene | null) {
	musicScene = scene;
	installed?.musicScene(scene);
}
export function playGameSound(cue: SoundCue, options: SoundOptions = {}) {
	installed?.play(cue, options);
}
export function stopGameSounds(group?: SoundOptions['group']) {
	installed?.stop(group, STOP_FADE_SECONDS);
}
export function syncGameAudio() {
	installed?.sync();
}
export function installGameAudio(volume: () => number, musicVolume: () => number = () => 0) {
	installed?.destroy();
	const audio = createAudio(volume, musicVolume);
	audio.musicScene(musicScene);
	installed = audio;
	return () => {
		audio.destroy();
		if (installed === audio) installed = undefined;
	};
}
function createAudio(volume: () => number, musicVolume: () => number) {
	let context: AudioContext | undefined,
		master: GainNode | undefined,
		dead = false;
	let music: ReturnType<typeof createMusicBus> | undefined;
	const buffers = new Map<SoundCue, AudioBuffer>();
	const lastStart = new Map<SoundCue, number>();
	type Voice = { source: AudioBufferSourceNode; gain: GainNode; group: string };
	const voices = new Set<Voice>();
	const requests = new AbortController();
	const visible = () => document.visibilityState !== 'hidden';
	const level = () => Math.max(0, Math.min(1, volume() / 100));
	/** `fade` seconds: a short release so a cut-off stinger never clicks. */
	function release(voice: Voice, fade: number) {
		voices.delete(voice);
		const end = () => {
			voice.source.disconnect();
			voice.gain.disconnect();
		};
		try {
			if (fade > 0 && context) {
				const now = context.currentTime,
					param = voice.gain.gain;
				param.cancelScheduledValues(now);
				param.setValueAtTime(param.value, now);
				param.linearRampToValueAtTime(0, now + fade);
				voice.source.onended = end;
				voice.source.stop(now + fade);
				return;
			}
		} catch {}
		try {
			voice.source.stop();
		} catch {}
		end();
	}
	function stop(group?: string, fade = 0) {
		for (const voice of [...voices]) if (!group || voice.group === group) release(voice, fade);
	}
	function sync() {
		if (master && context) master.gain.setValueAtTime(visible() ? level() : 0, context.currentTime);
		if (!level() || !visible()) stop();
		music?.sync();
	}
	async function unlock() {
		if (dead || !visible()) return;
		try {
			if (!context) {
				context = new AudioContext({ latencyHint: 'interactive' });
				master = context.createGain();
				const limiter = context.createDynamicsCompressor();
				limiter.threshold.value = -6;
				limiter.knee.value = 6;
				limiter.ratio.value = 12;
				limiter.attack.value = 0.003;
				limiter.release.value = 0.12;
				master.connect(limiter);
				limiter.connect(context.destination);
				const loading = new Set<MusicScene>();
				// Compressed bytes (~1 MB each) are cached for all scenes so a bonus only waits on a
				// decode; only the PCM (~23 MB per loop) is scene-scoped.
				const compressed = new Map<MusicScene, Promise<ArrayBuffer>>();
				const bytes = (key: MusicScene) => {
					let pending = compressed.get(key);
					if (!pending) {
						pending = fetch(`${ROOT}${MUSIC_FILES[key]}.mp3`, { signal: requests.signal }).then(
							(r) => {
								if (!r.ok) throw Error('music unavailable');
								return r.arrayBuffer();
							},
						);
						pending.catch(() => compressed.delete(key));
						compressed.set(key, pending);
					}
					return pending;
				};
				const requestMusic = (key: MusicScene) => {
					if (loading.has(key)) return;
					loading.add(key);
					void bytes(key)
						// decodeAudioData detaches its input: decode a copy, keep the cached bytes.
						.then((b) => context!.decodeAudioData(b.slice(0)))
						.then((b) => {
							if (!dead) music?.load(key, b);
						})
						.catch(() => {})
						.finally(() => loading.delete(key));
				};
				// Only the current scene is decoded; the bus asks for the next one when the scene changes.
				music = createMusicBus(context, limiter, musicVolume, visible, requestMusic);
				music.scene(musicScene);
				for (const key of Object.keys(MUSIC_FILES) as MusicScene[]) void bytes(key).catch(() => {});
				sync();
				// Decode each file once (several cues share one). Missed cues never queue/replay.
				for (const file of new Set(Object.values(AUDIO_FILES))) {
					void fetch(`${ROOT}${file}.mp3`, { signal: requests.signal })
						.then((r) => {
							if (!r.ok) throw Error('audio unavailable');
							return r.arrayBuffer();
						})
						.then((b) => context!.decodeAudioData(b))
						.then((b) => {
							if (dead) return;
							for (const [cue, f] of Object.entries(AUDIO_FILES))
								if (f === file) buffers.set(cue as SoundCue, b);
						})
						.catch(() => {});
				}
			}
			if (context.state === 'suspended') await context.resume();
			sync();
		} catch {} // Unsupported/blocked audio must never interrupt RGS or presentation.
	}
	function play(cue: SoundCue, options: SoundOptions = {}) {
		if (dead || !context || !master || context.state !== 'running' || !visible() || !level())
			return;
		const buffer = buffers.get(cue);
		if (!buffer) return;
		const last = lastStart.get(cue);
		if (last !== undefined && context.currentTime - last < DUPLICATE_WINDOW_SECONDS) return;
		lastStart.set(cue, context.currentTime);
		sync();
		const group = options.group ?? 'cue',
			// Two teases: a reel's swell tail may overlap the next reel's heartbeat.
			limit = group === 'reel' ? 6 : group === 'win' || group === 'mascot' ? 1 : group === 'tease' ? 2 : 3;
		if (group === 'win') stop('win', 0.12);
		while ([...voices].filter((v) => v.group === group).length >= limit || voices.size >= 10) {
			const oldest = [...voices].find((v) => v.group === group) ?? [...voices][0];
			if (!oldest) break;
			// Voice-cap eviction is a quick release too: a dead cut clicks.
			release(oldest, 0.05);
		}
		try {
			const source = context.createBufferSource(),
				gain = context.createGain();
			source.buffer = buffer;
			if (options.rate) source.playbackRate.value = options.rate;
			source.connect(gain);
			gain.connect(master);
			const offset = Math.min(CUE_OFFSET[cue] ?? 0, buffer.duration),
				duration = buffer.duration - offset,
				now = context.currentTime;
			const amplitude = Math.max(0, Math.min(1, options.gain ?? 1));
			gain.gain.setValueAtTime(amplitude, now);
			const voice = { source, gain, group };
			voices.add(voice);
			source.onended = () => {
				voices.delete(voice);
				source.disconnect();
				gain.disconnect();
			};
			source.start(now, offset, duration);
		} catch {}
	}
	function gesture(event: Event) {
		if (event.isTrusted) void unlock();
	}
	function click(event: MouseEvent) {
		const button = (event.target as Element)?.closest?.('button');
		// The spin button's own sound is spin-start; a click on top doubled it (stop/skip still clicks).
		if (button?.matches('.pp-spin:not(.pp-spin--stop)')) return;
		if (button && !button.disabled) play('click');
	}
	function visibility() {
		sync();
		if (!visible()) void context?.suspend().catch(() => {});
		else if (context?.state === 'suspended')
			void context
				.resume()
				.then(sync)
				.catch(() => {});
	}
	document.addEventListener('pointerdown', gesture, true);
	document.addEventListener('keydown', gesture, true);
	document.addEventListener('click', click, true);
	document.addEventListener('visibilitychange', visibility);
	return {
		play,
		stop,
		sync,
		musicScene(scene: MusicScene | null) {
			music?.scene(scene);
		},
		destroy() {
			dead = true;
			requests.abort();
			music?.destroy();
			stop();
			buffers.clear();
			document.removeEventListener('pointerdown', gesture, true);
			document.removeEventListener('keydown', gesture, true);
			document.removeEventListener('click', click, true);
			document.removeEventListener('visibilitychange', visibility);
			void context?.close().catch(() => {});
		},
	};
}
