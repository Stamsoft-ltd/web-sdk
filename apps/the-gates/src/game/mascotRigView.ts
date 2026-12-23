import { RIG_ATLAS_SIZE, RIG_FRAMES } from './mascotRigAtlas.ts';
import {
	burst,
	drawSefi,
	REACTIONS,
	REST,
	sefi,
	type Draw,
	type Particle,
	type Sefi,
} from './mascotRig.ts';
import type { MascotReaction } from './mascotReactions.ts';
import { visualRect } from './visualRect.ts';

export const RIG_IMAGE = './assets/the-gates/mascot/sefi-rig.webp';
/** The part of the rig space a canvas shows: room for the leaps, the thrown key and the coins. */
export const RIG_VIEW = { left: -230, top: -560, width: 1400, height: 1620 } as const;
/**
 * The rig against the idle video it replaces (750 x 846 px), measured by fitting the assembled parts to
 * the video's first frame: 0.8 px per rig unit, no turn.
 */
const VIDEO = { width: 750, height: 846, scale: 0.8, x: 39.5 - 90, y: 63.8 - 38 } as const;
type Box = { left: number; top: number; width: number; height: number };
/** Canvas box that puts the rig exactly where the idle video would stand in `box`. */
export function rigBox(box: Box): Box {
	const k = box.width / VIDEO.width,
		u = k * VIDEO.scale;
	return {
		left: box.left + VIDEO.x * k + RIG_VIEW.left * u,
		top: box.top + VIDEO.y * k + RIG_VIEW.top * u,
		width: RIG_VIEW.width * u,
		height: RIG_VIEW.height * u,
	};
}

const VERTEX = `
attribute vec2 p;
attribute vec2 uv;
attribute vec2 a;
varying vec2 vUv;
varying vec2 vA;
uniform vec2 shift;
void main() {
	vUv = uv;
	vA = a;
	gl_Position = vec4(p + shift, 0.0, 1.0);
}`;
// Premultiplied. a.x: opacity, a.y: 1 adds light instead of covering.
const FRAGMENT = `
precision mediump float;
uniform sampler2D atlas;
uniform vec3 tint;
uniform vec4 solid;
varying vec2 vUv;
varying vec2 vA;
void main() {
	vec4 c = texture2D(atlas, vUv) * vA.x;
	// solid.a > 0: only the shape, in one colour (the light round her edge).
	vec3 rgb = solid.a > 0.0 ? solid.rgb * c.a * solid.a : c.rgb * tint;
	gl_FragColor = vec4(rgb, c.a * (solid.a > 0.0 ? solid.a : 1.0) * (1.0 - vA.y));
}`;
const STRIDE = 6;

let image: Promise<HTMLImageElement> | undefined;
/** The one texture all of her is drawn from; shared, and safe to call early to warm it. */
export function loadRigImage() {
	image ??= (async () => {
		const element = new Image();
		element.src = RIG_IMAGE;
		await element.decode();
		return element;
	})();
	image.catch(() => (image = undefined));
	return image;
}

function build(gl: WebGLRenderingContext, picture: HTMLImageElement) {
	const program = gl.createProgram()!;
	for (const [type, source] of [
		[gl.VERTEX_SHADER, VERTEX],
		[gl.FRAGMENT_SHADER, FRAGMENT],
	] as const) {
		const shader = gl.createShader(type)!;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS))
		throw new Error(`mascot rig program: ${gl.getProgramInfoLog(program)}`);
	gl.useProgram(program);
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	['p', 'uv', 'a'].forEach((name, i) => {
		const slot = gl.getAttribLocation(program, name);
		gl.enableVertexAttribArray(slot);
		gl.vertexAttribPointer(slot, 2, gl.FLOAT, false, STRIDE * 4, i * 8);
	});
	gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
	gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
	gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
	gl.generateMipmap(gl.TEXTURE_2D);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	gl.enable(gl.BLEND);
	gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
	gl.clearColor(0, 0, 0, 0);
	const at = (name: string) => gl.getUniformLocation(program, name);
	return { shift: at('shift'), tint: at('tint'), solid: at('solid') };
}
/** Evil: her fur darkens by this, and light of this colour stands round her edge. */
const EVIL_TINT = [0.74, 0.62, 0.7],
	EVIL_EDGE = [0.82, 0.2, 1];

