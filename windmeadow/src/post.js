// The finished picture: the scene is drawn in open-ended light, then given bloom, shafts of light from the sun, a filmic
// curve and a grade that follows the hour, the weather and the place.
import * as THREE from 'three';
import { U } from './shared.js';

const quadV = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: quadV, fragmentShader: 'precision highp float; varying vec2 vUv;\n#define sat(x) clamp(x, 0., 1.)\n' + frag, uniforms, depthTest: false, depthWrite: false });
const val = (v) => ({ value: v });

export function createPost(renderer) {
  const half = (w, h, samples = 0, depthBuffer = false) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const state = { level: 'high', w: 0, h: 0 }, scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  let main = null, chain = [], rays = null;
  const down = pass(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float first;
vec3 tap(vec2 o) { vec3 c = texture(t, vUv + o * px).rgb; if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.75, 1.9, l) / (1. + l * .12); } return c; }
void main() { vec3 c = tap(vec2(0.)) * .25; c += (tap(vec2(-1., -1.)) + tap(vec2(1., -1.)) + tap(vec2(-1., 1.)) + tap(vec2(1., 1.))) * .125; c += (tap(vec2(-2., 0.)) + tap(vec2(2., 0.)) + tap(vec2(0., -2.)) + tap(vec2(0., 2.))) * .0625; gl_FragColor = vec4(c, 1.); }`, { t: val(null), px: val(new THREE.Vector2()), first: val(0) });
  const up = pass(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float k;
void main() { vec3 c = texture(t, vUv).rgb * .25; for (int i = 0; i < 4; i++) { vec2 a = vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.); c += texture(t, vUv + a * px).rgb * .1875; } gl_FragColor = vec4(c * k, 1.); }`, { t: val(null), px: val(new THREE.Vector2()), k: val(1) });
  up.blending = THREE.AdditiveBlending; up.transparent = true;
  // Shafts: walk from each pixel toward the sun, gathering open sky (alpha 0) that the land and clouds leave uncovered.
  const shaft = pass(/* glsl */`uniform sampler2D t; uniform vec2 sun; uniform float aspect;
void main() {
  vec2 d = (sun - vUv) * .82 / 20.; float j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))), s = 0., w = 1., W = 0.; vec2 p = vUv + d * j;
  for (int i = 0; i < 20; i++) { vec4 c = texture(t, p); vec2 q = (p - sun) * vec2(aspect, 1.); float near = exp(-dot(q, q) * 5.); s += (1. - sat(c.a)) * smoothstep(.45, 1.7, dot(c.rgb, vec3(.33))) * near * w * step(0., p.x) * step(p.x, 1.) * step(p.y, 1.); W += w; w *= .955; p += d; }
  gl_FragColor = vec4(vec3(s / W), 1.);
}`, { t: val(null), sun: val(new THREE.Vector2()), aspect: val(1) });
  const G = { uExposure: U.uExposure, tShade: val(new THREE.Vector3(1, 1, 1)), tLight: val(new THREE.Vector3(1, 1, 1)), sat_: val(1), con: val(1), glowCol: U.uGlow };
  const last = pass(/* glsl */`uniform sampler2D t, tb, tr; uniform vec2 px, sun; uniform float shafts, bloom, paint, sat_, con, aspect; uniform vec3 tShade, tLight, glowCol;
vec3 film(vec3 c) { c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); return pow(sat(c), vec3(1. / 2.2)); }
// Smallest-variance quarter of the neighbourhood: flat dabs of colour with clean edges.
vec3 dab(vec2 uv, vec3 c0) {
  vec3 best = c0; float lo = 1e9;
  for (int q = 0; q < 4; q++) { vec2 s = vec2(q < 2 ? -1. : 1., (q & 1) == 0 ? -1. : 1.); vec3 m = vec3(0.), v = vec3(0.); for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) { vec3 c = min(texture(t, uv + s * vec2(float(i), float(j)) * px * 1.15).rgb, 4.); m += c; v += c * c; } m /= 9.; v = abs(v / 9. - m * m); float e = (v.r + v.g + v.b) / (dot(m, m) + .02); if (e < lo) { lo = e; best = m; } }
  return best;
}
void main() {
  vec3 c = texture(t, vUv).rgb; if (paint > 0.) c = mix(c, dab(vUv, c), paint);
  c += texture(tb, vUv).rgb * bloom;
  if (shafts > 0.) c += texture(tr, vUv).r * shafts * glowCol;
  c = film(c); float l = dot(c, vec3(.28, .62, .10));
  c = mix(vec3(l), c, sat_); c *= mix(tShade, tLight, smoothstep(.05, .72, l));
  // Watercolour: thin washes over warm paper, so nothing is ever quite black or fully saturated.
  c = sat(c); c = mix(vec3(dot(c, vec3(.28, .62, .10))), c, .88); c = pow(c, vec3(.93)) * vec3(.935, .928, .912) + vec3(.046, .044, .052); c += vec3(.010, .016, .022) * (1. - l); // shade never quite closes
  vec2 v = (vUv - .5) * vec2(min(aspect, 1.6) * .8, 1.); c = mix(c, vec3(.93, .91, .86) * (.35 + .65 * dot(c, vec3(.33))), .22 * smoothstep(.30, 1.1, dot(v, v) * 1.6));
  gl_FragColor = vec4(c + (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5) / 255., 1.);
}`, { t: val(null), tb: val(null), tr: val(null), px: val(new THREE.Vector2()), sun: val(new THREE.Vector2()), aspect: val(1), shafts: val(0), bloom: val(0.5), paint: val(0), ...G });

  const draw = (mat, target, clear = true) => { quad.material = mat; renderer.setRenderTarget(target); renderer.autoClear = clear; renderer.render(scene, cam); renderer.autoClear = true; };
  function resize(w, h) {
    if (w === state.w && h === state.h && state.made === state.level) return; state.w = w; state.h = h; state.made = state.level; main?.dispose(); rays?.dispose(); chain.forEach((c) => c.dispose()); chain = [];
    main = half(w, h, 4, true); main.resolveDepthBuffer = false; let a = w, b = h; const n = state.level === 'low' ? 3 : 5; for (let i = 0; i < n; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); chain.push(half(a, b)); } rays = half(Math.max(2, w >> 2), Math.max(2, h >> 2));
  }
  const s = new THREE.Vector3(), f = new THREE.Vector3();
  function render(world, camera) {
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(world, camera);
    let src = main; chain.forEach((c, i) => { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i ? 0 : 1; draw(down, c); src = c; });
    for (let i = chain.length - 1; i > 0; i--) { up.uniforms.t.value = chain[i].texture; up.uniforms.px.value.set(1 / chain[i].width, 1 / chain[i].height); up.uniforms.k.value = 0.8; draw(up, chain[i - 1], false); }
    const day = 1 - Math.min(1, U.uNight.value * 2), facing = camera.getWorldDirection(f).dot(U.uSunDir.value); let k = Math.max(0, facing) ** 1.5 * day * (0.55 + 0.7 * U.uMist.value + 0.5 * U.uFog.value + 0.35 * U.uCover.value) * (state.level === 'low' ? 0 : 1);
    if (k > 0.01) { s.copy(U.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera); shaft.uniforms.sun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5); const off = Math.max(Math.abs(s.x), Math.abs(s.y)); k *= Math.max(0, Math.min(1, (1.9 - off) / 0.8)); shaft.uniforms.t.value = chain[0] && main.texture; shaft.uniforms.aspect.value = state.w / state.h; if (k > 0.01) draw(shaft, rays); }
    const u = last.uniforms; u.t.value = main.texture; u.tb.value = chain[0].texture; u.tr.value = rays.texture; u.px.value.set(1 / state.w, 1 / state.h); u.aspect.value = state.w / state.h; u.shafts.value = k > 0.01 ? k * 1.5 : 0; u.bloom.value = 0.30; u.paint.value = state.level === 'ultra' ? 0.8 : state.level === 'high' ? 0.65 : 0; draw(last, null);
  }
  return { render, resize, state, grade: G };
}

