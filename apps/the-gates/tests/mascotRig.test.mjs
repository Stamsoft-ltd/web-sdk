import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ACTS, burst, CHANNELS, createSefi, curve, drawSefi, faceLayers, IDLE_BEATS, idlePose, LIMITS, COVERED, DANCE_BEATS, EVIL_BEATS, GOD_BEATS, reactionPose, REACTIONS, REST, VARIANTS } from '../src/game/mascotRig.ts';
import { RIG_VIEW, rigBox } from '../src/game/mascotRigView.ts';
import { RIG_FRAMES } from '../src/game/mascotRigAtlas.ts';
import { mascotBox } from '../src/game/mascot.ts';
import { createMascotReactions } from '../src/game/mascotReactions.ts';

const NAMES = Object.keys(REACTIONS);
const wrap = (channel, v) => (channel === 'flip' ? v - 360 * Math.round(v / 360) : v);
/** Corner points of every part, in draw order. */
function outline(pose, now = 0, particles = []) {
	const parts = {};
	drawSefi((frame, columns, rows, place) => {
		parts[frame] = [place(0, 0), place(1, 0), place(1, 1), place(0, 1)];
	}, pose, particles, now);
	return parts;
}
const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('switching at any moment never makes a part jump', () => {
	const step = 1 / 60;
	// The fastest any corner moves in one frame while nothing switches, against the frames around a switch.
	let calm = 0,
		worst = { by: 0 };
	const states = [null, ...NAMES];
	for (const from of states)
		for (const to of states) {
			if (from === to) continue;
			for (let at = 0.05; at < 2.2; at += 0.19) {
				const cat = createSefi(() => 0);
				let s = 50.3,
					before;
				cat.pose(s);
				if (from) cat.play(from, s);
				const switchAt = s + at;
				let switched = false;
				for (; s < switchAt + 0.35; s += step) {
					if (!switched && s >= switchAt) cat.play(to, s), (switched = true);
					const parts = outline(cat.pose(s), s);
					if (before)
						for (const part of ['head', 'body', 'arm', 'tail', 'ear_L', 'key'])
							for (let i = 0; i < 4; i++) {
								const by = length(parts[part][i], before[part][i]);
								if (!switched) calm = Math.max(calm, part === 'key' ? 0 : by);
								else if (s < switchAt + 2 * step && by > worst.by) worst = { by, part, from, to, at };
							}
					before = parts;
				}
			}
		}
	// Rig units; one is about a third of a stage pixel. The key legitimately flies ~90 per frame.
	assert.ok(worst.by < 95, JSON.stringify({ worst, calm }));
});

test('position and speed carry over: the frame after a switch continues the movement', () => {
	const cat = createSefi(() => 0),
		step = 1 / 120;
	let s = 20;
	cat.play('bigwin', s);
	cat.pose(s);
	const track = [];
	for (; s < 20.6; s += step) track.push(cat.pose(s));
	const [a, b] = track.slice(-2);
	cat.play('spin', s);
	const c = cat.pose(s);
	for (const channel of CHANNELS) {
		if (['lid', 'smile', 'tongue', 'glow', 'squash', 'arm', 'reach'].includes(channel)) continue;
		const expected = wrap(channel, b[channel] - a[channel]),
			got = wrap(channel, c[channel] - b[channel]);
		assert.ok(Math.abs(expected - got) < 1 + Math.abs(expected) * 0.35, `${channel}: ${expected} then ${got}`);
	}
});

test('every reaction and idle beat starts and ends at rest, inside the safe ranges', () => {
	for (const beat of [...Object.values(REACTIONS), ...IDLE_BEATS, ...EVIL_BEATS, ...DANCE_BEATS, ...GOD_BEATS])
		for (const t of [0, beat.seconds]) {
			const pose = beat.pose(t);
			for (const channel in pose)
				assert.ok(Math.abs(wrap(channel, pose[channel])) < 0.02, `${channel} at ${t}: ${pose[channel]}`);
		}
	for (const name of NAMES) {
		const cat = createSefi(() => 0);
		cat.play(name, 10);
		for (let s = 10; s < 14; s += 0.02) {
			const pose = cat.pose(s);
			for (const channel in LIMITS) assert.ok(pose[channel] >= LIMITS[channel][0] && pose[channel] <= LIMITS[channel][1]);
			for (const channel of CHANNELS) assert.ok(Number.isFinite(pose[channel]), channel);
		}
		assert.ok(cat.done(14) && !cat.done(10.5));
	}
	// The idle never ends and never leaves a turned key behind.
	for (let s = 0; s < 60; s += 0.05) for (const v of Object.values(idlePose(s))) assert.ok(Number.isFinite(v));
});