export type RigView = {
	/** Stop drawing while she is off screen, or hold the rest pose for reduced motion. */
	set(state: { running: boolean; still: boolean }): void;
	destroy(): void;
};

/**
 * Draw Sefi into `canvas` every animation frame. `onready` fires once her first picture is up, `onend`
 * when the running reaction has played out, `onerror` if WebGL or the texture is not available.
 */
export function mountSefi(
	canvas: HTMLCanvasElement,
	on: { ready?: () => void; end?: (reaction: MascotReaction) => void; error?: () => void } = {},
	cat: Sefi = sefi,
): RigView {
	let dead = false,
		handle = 0,
		running = false,
		still = false,
		drawn = false,
		sizedAt = -Infinity,
		floats = new Float32Array(16384),
		used = 0;
	let gl: WebGLRenderingContext | null = null,
		uniforms: ReturnType<typeof build> | undefined;
	let particles: Particle[] = [],
		sparked = 0,
		sparkedFor: MascotReaction | null = null,
		sparkedFrom = 0,
		bursts = 0;

	const vertex = (x: number, y: number, u: number, v: number, alpha: number, add: number) => {
		floats[used++] = ((x - RIG_VIEW.left) / RIG_VIEW.width) * 2 - 1;
		floats[used++] = 1 - ((y - RIG_VIEW.top) / RIG_VIEW.height) * 2;
		floats[used++] = u;
		floats[used++] = v;
		floats[used++] = alpha;
		floats[used++] = add;
	};
	const draw: Draw = (frame, columns, rows, place, alpha = 1, additive = false) => {
		const [fx, fy, w, h] = RIG_FRAMES[frame],
			add = additive ? 1 : 0;
		if (used + columns * rows * 6 * STRIDE > floats.length) {
			const more = new Float32Array(floats.length * 2);
			more.set(floats);
			floats = more;
		}
		const corner = (i: number, j: number) => {
			const u = i / columns,
				v = j / rows,
				[x, y] = place(u, v);
			return [x, y, (fx + u * w) / RIG_ATLAS_SIZE.width, (fy + v * h) / RIG_ATLAS_SIZE.height] as const;
		};
		const grid = Array.from({ length: (rows + 1) * (columns + 1) }, (_, k) =>
			corner(k % (columns + 1), Math.floor(k / (columns + 1))),
		);
		for (let j = 0; j < rows; j++)
			for (let i = 0; i < columns; i++) {
				const a = j * (columns + 1) + i,
					c = a + columns + 1;
				for (const k of [a, a + 1, c, c, a + 1, c + 1]) vertex(...grid[k], alpha, add);
			}
	};
	/** As many pixels as she covers on screen, never more than the art has. */
	const size = (now: number) => {
		if (now - sizedAt < 400) return;
		sizedAt = now;
		const shown = visualRect(canvas).width * Math.min(2, window.devicePixelRatio || 1);
		if (!shown) return;
		const width = Math.round(Math.min(RIG_VIEW.width * 1.25, shown)),
			height = Math.round((width * RIG_VIEW.height) / RIG_VIEW.width);
		if (Math.abs(canvas.width - width) < 2) return;
		canvas.width = width;
		canvas.height = height;
		gl!.viewport(0, 0, width, height);
	};
	const spark = (s: number) => {
		const reaction = cat.reaction,
			from = s - cat.elapsed(s);
		if (reaction !== sparkedFor || (reaction && Math.abs(from - sparkedFrom) > 0.001)) {
			sparkedFor = reaction;
			sparkedFrom = from;
			sparked = 0;
		}
		if (reaction) {
			const due = REACTIONS[reaction].sparks;
			while (sparked < due.length && due[sparked].at <= cat.elapsed(s))
				particles.push(...burst(due[sparked++], s, ++bursts));
		}
		particles = particles.filter((p) => s < p.born + p.life);
	};
	const paint = (now: number) => {
		if (!gl || gl.isContextLost()) return;
		size(now);
		const s = now / 1000,
			live = cat.pose(s),
			pose = still ? { ...REST, nile: Math.round(live.nile), god: Math.round(live.god), evil: Math.round(live.evil) } : live;
		if (still) particles = [];
		else spark(s);
		used = 0;
		const marks: number[] = [];
		drawSefi(draw, pose, particles, s, () => marks.push(used / STRIDE));
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.bufferData(gl.ARRAY_BUFFER, floats.subarray(0, used), gl.STREAM_DRAW);
		const { shift, tint, solid } = uniforms!,
			end = used / STRIDE,
			[from = end, to = end] = marks;
		const run = (first: number, last: number) => last > first && gl!.drawArrays(gl!.TRIANGLES, first, last - first);
		gl.uniform2f(shift, 0, 0);
		gl.uniform3f(tint, 1, 1, 1);
		gl.uniform4f(solid, 0, 0, 0, 0);
		run(0, from);
		if (pose.evil > 0.01) {
			// Her own shape in light, a few times round her at two distances: a soft glowing edge.
			for (const [far, strength] of [[20, 0.1], [9, 0.26]])
				for (let i = 0; i < 10; i++) {
					const angle = (i / 10) * Math.PI * 2;
					gl.uniform2f(shift, (Math.cos(angle) * far * 2) / RIG_VIEW.width, (Math.sin(angle) * far * 2) / RIG_VIEW.height);
					gl.uniform4f(solid, EVIL_EDGE[0], EVIL_EDGE[1], EVIL_EDGE[2], strength * pose.evil * (0.85 + 0.15 * Math.sin(s * 3)));
					run(from, to);
				}
			gl.uniform2f(shift, 0, 0);
			gl.uniform4f(solid, 0, 0, 0, 0);
			const [r, g, b] = EVIL_TINT.map((c) => 1 + (c - 1) * pose.evil);
			gl.uniform3f(tint, r, g, b);
		}
		run(from, to);
		gl.uniform3f(tint, 1, 1, 1);
		run(to, end);
		if (!drawn) {
			drawn = true;
			on.ready?.();
		}
		const reaction = cat.reaction;
		if (reaction && (still || cat.done(s))) on.end?.(reaction);
	};
	const tick = (now: number) => {
		handle = 0;
		if (dead || !running) return;
		paint(now);
		handle = requestAnimationFrame(tick);
	};
	const start = async () => {
		try {
			const picture = await loadRigImage();
			if (dead) return;
			gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
			if (!gl) throw new Error('mascot rig: WebGL unavailable');
			uniforms = build(gl, picture);
			sizedAt = -Infinity;
			// The first picture is ready before she is shown.
			paint(performance.now());
		} catch {
			if (!dead) on.error?.();
		}
	};
	const lost = (event: Event) => event.preventDefault();
	const restored = () => void start();
	canvas.addEventListener('webglcontextlost', lost);
	canvas.addEventListener('webglcontextrestored', restored);
	void start();
	return {
		set(state) {
			// In place before she is shown: the canvas still holds the last picture from before.
			if (state.running && !running) {
				still = state.still;
				sizedAt = -Infinity;
				paint(performance.now());
			}
			running = state.running;
			still = state.still;
			if (running && !handle && !dead) handle = requestAnimationFrame(tick);
		},
		destroy() {
			dead = true;
			cancelAnimationFrame(handle);
			canvas.removeEventListener('webglcontextlost', lost);
			canvas.removeEventListener('webglcontextrestored', restored);
			gl?.getExtension('WEBGL_lose_context')?.loseContext();
		},
	};
}
