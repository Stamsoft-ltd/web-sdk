/** The composer's (Gorgo) loops ("_Slower" versions since 2026-12-21). Play unbroken through wins; only scene changes crossfade. */
export const MUSIC_FILES = {
	base: 'music/base',
	bonus: 'music/normal',
	super: 'music/super',
	hidden: 'music/hidden',
} as const;
export type MusicScene = keyof typeof MUSIC_FILES;
/** Decoded lengths of the delivered files: clips any encoder padding a browser leaves in, so loops stay seamless. */
export const MUSIC_LOOP_SECONDS = { base: 68.444, bonus: 75.294, super: 72.865, hidden: 70.588 } as const;
/** Use visible scenery, not selected buy mode; doors own the actual scene switch. */
export function musicForScene(
	entered: boolean,
	tier: string | null | undefined,
): MusicScene | null {
	if (!entered) return null;
	return tier === 'super' || tier === 'hidden' ? tier : tier ? 'bonus' : 'base';
}
/**
 * Music sits ~3 dB under the cues (user 2026-12-18): Symbols Falling/Disappearing, spin start and the
 * click were 7-12 dB below the music and got buried. Applied on top of the player's music volume.
 * 2026-12-21: a further 15% down with the slower loops (user): 0.7 × 0.85.
 */
export const MUSIC_MIX = 0.595;
/** A scene's track is released this long after it fades out (crossfade is 0.65 s). */
export const MUSIC_RELEASE_MS = 900;
/**
 * Only the visible scene's loop is decoded and resident: the four ~60 s loops are ~94 MB as PCM
 * (iOS memory). `request` fetches/decodes a scene on demand; leaving a scene frees it.
 */
export function createMusicBus(
	context: AudioContext,
	destination: AudioNode,
	volume: () => number,
	visible: () => boolean,
	request: (key: MusicScene) => void = () => {},
) {
	const buffers = new Map<MusicScene, AudioBuffer>();
	const tracks = new Map<
		MusicScene,
		{ source: AudioBufferSourceNode; gain: GainNode; target: number }
	>();
	const releases = new Map<MusicScene, ReturnType<typeof setTimeout>>();
	let scene: MusicScene | null = null,
		dead = false;
	function release(key: MusicScene) {
		releases.delete(key);
		if (dead || key === scene) return;
		const track = tracks.get(key);
		if (track) {
			try {
				track.source.stop();
			} catch {}
			track.source.disconnect();
			track.gain.disconnect();
			tracks.delete(key);
		}
		buffers.delete(key);
	}
	function sync() {
		if (dead) return;
		const level = visible() ? Math.max(0, Math.min(1, volume() / 100)) : 0;
		for (const key of Object.keys(MUSIC_FILES) as MusicScene[]) {
			let track = tracks.get(key);
			const buffer = buffers.get(key);
			if (!track && buffer && scene === key && level > 0 && context.state === 'running') {
				const source = context.createBufferSource(),
					gain = context.createGain();
				source.buffer = buffer;
				source.loop = true;
				source.loopStart = 0;
				source.loopEnd = Math.min(MUSIC_LOOP_SECONDS[key], buffer.duration);
				gain.gain.setValueAtTime(0, context.currentTime);
				source.connect(gain);
				gain.connect(destination);
				track = { source, gain, target: 0 };
				tracks.set(key, track);
				source.start();
			}
			if (!track) continue;
			const target = scene === key ? level * MUSIC_MIX : 0;
			if (target === track.target) continue;
			const now = context.currentTime,
				param = track.gain.gain;
			param.cancelScheduledValues(now);
			param.setValueAtTime(param.value, now);
			// Immediate mute; gentle scene crossfades.
			if (level === 0) param.setValueAtTime(0, now);
			else param.linearRampToValueAtTime(target, now + 0.65);
			track.target = target;
		}
	}
	return {
		load(key: MusicScene, buffer: AudioBuffer) {
			// A late decode for a scene we already left is dropped, never kept resident.
			if (dead || key !== scene) return;
			buffers.set(key, buffer);
			sync();
		},
		scene(value: MusicScene | null) {
			scene = value;
			if (value) {
				clearTimeout(releases.get(value));
				releases.delete(value);
				if (!buffers.has(value)) request(value);
			}
			for (const key of new Set([...tracks.keys(), ...buffers.keys()]))
				if (key !== value && !releases.has(key))
					releases.set(
						key,
						setTimeout(() => release(key), MUSIC_RELEASE_MS),
					);
			sync();
		},
		sync,
		destroy() {
			dead = true;
			for (const timer of releases.values()) clearTimeout(timer);
			releases.clear();
			for (const { source, gain } of tracks.values()) {
				try {
					source.stop();
				} catch {}
				source.disconnect();
				gain.disconnect();
			}
			tracks.clear();
			buffers.clear();
		},
	};
}