test('the key is metal: same size in every pose (user 2026-12-22: "looks squashed")', () => {
	const [, , w, h] = RIG_FRAMES.key;
	for (const name of NAMES)
		for (let t = 0; t < REACTIONS[name].seconds; t += 0.05) {
			const [a, b, c] = outline({ ...REST, ...REACTIONS[name].pose(t) }).key;
			assert.ok(Math.abs(length(a, b) - w) < 0.01 && Math.abs(length(b, c) - h) < 0.01, `${name} ${t}`);
		}
});

test('one eye layer and one mouth layer at most', () => {
	const eyes = new Set(['blink_half', 'blink_closed', 'wink']);
	for (const name of NAMES)
		for (let t = 0; t < REACTIONS[name].seconds; t += 0.02) {
			const layers = faceLayers({ ...REST, ...REACTIONS[name].pose(t) });
			assert.ok(layers.filter((l) => eyes.has(l)).length <= 1 && layers.filter((l) => !eyes.has(l)).length <= 1);
			for (const layer of layers) assert.ok(RIG_FRAMES[layer], layer);
		}
	assert.deepEqual(faceLayers(REST), []);
});

test('she stays inside her canvas, thrown key included, and stands where the videos stood', () => {
	for (const name of NAMES)
		for (let t = 0; t < REACTIONS[name].seconds; t += 0.05)
			for (const [part, points] of Object.entries(outline({ ...REST, ...REACTIONS[name].pose(t) })))
				for (const [x, y] of points) {
					if (part === 'glow') continue;
					assert.ok(x > RIG_VIEW.left && x < RIG_VIEW.left + RIG_VIEW.width, `${name} ${t.toFixed(2)} ${part} x ${x}`);
					assert.ok(y > RIG_VIEW.top && y < RIG_VIEW.top + RIG_VIEW.height, `${name} ${t.toFixed(2)} ${part} y ${y}`);
				}
	const box = rigBox(mascotBox('base', 1200)),
		unit = box.width / RIG_VIEW.width;
	assert.ok(Math.abs(unit - 0.32) < 1e-9, '0.8 video px per unit, 0.4 stage units per video px');
	assert.ok(Math.abs(box.height / RIG_VIEW.height - unit) < 1e-9, 'not squashed');
	const feet = { x: box.left + (512 - RIG_VIEW.left) * unit, y: box.top + (1000 - RIG_VIEW.top) * unit };
	assert.ok(Math.abs(feet.x - 1080) < 12 && Math.abs(feet.y - 593) < 8, JSON.stringify(feet));
});

test('curves pass through their points and never overshoot', () => {
	const keys = [[0, 0], [0.2, 5], [0.5, 5], [1, -3]];
	for (const [t, v] of keys) assert.ok(Math.abs(curve(t, keys) - v) < 1e-9);
	for (let t = -0.2; t < 1.2; t += 0.01) assert.ok(curve(t, keys) <= 5 + 1e-9 && curve(t, keys) >= -3 - 1e-9);
	assert.equal(burst({ kind: 'dust', at: 0, count: 5 }, 1, 1).length, 5);
});

test('live reactions take over at once; nothing waits except the Loss after a spin', () => {
	const r = createMascotReactions();
	assert.equal(r.spin(false), 'spin');
	assert.equal(r.keys(), 'keys');
	assert.equal(r.win(), 'bigwin');
	assert.equal(r.spin(false), 'bigwin', 'the next spin does not cut Big Win short');
	assert.equal(r.ended('bigwin'), null);
});