// Hour, tint of the shade, tint of the light, saturation, contrast
const GRADE = [
  [0, [0.80, 0.94, 1.14], [0.96, 1.00, 1.06], 0.86, 0.10], [4.6, [0.82, 0.95, 1.14], [1.00, 0.99, 1.02], 0.92, 0.12], [6.4, [0.80, 0.97, 1.17], [1.03, 0.99, 0.95], 1.16, 0.26], [8.5, [0.85, 1.00, 1.12], [1.03, 1.00, 0.95], 1.13, 0.28], [12, [0.90, 1.01, 1.06], [1.03, 1.00, 0.95], 1.10, 0.32], [16, [0.88, 0.99, 1.07], [1.05, 1.00, 0.92], 1.10, 0.32],
  [18.5, [0.80, 0.95, 1.18], [1.06, 0.99, 0.90], 1.14, 0.20], [19.6, [0.82, 0.92, 1.15], [1.05, 0.97, 0.95], 1.05, 0.18], [21, [0.80, 0.94, 1.14], [0.96, 1.00, 1.06], 0.88, 0.10], [24, [0.80, 0.94, 1.14], [0.96, 1.00, 1.06], 0.86, 0.10],
];
export function setGrade(G, h, storm, mood) {
  let i = 0; while (GRADE[i + 1][0] < h) i++; const a = GRADE[i], b = GRADE[i + 1], t = (h - a[0]) / (b[0] - a[0]), m = (x, y) => x + (y - x) * t, g = Math.max(storm * 0.8, mood);
  // Storm and ruins drain to a green-gold monochrome.
  const lean = (v, to, k) => v + (to - v) * k; const S = [0.86, 0.98, 0.96], L = [1.05, 1.02, 0.86];
  G.tShade.value.set(...[0, 1, 2].map((c) => lean(m(a[1][c], b[1][c]), S[c], g))); G.tLight.value.set(...[0, 1, 2].map((c) => lean(m(a[2][c], b[2][c]), L[c], g))); G.sat_.value = m(a[3], b[3]) * (1 - 0.34 * g); G.con.value = m(a[4], b[4]) + 0.02 * g;
}
