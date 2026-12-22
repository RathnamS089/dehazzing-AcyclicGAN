// The great landmarks seen from the first hilltop, and the far country beyond the sea that closes every view.
import * as THREE from 'three';
import { material } from './shared.js';
import { PLACES as P, heightAt, rng } from './world.js';
import { place, mul } from './build.js';
import { addBox, addRound } from './collide.js';

const TAU = Math.PI * 2, r = rng(3301);
// A bent, tapering member through points [x, y, radius], flat in z by the factor f.
function member(K, pts, mat, col, f = 0.75, sides = 8) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))), n = pts.length * 3, ring = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPoint(t), d = c.getTangent(t), q = t * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(q)), R = pts[k][2] + (pts[k + 1][2] - pts[k][2]) * (q - k); ring.push(Array.from({ length: sides + 1 }, (_, s) => { const a = s / sides * TAU, u = Math.cos(a) * R; return [p.x - d.y * u, p.y + d.x * u, Math.sin(a) * R * f]; })); }
  for (let i = 0; i < n; i++) for (let s = 0; s < sides; s++) K.quad(ring[i][s], ring[i][s + 1], ring[i + 1][s + 1], ring[i + 1][s], mat, col, { uv: [[s, i * 1.6], [s + 1, i * 1.6], [s + 1, i * 1.6 + 1.6], [s, i * 1.6 + 1.6]] });
  const e = ring[n]; for (let s = 1; s < sides - 1; s++) K.quad(e[0], e[s], e[s + 1], e[s + 1], mat, col);
}