test('her paws stay on the floor in every reaction while the body itself moves (user 2026-12-23)', () => {
	for (const name of NAMES) {
		let low = Infinity,
			high = -Infinity;
		for (let t = 0; t <= REACTIONS[name].seconds; t += 0.02) {
			const cat = createSefi(() => 0);
			cat.play(name, 10);
			const grid = [];
			drawSefi((frame, columns, rows, place) => {
				if (frame === 'body') grid.push(place(0.3, 0.98), place(0.4, 0.1));
			}, cat.pose(10 + t), [], 0);
			const paw = [302 + 0.3 * RIG_FRAMES.body[2], 543 + 0.98 * RIG_FRAMES.body[3]];
			assert.ok(length(grid[0], paw) < 12, `${name} at ${t}: ${grid[0]}`);
			low = Math.min(low, grid[1][1]);
			high = Math.max(high, grid[1][1]);
		}
		assert.ok(high - low > (name === 'sad' ? 25 : 40), `${name}: the chest travels ${high - low}`);
	}
});

test('eyes: on the board while a round runs, sad ones never scowl, back to the player after', () => {
	const cat = createSefi(() => 0);
	let s = 50;
	const run = (seconds, check = () => {}) => {
		for (const end = s + seconds; s < end; s += 1 / 60) check(cat.pose(s));
		return cat.pose(s);
	};
	run(1);
	cat.play('spin', s);
	cat.watch(true, s);
	run(0.25);
	run(0.1, (p) => assert.ok(p.lookX < -8, `looks at the board at once: ${p.lookX}`));
	run(1);
	run(0.8, (p) => assert.ok(p.lookX < -8, `and stays on it: ${p.lookX}`));
	cat.play(null, s);
	run(0.4);
	run(3, (p) => assert.ok(p.lookX < -8));
	cat.watch(false, s);
	cat.play('sad', s);
	run(0.6);
	run(0.9, (p) => {
		assert.ok(p.brow > 0.7 && p.sad > 0.7);
		assert.ok(!faceLayers(p).includes('blink_half'));
	});
	for (const name of ['sad', 'loss'])
		for (const [c, v] of Object.entries(REACTIONS[name].pose(REACTIONS[name].seconds))) assert.ok(Math.abs(v) < 0.02, `${name} ends with ${c} ${v}`);
});

for (const scene of ['nile', 'evil']) test(`${scene}: the burst covers the change, then clears off her`, () => {
	const cat = createSefi(() => 0);
	cat.enter(scene, 10);
	cat.perform(scene, 10);
	const at = (t) => cat.pose(10 + t);
	// Before it: the intro video in the Super bonus, her usual self when DEGEN is switched on.
	assert.ok(at(0.01).away === (scene === 'nile' ? 1 : 0) && at(0.01)[scene] === 0);
	const covered = at(COVERED);
	assert.ok(covered.away === 0 && covered.flash > 0.98, JSON.stringify(covered.flash));
	const clear = at(ACTS[scene].seconds);
	assert.ok(clear.flash === 0 && clear[scene] === 1);
	for (const [c, v] of Object.entries(ACTS[scene].pose(ACTS[scene].seconds))) assert.ok(Math.abs(v) < 0.02, `${c} ${v}`);
	cat.enter(null, 13);
	assert.ok(at(4)[scene] < 0.01, 'gone after the bonus');
});

test('the burst has its own colour from the first frame, whatever she was before', () => {
	const cat = createSefi(() => 0);
	for (let i = 0; i < 60; i++) cat.pose(5 + i / 60);
	cat.enter('evil', 6);
	cat.perform('evil', 6);
	for (let i = 1; i < 60; i++) assert.equal(cat.pose(6 + i / 60).gloom, 1);
	cat.enter('nile', 7);
	assert.equal(cat.pose(7.02).gloom, 0);
});

