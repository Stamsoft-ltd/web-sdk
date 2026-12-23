/**
 * Cartoon fire computed on the GPU (user 2026-12-22: polygon flames were "not very cool"). Noise rolls up
 * through a flame-shaped envelope; what stays above the threshold burns, so tongues split, curl and break
 * off by themselves. Colour steps from white-hot to deep red with soft edges to match the painted scene.
 */
import { Mesh, MeshGeometry, Shader } from 'pixi.js';

const vertex = `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
out float vAlpha;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform mat3 uTransformMatrix;
uniform vec4 uColor;
void main() {
	mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
	gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
	vUV = aUV;
	vAlpha = uColor.a * uWorldColorAlpha.a;
}`;
const fragment = `
precision highp float;
in vec2 vUV;
in float vAlpha;
out vec4 finalColor;
uniform float uTime;
uniform float uSeed;
float hash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
		mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
	// y climbs from the coals (0) to the tip (1); x is -1..1 across.
	float y = 1.0 - vUV.y, x = vUV.x * 2.0 - 1.0, t = uTime;
	float sway = noise(vec2(uSeed * 3.1, y * 1.5 - t * 1.3)) - 0.5;
	float curl = noise(vec2(x * 1.8 + uSeed, y * 2.6 - t * 2.1)) - 0.5;
	x += sway * y * 0.75 + curl * (0.12 + y * 0.6);
	float n = noise(vec2(x * 3.6 + uSeed * 7.0, y * 2.3 - t * 2.4)) * 0.68
		+ noise(vec2(x * 7.0 - uSeed * 5.0, y * 4.4 - t * 3.7)) * 0.32;
	float width = 0.80 * pow(max(1.0 - y, 0.0), 0.60) * (0.92 + 0.35 * y);
	float body = 1.0 - pow(abs(x) / max(width, 0.001), 1.7);
	float heat = body - (n * 2.5 - 0.52) * smoothstep(0.0, 0.7, y);
	heat -= smoothstep(0.62, 1.0, y) * 0.75;
	float core = heat - y * 0.42;
	vec3 c = mix(vec3(0.80, 0.13, 0.04), vec3(1.0, 0.36, 0.05), smoothstep(0.08, 0.2, heat));
	c = mix(c, vec3(1.0, 0.62, 0.10), smoothstep(0.16, 0.30, core));
	c = mix(c, vec3(1.0, 0.86, 0.32), smoothstep(0.38, 0.52, core));
	c = mix(c, vec3(1.0, 0.98, 0.82), smoothstep(0.62, 0.80, core));
	float a = smoothstep(0.0, 0.07, heat) * vAlpha;
	finalColor = vec4(c * a, a);
}`;

/** Flame `width` x `height` standing on y 0, centred on x 0. */
export function createFire(width: number, height: number, seed: number) {
	const w = width / 2,
		geometry = new MeshGeometry({
			positions: new Float32Array([-w, -height, w, -height, w, 0, -w, 0]),
			uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
			indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
		}),
		shader = Shader.from({
			gl: { vertex, fragment, name: 'gates-fire' },
			resources: {
				fire: { uTime: { value: 0, type: 'f32' }, uSeed: { value: seed, type: 'f32' } },
			},
		}),
		node = new Mesh({ geometry, shader });
	return {
		node,
		draw(t: number) {
			shader.resources.fire.uniforms.uTime = t;
		},
		destroy() {
			geometry.destroy(true);
			shader.destroy();
		},
	};
}