export function raise(Y, { rubble, bellAt, road }) {
  /* The Long Carry: a two-storey aqueduct that once took a lake over the valley. It stands seventy metres above the
     river, and its middle is gone. */
  {
    const [ax, az, bx, bz] = [-172, 392, 300, 470], n = 14, L = Math.hypot(bx - ax, bz - az), bay = L / n, yaw = Math.atan2(-(bz - az), bx - ax), ux = (bx - ax) / L, uz = (bz - az) / L, deck = 82, mid = 63, st = '#a0937c', gone = new Set([6, 7, 11]);
    for (let k = 0; k <= n; k++) {
      const x = ax + ux * bay * k, z = az + uz * bay * k, g = heightAt(x, z), alone = (gone.has(k) || k === n) && (gone.has(k - 1) || k === 0), h = alone ? mid - 24 - 8 * r() : mid - 14; if (g > h - 3 || road(x, z) < 6) continue;
      const K = Y.kit(x, z).at(place(x, 0, z, yaw)); for (let q = 0; q < 5; q++) { const y0 = q ? g + (h - g) * q / 5 : Math.min(g, 0) - 5, y1 = g + (h - g) * (q + 1) / 5, w = 9.4 - q * 0.75; K.box(0, y0, 0, w * 0.82, y1 - y0, w * 1.15, 'ashlar', mul(st, 0.80 + q * 0.055)); if (q) K.box(0, y0 - 0.4, 0, w * 0.82 + 0.8, 0.8, w * 1.15 + 0.8, 'ashlar', st); }
      if (g < 1) for (const s of [-1, 1]) K.lathe([[4.6, -5], [4.2, 5], [0.2, 9]], 0, 0, s * 4.6, 10, 'ashlar', mul(st, 0.8)); addBox(x, z, 3.9, 5.6, yaw, Math.min(g, 0) - 5, h);
      if (alone || gone.has(k) || gone.has(k - 1)) rubble(Y, x + 6, z + 8, 12, 14, st);
    }
    for (let k = 0; k < n; k++) {
      if (gone.has(k)) continue; const x = ax + ux * bay * k, z = az + uz * bay * k, right = gone.has(k + 1), left = gone.has(k - 1), M = place(x, 0, z, yaw), rough = (u) => 1.1 * Math.sin(u * 1.9 + k) + 0.7 * Math.sin(u * 4.3);
      const top = (u) => deck + (right && u > bay * 0.45 ? -((u - bay * 0.45) ** 1.32) * 0.72 + rough(u) : left && u < bay * 0.5 ? -((bay * 0.5 - u) ** 1.35) * 0.72 + rough(u) : 0);
      Y.kit(x, z).at(M).wall({ len: bay, t: 6.4, open: [{ c: bay / 2, w: bay - 8.4, spring: mid - 5 - (bay - 8.4) / 2 }], top: (u) => Math.min(mid, top(u)), col: st, base: mid - 22, step: 1.6 });
      Y.kit(x, z).at(M).wall({ len: bay, t: 4.6, open: [0, 1, 2].map((i) => ({ c: bay * (i + 0.5) / 3, w: 7.4, spring: deck - 8.2, sill: mid })), top, col: mul(st, 1.06), base: mid, step: 1.6 });
      if (!left && !right) { Y.kit(x, z).at(M).box(bay / 2, mid - 0.5, 0, bay, 1.1, 7.6, 'ashlar', st); Y.kit(x, z).at(M).box(bay / 2, deck, 0, bay, 1.2, 5.8, 'ashlar', st); }
    }
  }
  /* The Nine Askers: stone harps as tall as a minster, leaning in to a ring. Three have fallen silent. */
  {
    const { x: X, z: Z } = P.ring, st = '#b5ab97'; for (let k = 0; k < 9; k++) {
      const a = k / 9 * TAU + 0.18, d = 33, x = X + Math.sin(a) * d, z = Z + Math.cos(a) * d, y = heightAt(x, z); if (road(x, z) < 8) continue; const s = 1 + 0.22 * Math.sin(k * 2.7), broken = k === 2 || k === 6, K = Y.kit(x, z).at(place(x, y - 1.5, z, a, -0.20 - 0.05 * (k % 3), 0.05 * Math.sin(k * 4)).multiply(new THREE.Matrix4().makeScale(s, s, s)));
      member(K, [[-6.5, -2, 3.0], [-8.2, 9, 2.4], [-9.4, 19, 1.9], [-8.6, 28, 1.6], [-5.2, 34, 1.5]].slice(0, broken ? 3 : 5), 'stone', st);
      if (!broken) { member(K, [[-5.6, 33.6, 1.6], [-1, 32.2, 1.5], [3.2, 33.6, 1.35], [7.4, 38.5, 0.9], [8.6, 42.5, 0.35]], 'stone', st); member(K, [[6.4, -2, 2.0], [8.6, 10, 1.4], [8.4, 22, 1.2], [5.0, 34, 1.1]], 'stone', mul(st, 0.92)); for (let q = 0; q < 8; q++) { const t = q / 7; K.beam([-7.6 + 0.6 * Math.sin(t * 3) - t, 6 + t * 20, 0], [-2 + t * 7.4, 32.2 + t * 1.6, 0], 0.14, 'bronze', '#c79a4a'); } } else { member(K, [[6.4, -2, 2.0], [8.4, 7, 1.5], [8.8, 11 + k, 1.1]], 'stone', mul(st, 0.92)); rubble(Y, x, z, 9, 9, st); }
      K.box(0, 0, 0, 20, 1.9, 6.4, 'ashlar', mul(st, 0.8)); const c = Math.cos(a), q = Math.sin(a); for (const e of [-6.6, 6.6]) addRound(x + c * e * s, z - q * e * s, 2.2 * s, 20, y);
    }
  }
  /* Sunken Averley: its lake rose one spring and never went down. The bell-towers still lean out of the water. */
  {
    const { x: X, z: Z } = P.averley, st = '#8f8a7a'; const T = [[-10, 6, 25, 0.055, -0.06, 6.4], [13, -20, 18, -0.10, 0.05, 5.4], [22, 26, 14, 0.07, 0.13, 5], [-24, -30, 12, 0.12, 0.04, 4.6], [2, 48, 16, -0.05, -0.13, 5]];
    T.forEach(([dx, dz, h, rx, rz, w], k) => {
      const x = X + dx, z = Z + dz, yaw = 0.5 + k * 1.3, M = place(x, -4.5, z, yaw, rx, rz), K = Y.kit(x, z).at(M), H = h + 4.5; K.box(0, 0, 0, w, H - 5.4, w, 'ashlar', mul(st, 0.86 + 0.06 * (k % 3))); K.box(0, H - 5.7, 0, w + 0.7, 0.5, w + 0.7, 'ashlar', st);
      for (let q = 0; q < 4; q++) { const A = M.clone().multiply(place(0, 0, 0, q * Math.PI / 2)).multiply(place(-w / 2, 0, w / 2 - 0.35)); Y.kit(x, z).at(A).wall({ len: w, t: 0.7, open: [{ c: w / 2, w: w * 0.44, spring: H - 3.0, sill: H - 5.2, point: true }], top: () => H, col: st, base: H - 5.3, step: 1.5 }); }
      if (k !== 3) Y.kit(x, z).at(M).lathe([[w * 0.80, H - 0.1], [w * 0.40, H + 2.2], [0.05, H + w * 1.7]], 0, 0, 0, 4, 'slate', '#5d6c72', { smooth: false, a0: Math.PI / 4, a1: TAU + Math.PI / 4 }); const c = new THREE.Vector3(0, H - 2, 0).applyMatrix4(M); bellAt(c.x, c.y, c.z, w * 0.17, 0.10); addBox(x, z, w / 2, w / 2, yaw, -5, h);
    });
    for (let k = 0; k < 15; k++) { const a = r() * TAU, d = 14 + r() * 40, x = X + Math.sin(a) * d * 0.75, z = Z + Math.cos(a) * d * 1.2; if (heightAt(x, z) > -1.4 || T.some(([dx, dz]) => Math.hypot(X + dx - x, Z + dz - z) < 7)) continue; const K = Y.kit(x, z).at(place(x, -0.9 - r() * 1.4, z, r() * TAU, (r() - 0.5) * 0.22, (r() - 0.5) * 0.22)); Y.roof(K, 7 + r() * 4, 5.4, 0, 3.4, 'slate', '#5a676b', { gable: 'rubble', gcol: st }); if (k % 3 === 0) K.box(2, 1, 0.8, 1, 4.4, 1, 'rubble', st); }
  }
}