for (const act of ['god', 'bless']) test(`Hidden bonus, ${act}: wings and sun open once she has gathered herself, and stay`, () => {
	const cat = createSefi(() => 0);
	for (let i = 0; i < 60; i++) cat.pose(5 + i / 60);
	cat.enter('god', 6);
	cat.perform(act, 6);
	let before = cat.pose(6);
	for (let i = 1; i < 480; i++) {
		const p = cat.pose(6 + i / 60);
		if (i < 14) assert.ok(p.god < 0.02, `closed at ${i / 60}`);
		if (i > 60) assert.ok(p.god > 0.95, `open at ${i / 60}`);
		assert.ok(Math.abs(p.rise - before.rise) < 12 && Math.abs(p.beat - before.beat) < 6, `smooth at ${i / 60}`);
		before = p;
	}
	assert.ok(before.air === 0 && before.leg === 0);
	for (const [c, v] of Object.entries(ACTS[act].pose(ACTS[act].seconds))) assert.ok(Math.abs(v) < 0.02, `${c} ${v}`);
});

test('Normal bonus: she keeps dancing, also while she watches the reels, without snaps', () => {
	const cat = createSefi(() => 0);
	for (let i = 0; i < 60; i++) cat.pose(5 + i / 60);
	cat.enter('dance', 6);
	cat.perform('dance', 6);
	cat.watch(true, 8);
	const seen = { lo: 0, hi: 0 };
	let before = cat.pose(6);
	for (let i = 1; i < 600; i++) {
		const p = cat.pose(6 + i / 60);
		assert.ok(Math.abs(p.hips - before.hips) < 4 && Math.abs(p.rise - before.rise) < 8, `at ${i / 60}`);
		if (i > 180) (seen.lo = Math.min(seen.lo, p.hips)), (seen.hi = Math.max(seen.hi, p.hips));
		before = p;
	}
	assert.ok(seen.lo < -12 && seen.hi > 12 && before.dance === 1 && before.evil === 0);
});

test('splash jumps: paws hang in the air, are planted when she lands, and end at rest', async () => {
	const { sefiDrop, sefiLeap, LANDING_EXIT_MS } = await import('../src/game/entryMotion.ts');
	const height = { drop: (t) => sefiDrop(t * 1000).fall * 700 + sefiDrop(t * 1000).hop, leap: (t) => sefiLeap(t * 1000).hop };
	for (const [name, act] of Object.entries(ACTS)) {
		if (!height[name]) continue;
		let hung = 0;
		for (let t = 0; t <= act.seconds; t += 0.01) {
			const pose = act.pose(t);
			if (height[name](t) > 20) {
				hung = Math.min(hung, pose.pawL);
				assert.ok(pose.air > 0.3, `${name} ${t.toFixed(2)}: no shadow under her feet in the air`);
			} else if (height[name](t) === 0)
				for (const c of ['leg', 'pawL', 'pawR']) assert.ok(Math.abs(pose[c]) < 6, `${name} ${t.toFixed(2)} ${c} ${pose[c]}`);
		}
		assert.ok(hung < -30, name);
		for (const [c, v] of Object.entries(act.pose(act.seconds))) assert.ok(Math.abs(v) < 0.02, `${name} ends with ${c} ${v}`);
	}
	assert.deepEqual([sefiLeap(LANDING_EXIT_MS).way, sefiLeap(LANDING_EXIT_MS).hop], [1, 0], 'in place at the handover');
	// Continue pressed at any moment, even mid-fall: no jump in the pose.
	for (let at = 0.05; at < 2; at += 0.13) {
		const cat = createSefi(() => 0);
		cat.perform('drop', 10);
		let before;
		for (let t = 0; t <= at; t += 1 / 60) before = cat.pose(10 + t);
		cat.perform('leap', 10 + at, 10 + at + 0.002);
		const after = cat.pose(10 + at + 1 / 60);
		for (const c of ['rise', 'leg', 'pawL', 'pawR', 'head', 'arm', 'tail']) assert.ok(Math.abs(after[c] - before[c]) < 14, `${c} at ${at}`);
	}
	assert.deepEqual([sefiDrop(50, true).fall, sefiLeap(50, true).way], [0, 1], 'reduced motion: no jumps');
});

