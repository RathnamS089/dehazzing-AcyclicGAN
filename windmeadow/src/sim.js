// Two small GPU simulations that follow the camera, stored in wrapped textures so they never need shifting.
// Sway: every 1.25 m the sward is a damped spring pushed by the wind, so it lags a gust, overshoots and settles.
// Trample: where feet and hooves have pressed the grass, and which way it lies. It recovers over about a minute.
import * as THREE from 'three';
import { U, material } from './shared.js';

export const STAMPS = 32;
const S = { value: Array.from({ length: STAMPS }, () => new THREE.Vector4(0, -999, 0, 1)) }, V = { value: Array.from({ length: STAMPS }, () => new THREE.Vector4()) };
export function stamp(i, p, vx, vz, r, k) { S.value[i].set(p.x, p.y, p.z, r); V.value[i].set(vx, vz, k, 0); }

const tri = 'void main() { gl_Position = vec4(position.xy, 0., 1.); }';
const head = (size, n) => /* glsl */`
uniform sampler2D uPrev; uniform vec2 uC, uOld; uniform float uDt, uReset;
const float SIZE_M = ${size.toFixed(1)}, RES = ${n.toFixed(1)};
vec2 place(vec2 uv) { vec2 a = uv * SIZE_M; return a + floor((uC - a) / SIZE_M + .5) * SIZE_M; }
bool fresh(vec2 p) { vec2 d = abs(p - uOld); return uReset > .5 || max(d.x, d.y) > SIZE_M * .5 - SIZE_M / RES; }
`;
const sway = head(320, 256) + /* glsl */`
void main() {
  vec2 uv = gl_FragCoord.xy / RES, p = place(uv), B = windTarget(p); vec4 s = texture2D(uPrev, uv);
  if (fresh(p)) { gl_FragColor = vec4(B, 0., 0.); return; }
  float k = 5.4 + 2.2 * textureLod(uNoise, p / 37., 0.).a, dt = uDt * .5; // rad/s: the sward's own rhythm varies
  for (int i = 0; i < 2; i++) { s.zw += ((B - s.xy) * k * k - s.zw * 2. * .24 * k) * dt; s.xy += s.zw * dt; }
  gl_FragColor = clamp(s, -9., 9.);
}`;
const trample = head(128, 512) + /* glsl */`
uniform vec4 uS[${STAMPS}], uV[${STAMPS}];
void main() {
  vec2 uv = gl_FragCoord.xy / RES, p = place(uv); vec4 s = texture2D(uPrev, uv);
  if (fresh(p)) s = vec4(0.);
  s.z = max(0., s.z * exp(-uDt / 46.) - uDt * .0035); s.w *= exp(-uDt * 3.);
  float y = textureLod(uHeight, worldUV(p), 0.).r;
  for (int i = 0; i < ${STAMPS}; i++) {
    vec4 q = uS[i], v = uV[i]; vec2 d = p - q.xz; float l = length(d); if (l > q.w * 1.7) continue;
    float near = smoothstep(1.5, .3, abs(y - q.y)) * v.z;
    float core = smoothstep(q.w * .85, q.w * .35, l) * near, part = smoothstep(q.w * 1.7, q.w * .5, l) * near, sp = length(v.xy);
    vec2 dir = normalize(d / max(l, .04) * .8 + v.xy / max(sp, .5) * .9 + 1e-4);
    float add = core * smoothstep(.15, .8, sp) * .95; if (add > s.z) { s.xy = normalize(mix(s.xy, dir, .5) + 1e-4); s.z = mix(s.z, add, .5); }
    if (part > s.w) { s.w = mix(s.w, part, .6); if (s.z < .25) s.xy = normalize(mix(s.xy, dir, .6) + 1e-4); }
  }
  gl_FragColor = s;
}`;

const meadow = /* glsl */`
void main() { vec2 uv = gl_FragCoord.xy / 4096., p = (uv - .5) * WORLD; vec3 r, t; float d; grassPalette(p, textureLod(uMask, uv, 0.).a, r, t, d); gl_FragColor = vec4(sqrt(t), coverAt(p)); }`;
const air = /* glsl */`
void main() { vec2 p = (gl_FragCoord.xy / 256. - .5) * AIR + uSwayC; gl_FragColor = vec4(cloudShadeRaw(vec3(p.x, textureLod(uHeight, worldUV(p), 0.).r, p.y)), gustAt(p), 0., 1.); }`;

export function createSim(renderer) {
  const scene = new THREE.Scene(), cam = new THREE.Camera(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g); mesh.frustumCulled = false; scene.add(mesh);
  const field = (n, frag, out, centre, extra = {}) => {
    const rt = [0, 1].map(() => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false }));
    const u = { uPrev: { value: null }, uC: { value: new THREE.Vector2() }, uOld: { value: new THREE.Vector2() }, uDt: { value: 0 }, uReset: { value: 1 }, ...extra }, m = material(tri, frag, { uniforms: u, depthTest: false, depthWrite: false }); let k = 0;
    const run = (dt, x, z) => { u.uC.value.set(x, z); u.uDt.value = dt; u.uPrev.value = rt[k].texture; out.value = null; k ^= 1; mesh.material = m; renderer.setRenderTarget(rt[k]); renderer.render(scene, cam); u.uOld.value.set(x, z); u.uReset.value = 0; out.value = rt[k].texture; centre.value.set(x, z); };
    run.target = () => rt[k]; return run;
  };
  const once = (n, frag, type, mips) => { const rt = new THREE.WebGLRenderTarget(n, n, { type, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: mips, depthBuffer: false }), m = material(tri, frag, { depthTest: false, depthWrite: false }); return { rt, draw() { mesh.material = m; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); } }; };
  const mead = once(4096, meadow, THREE.UnsignedByteType, true), airT = once(256, air, THREE.HalfFloatType, false); mead.draw(); U.uMeadow.value = mead.rt.texture;
  const a = field(256, sway, U.uSway, U.uSwayC), b = field(512, trample, U.uTrample, U.uTrampleC, { uS: S, uV: V }); let acc = 1;
  return { sway: () => a.target(), trample: () => b.target(), update(dt, cam3, player) {
    a(dt, cam3.x, cam3.z); U.uAir.value = null; airT.draw(); U.uAir.value = airT.rt.texture; acc += dt;
    if (acc > 0.05) { b(Math.min(acc, 0.1), player.x, player.z); acc = 0; } // 20 Hz is plenty, and half floats need visible steps
    renderer.setRenderTarget(null);
  } };
}