// Ranges across the water: three folds of far country, each only a shape and a wash of colour.
export function createFar() {
  const pos = [], tone = [], idx = [], seed = [[1, 2], [5, 3], [9, 4]], ridge = (a, f, s) => { // long tablelands broken by valleys, with worn edges
    const w = Math.sin(a * f + s) + 0.6 * Math.sin(a * (f + 3) + s * 2.1) + 0.35 * Math.sin(a * (f * 2 + 5) + s * 3.7), t = Math.min(1, Math.max(0, (w + 1.1) / 1.9)), table = t * t * (3 - 2 * t); return table * 0.86 + 0.05 * Math.sin(a * 37 + s) + 0.035 * Math.sin(a * 83 + s * 2) + 0.02 * Math.sin(a * 171); };
  [[2500, 150, 5], [3400, 270, 4], [4700, 440, 3]].forEach(([R, H, f], i) => {
    const N = 720, rows = 7; for (let k = 0; k <= N; k++) for (let j = 0; j < rows; j++) { const a = k / N * TAU, c = Math.round(f), t = j / (rows - 1), gap = 0.35 + 0.65 * Math.min(1, Math.max(0, 0.75 + 0.9 * Math.sin(a * (i + 2) + seed[i][0]))), h = H * gap * (0.25 + 0.75 * ridge(a, c, seed[i][0])), d = R + (1 - t) * -520 + 60 * Math.sin(a * 40 + j * 2.1) * (1 - t), e = h * (t ** 1.25) + (j && j < rows - 1 ? 18 * Math.sin(a * 90 + j * 1.7) * t : 0) - 6; pos.push(Math.cos(a) * d, e, Math.sin(a) * d); tone.push(t); }
    const b = i * (N + 1) * rows; for (let k = 0; k < N; k++) for (let j = 0; j < rows - 1; j++) { const p = b + k * rows + j; idx.push(p, p + 1, p + rows, p + rows, p + 1, p + rows + 1); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(tone, 1)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material('attribute float aT; varying vec3 vW, vN; varying float vT; void main() { vW = position; vN = normal; vT = aT; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', /* glsl */`varying vec3 vW, vN; varying float vT;
void main() { vec3 n = normalize(vN); if (n.y < 0.) n = -n; float a = texture(uNoise, vec2(vW.x + vW.z, vW.y * 3.) / 900.).a, b = texture(uNoise, vW.xz / 1500.).r; n = normalize(n + vec3(a - .5, 0., b - .5) * .5);
  vec3 c = mix(vec3(.055, .095, .050), vec3(.150, .165, .080), b); c = mix(c, vec3(.27, .26, .24), smoothstep(.45, .75, a * .5 + vT * .45)); float d = band(sat(dot(n, uLightDir) * .8 + .2));
  gl_FragColor = vec4(finish(haze(c * (uLightCol * d * cloudShadeRaw(vW) + uAmbSky), vW)), (1. - .94 * uFog) * (1. - .35 * uStorm) * smoothstep(0., 46., vW.y)); }`, { side: THREE.DoubleSide, transparent: true, depthWrite: true }));
  m.frustumCulled = false; m.renderOrder = 4.5; return m;
}

// Leaning shafts of light where the sun finds a gap in old walls. Each is a ribbon along the light that faces the viewer.
export function createShafts() {
  const at = [], M = P.minster, y = heightAt(M.x, M.z); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) at.push([M.x + s * 13, y + 9.5, M.z - 43 + k * 7.4, 1.5 + (k % 3) * 0.5]); for (let k = 0; k < 5; k++) at.push([M.x - 9 + k * 4.5, y + 19, M.z + 16 + (k % 2) * 9, 2.6]); for (const [dx, dz] of [[-4, 2], [3, -3], [0, 6]]) at.push([P.toll.x + dx, heightAt(P.toll.x, P.toll.z) + 9, P.toll.z + dz, 1.5]);
  for (let k = 0; k < 9; k++) at.push([-172 + (k + (k > 4 ? 4 : 0) + 0.5) * 33.7, 57, 392 + (k + (k > 4 ? 4 : 0) + 0.5) * 5.6, 8]); for (let k = 0; k < 5; k++) at.push([P.tollen.x - 60 + k * 30, 58, P.tollen.z + 16 - k * 8, 4]);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at.flat()), 4)); g.instanceCount = at.length;
  const m = new THREE.Mesh(g, material(/* glsl */`attribute vec4 aAt; varying vec2 vP; varying float vK; varying vec3 vW;
void main() { float t = position.y, len = aAt.w * 9. + 12.; vec3 ax = -uLightDir, c = aAt.xyz - ax * aAt.w * 1.5 + ax * len * t, V = normalize(cameraPosition - c), sd = normalize(cross(ax, V) + 1e-5); vP = position.xy; vW = c + sd * position.x * aAt.w * (1. + .35 * t); float d = distance(cameraPosition, c);
  vK = (.10 + .50 * uMood + .35 * uMist + .30 * uFog) * (1. - uNight) * smoothstep(3., 14., d) * smoothstep(700., 300., d) * (1. - .55 * uRain) * mix(.35, 1., cloudShade(aAt.xyz)) * (.35 + .65 * pow(sat(dot(-V, uLightDir) * .5 + .5), 2.)); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, /* glsl */`varying vec2 vP; varying float vK; varying vec3 vW;
void main() { float e = 1. - vP.x * vP.x, n = texture(uNoise, vec2(vP.x * .35 + vW.x * .01 + vW.z * .013, uTime * .012)).a, a = e * e * smoothstep(0., .12, vP.y) * smoothstep(1., .25, vP.y) * smoothstep(.2, .7, n) * vK; vec3 c = uLightCol * (.10 + .22 * uStorm) + uGlow * .10 + uAmbSky * .12 * uStorm; gl_FragColor = vec4(finish(c * a), 0.); }`, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  m.frustumCulled = false; m.renderOrder = 6; return m;
}