test('she holds the key: it passes through the fist, between the thumb and the fingers drawn over it', () => {
	const order = [];
	let key;
	drawSefi((frame, columns, rows, place) => {
		order.push(frame);
		if (frame === 'key') key = place;
	}, REST, [], 0);
	assert.deepEqual(order.filter((f) => ['arm', 'key', 'fist'].includes(f)), ['arm', 'key', 'fist']);
	const top = key(0.5, 0), bottom = key(0.5, 1);
	// The fingers span y 408..490 in the rig: the tip ends behind them, the teeth (key y 225..280) stay above.
	assert.ok(top[1] < 200 && bottom[1] > 425 && bottom[1] < 480, `${top} ${bottom}`);
});

test('the texture matches its recorded hash and is a power of two for mipmaps', () => {
	const file = readFileSync(new URL('../static/assets/the-gates/mascot/sefi-rig.webp', import.meta.url));
	const { assets } = JSON.parse(readFileSync(new URL('../static/assets/the-gates/mascot/provenance.json', import.meta.url), 'utf8'));
	assert.equal(createHash('sha256').update(file).digest('hex'), assets['sefi-rig.webp']);
	assert.deepEqual([1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)], [2048, 1024]);
});

test('on a phone she looks down at the board she stands on', () => {
	const cat = createSefi(() => 0);
	cat.pose(10);
	cat.watch(true, 10, true);
	for (let s = 10; s < 14; s += 1 / 60) {
		const p = cat.pose(s);
		if (s > 10.4) assert.ok(p.lookY > 3 && p.lookX < -8 && p.lookX > -21, `${p.lookX}, ${p.lookY}`);
	}
});

test('no two wins or losses in a row look alike (user 2026-12-23)', () => {
	assert.ok(VARIANTS.bigwin.length >= 4 && VARIANTS.sad.length >= 4 && VARIANTS.loss.length >= 3);
	for (const random of [() => 0, () => 0.999, Math.random]) {
		const cat = createSefi(random),
			looks = [];
		for (let k = 0; k < 12; k++) {
			cat.pose(100 * k);
			cat.play('bigwin', 100 * k);
			looks.push(cat.variant);
			cat.play(null, 100 * k + 5);
		}
		for (let k = 1; k < 12; k++) assert.notEqual(looks[k], looks[k - 1]);
		assert.ok(new Set(looks.slice(0, 4)).size === 4, 'all four before one repeats');
	}
});

test('every variant starts and ends at rest, keeps the key whole, the paws down and her inside the canvas', () => {
	const [, , w, h] = RIG_FRAMES.key,
		eyes = new Set(['blink_half', 'blink_closed', 'wink']);
	for (const name of NAMES)
		VARIANTS[name].forEach((_, i) => {
			const { seconds } = REACTIONS[name],
				at = (t) => `${name} ${i} at ${t.toFixed(2)}`;
			for (const t of [0, seconds])
				for (const [c, v] of Object.entries(reactionPose(name, i, t))) assert.ok(Math.abs(wrap(c, v)) < 0.02, `${at(t)}: ${c} ${v}`);
			const cat = createSefi(() => 0);
			cat.pose(10);
			cat.play(name, 10, i);
			let before;
			for (let t = 0; t < seconds; t += 1 / 60) {
				const pose = cat.pose(10 + t),
					parts = outline(pose, 10 + t),
					layers = faceLayers(pose);
				const [a, b, c] = parts.key;
				assert.ok(Math.abs(length(a, b) - w) < 0.01 && Math.abs(length(b, c) - h) < 0.01, at(t));
				assert.ok(layers.filter((l) => eyes.has(l)).length <= 1, at(t));
				if (pose.sad > 0.5) assert.ok(!layers.includes('blink_half'), `${at(t)}: scowls`);
				for (const [part, points] of Object.entries(parts))
					if (part !== 'glow')
						for (const [x, y] of points)
							assert.ok(x > RIG_VIEW.left && x < RIG_VIEW.left + RIG_VIEW.width && y > RIG_VIEW.top && y < RIG_VIEW.top + RIG_VIEW.height, `${at(t)} ${part}`);
				if (before)
					for (const part of ['head', 'body', 'arm', 'tail', 'ear_L', 'ear_R'])
						for (let k = 0; k < 4; k++) assert.ok(length(parts[part][k], before[part][k]) < 45, `${at(t)}: ${part} jumps ${length(parts[part][k], before[part][k])}`);
				before = parts;
			}
		});
});
