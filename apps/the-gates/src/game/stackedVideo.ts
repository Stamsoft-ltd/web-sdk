/**
 * Stacked-alpha video for Safari (user 2026-12-10: "we need to fix the cat on safari"). Safari's
 * HEVC-with-alpha path drew Sefi washed out with a pale, ragged glow. The Safari files are plain
 * H.264 with frames twice as tall: the top half is the colour premultiplied by alpha, the bottom
 * half is alpha as grey (tools/build-mascot-stacked.py). This draws such a <video> into a WebGL
 * canvas, recombining the halves, so the cat no longer depends on the browser's alpha decoding.
 */
const VERTEX = `
attribute vec2 p;
varying vec2 uv;
void main() {
	uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
	gl_Position = vec4(p, 0.0, 1.0);
}`;
// uv.y 0..1 over the visible frame: colour from the top half, alpha from the bottom half.
// Output is premultiplied (the canvas context default), clamped so colour never exceeds alpha.
const FRAGMENT = `
precision mediump float;
uniform sampler2D video;
varying vec2 uv;
void main() {
	vec3 colour = texture2D(video, vec2(uv.x, uv.y * 0.5)).rgb;
	float alpha = texture2D(video, vec2(uv.x, 0.5 + uv.y * 0.5)).r;
	gl_FragColor = vec4(min(colour, vec3(alpha)), alpha);
}`;

export type StackedPlayer = { destroy(): void };

function compile(gl: WebGLRenderingContext, type: number, source: string) {
	const shader = gl.createShader(type)!;
	gl.shaderSource(shader, source);
	gl.compileShader(shader);
	if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
		throw new Error(`stacked video shader: ${gl.getShaderInfoLog(shader)}`);
	return shader;
}

/** Mirror `video` into `canvas` every decoded frame until destroyed. Throws if WebGL is missing. */
export function playStacked(video: HTMLVideoElement, canvas: HTMLCanvasElement): StackedPlayer {
	const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
	if (!gl) throw new Error('stacked video: WebGL unavailable');
	const program = gl.createProgram()!;
	gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
	gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS))
		throw new Error(`stacked video program: ${gl.getProgramInfoLog(program)}`);
	gl.useProgram(program);
	const buffer = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
	const p = gl.getAttribLocation(program, 'p');
	gl.enableVertexAttribArray(p);
	gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
	const texture = gl.createTexture();
	gl.bindTexture(gl.TEXTURE_2D, texture);
	// Video frames are not power-of-two: no mipmaps, clamp, linear.
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
	gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

	let dead = false,
		handle = 0;
	const draw = () => {
		if (video.readyState < 2 || !video.videoWidth) return;
		const width = video.videoWidth,
			height = video.videoHeight / 2;
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
			gl.viewport(0, 0, width, height);
		}
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
	};
	const frameCallback = 'requestVideoFrameCallback' in video;
	const tick = () => {
		if (dead) return;
		draw();
		handle = frameCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
	};
	// Paused / seeked frames (held last frame, restart at 0) are drawn too.
	const redraw = () => draw();
	video.addEventListener('loadeddata', redraw);
	video.addEventListener('seeked', redraw);
	tick();
	return {
		destroy() {
			dead = true;
			if (frameCallback) video.cancelVideoFrameCallback(handle);
			else cancelAnimationFrame(handle);
			video.removeEventListener('loadeddata', redraw);
			video.removeEventListener('seeked', redraw);
			const lose = gl.getExtension('WEBGL_lose_context');
			lose?.loseContext();
		},
	};
}
