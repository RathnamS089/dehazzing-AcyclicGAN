// The meadow: blades of several kinds, seed heads, clover and wildflowers.
// Geometry is one 8 m tile of plants in rank order; tiles are instanced around the camera. Every level of detail uses a
// prefix of the same list, and plants shrink away by rank with distance, so levels blend without pops.
import * as THREE from 'three';
import { material } from './shared.js';
import { createTufts } from './tufts.js';
import { TILE, TILES, SIZE, tileGrass, tileY, rng, noiseAt, maskAt } from './world.js';

const PER_TILE = 7800;       // blades per tile at density 1 beside the camera (120 per square metre)
export const MAX_DENSITY = 1.6;
const FULL = 8, RANGE = 280, POW = 1.42;
const density = (d) => Math.min(1, (FULL / Math.max(d, 0.01)) ** POW);
const LEVELS = [{ from: 0, seg: 5 }, { from: 6, seg: 3 }, { from: 20, seg: 2 }, { from: 58, seg: 1 }, { from: 115, seg: 1 }, { from: 185, seg: 1 }];

// Motion shared by every plant. The bend is a 2D angle that grows along the stem; integrating its tangent keeps the length exact.
const BEND = /* glsl */`
// xy: bend of the sward here; zw: how fast it is moving
vec4 swayAt(vec2 p) {
  vec2 d = abs(p - uSwayC); float k = smoothstep(156., 125., max(d.x, d.y));
  if (k <= 0.) return vec4(windTarget(p), 0., 0.);
  vec4 s = textureLod(uSway, p / 320., 0.); return k >= 1. ? s : mix(vec4(windTarget(p), 0., 0.), s, k);
}
vec4 trampleAt(vec2 p) { vec2 d = abs(p - uTrampleC); float e = max(d.x, d.y); return e > 62. ? vec4(0.) : textureLod(uTrample, p / 128., 0.) * smoothstep(62., 52., e); }
vec3 dirAt(vec2 a, vec2 b, float t) { vec2 q = a * t + b * t * t; float th = length(q); th = min(th, 2.5); vec2 d = normalize(q + 1e-5); return vec3(d.x * sin(th), cos(th), d.y * sin(th)); }
// a: even curvature, b: extra curvature toward the tip
vec3 stemAt(vec2 a, vec2 b, float L, float t, out vec3 T) {
  T = dirAt(a, b, t); if (t <= 0.) return vec3(0.);
  return (dirAt(a, b, t * .1127) * .27778 + dirAt(a, b, t * .5) * .44444 + dirAt(a, b, t * .8873) * .27778) * (t * L);
}
// Personal response: limp plants follow the slow sward, stiff ones follow the gust itself; tips trail the motion.
void windOn(vec2 xz, float soft, float rnd, inout vec2 a, inout vec2 b, out float gust) {
  vec4 s = swayAt(xz); gust = length(s.xy); float v = length(s.zw);
  a += s.xy * soft; b -= s.zw * .17 * soft;
  float f = uTime * (7.5 + rnd * 9.) + rnd * 61. + dot(xz, uWindDir) * 1.7, amp = (.018 + .085 * gust * gust + .02 * v) * (.6 + .8 * fract(rnd * 7.7)) * min(uWind + .15, 1.6);
  b += (vec2(-uWindDir.y, uWindDir.x) * sin(f) + uWindDir * sin(f * .73 + 1.3) * .6) * amp;
  float slow = uTime * (.8 + rnd * .9) + rnd * 37.; a += vec2(sin(slow), cos(slow * .83)) * .045 * (.4 + uWind);
}
float lie(vec4 tr, float rnd, inout vec2 a, inout vec2 b, inout float L) {
  if (tr.z + tr.w < .01) return 0.;
  float down = smoothstep(rnd * .55, rnd * .55 + .3, tr.z), part = tr.w * (1. - down), k = max(down, part * .85);
  a = mix(a, tr.xy * mix(.95, 1.42, down) + a * .12, k); b *= 1. - k; L *= 1. - .22 * down; return k;
}
vec3 leafLight(vec3 c, vec3 n, vec3 T, vec3 V, float t, vec3 sun, vec3 amb, float sheen) {
  float nl = dot(n, uLightDir), dif = sat(nl * .62 + .38) * .84, thru = sat(-nl) * .30 + pow(sat(dot(-V, uLightDir)), 3.) * (.30 + 1.05 * t);
  float th = dot(T, normalize(uLightDir + V)), sp = pow(max(1. - th * th, 0.), 44.) * sat(nl * 2. + .5) * sheen;
  float edge = pow(sat(dot(-V, uLightDir) * .55 + .45), 3.) * smoothstep(.55, 1., t) * .16; // the last inch catches the light
  return c * (sun * (dif + thru * vec3(1.35, 1.18, .42)) + amb) + sun * (sp * vec3(1., .93, .72) + edge * vec3(1.15, .94, .55));
}
`;

const bladeV = /* glsl */`
attribute vec2 aPos, aVert, aRnd, aTile;
#ifdef NEAR
varying vec3 vC, vN, vT, vSun, vAmb, vP, vX, vV; varying vec4 vHz;
#else
varying vec3 vCol;
#endif
${BEND}
void main() {
  float side = aVert.x, t = aVert.y;
  vec2 quarter = aTile + floor(aPos * .25) * 4.; // near tiles are drawn as quarters; hashing by quarter keeps every blade the same plant
  vec4 h = hash42(quarter * .73 + aRnd.y * vec2(913.7, 371.3)), h2 = hash42(quarter * .41 + aRnd.y * vec2(271.9, 617.1) + 5.);
  vec2 xz = aTile + aPos + (h.xy - .5) * .34;
  // Tussocks: plants gather toward the nearest clump centre and lean away from it.
  vec2 cell = floor(xz / .62), cc = (cell + .5 + (hash42(cell).xy - .5) * .8) * .62, off = xz - cc; float cl = hash42(cell + 77.).x; xz -= off * .34 * cl; off = xz - cc;
  vec2 uv = worldUV(xz); vec4 M = textureLod(uMask, uv, 0.), H = textureLod(uHeight, uv, 0.), md = meadowAt(xz);
  vec3 root = vec3(xz.x, H.x - .03, xz.y);
  float dist = distance(root, cameraPosition), D = min(1., pow(${FULL.toFixed(2)} / max(dist, .01), ${POW})), cover = md.a, keep = D * M.r * mix(.10, 1., cover), rank = aRnd.x / uDensity;
  float alive = smoothstep(0., .24, (keep - rank) / max(keep, .001)) * smoothstep(${RANGE}., ${RANGE - 80}., dist + h.x * 30.) * smoothstep(.45, 1.5, dist);
#ifdef NEAR
  vC = vN = vT = vSun = vAmb = vP = vX = vV = vec3(0.); vHz = vec4(0.);
#else
  vCol = vec3(0.);
#endif
  if (alive <= .01) { gl_Position = vec4(2., 2., 2., 1.); return; }

  // Kinds: short undergrowth, fine blades, broad drooping blades, dry straw.
  vec3 tip = duskTone(md.rgb * md.rgb), base = tip * GRASS_ROOT; float dry = sat(md.r * 2.4 - md.g * .75 - .55); // straw-coloured ground grows more straw
  float k = h2.x, under = step(k, .36), broad = step(.80, k) * step(k, .93), straw = step(.90 - dry * .20, k) * (1. - broad);
  vec4 clump = textureLod(uNoise, xz / 17., 0.); float tuft = smoothstep(.36, .66, textureLod(uNoise, xz / 7.3 + .31, 0.).a * .7 + clump.a * .3);
  float top = mix(.30, .92, M.a) * (.62 + .60 * clump.a) * mix(.62, 1.30, tuft) * (.45 + .55 * M.r) * mix(.45, 1., cover);
  float L = top * (.62 + .62 * h.z) * mix(1., mix(.36, .72, h2.y), under) * mix(1., 1.34, straw) * (.75 + .5 * cl) * alive;
  float ang = h.w * 6.2832; vec2 face = vec2(cos(ang), sin(ang));
  vec2 a = face * (.10 + .30 * h.x) + off * .95 + (clump.rg - .5) * .5, b = face * (.28 + .75 * h2.y * h2.y + broad * .70) * (1. - .45 * straw);
  float gust; windOn(xz, mix(.62, 1.18, h2.z) * mix(1., .6, under) * mix(1., .72, straw), h.y, a, b, gust);
  float flat_ = dist < 90. ? lie(trampleAt(xz), h2.w, a, b, L) : 0.;
  vec3 T, P = root + stemAt(a, b, L, t, T);

  // Width: tapered, wider with distance to hold coverage, and never quite edge-on to the viewer.
  vec3 V = normalize(cameraPosition - P); vec2 sd = vec2(-face.y, face.x), scr = normalize(vec2(-V.z, V.x));
  sd = normalize(mix(sd, scr * (dot(sd, scr) < 0. ? -1. : 1.), .22 + .6 * smoothstep(14., 60., dist)));
  float w = .0094 * (.7 + .7 * h.x) * (1. + broad * .55 - straw * .50) * pow(1. / D, .80) * (.45 + .55 * alive) / sqrt(clamp(uDensity, .4, 1.6));
  vec3 S = normalize(vec3(sd.x, 0., sd.y) - T * dot(vec3(sd.x, 0., sd.y), T));
  P += S * side * w * (1. - pow(t, 2.2)) * (.72 + .75 * t * (1. - t) * 2.);
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);

  vec3 gn = vec3(H.y, sqrt(max(0., 1. - dot(H.yz, H.yz))), H.z), n = cross(S, T); float flip = dot(n, V) < 0. ? -1. : 1.; n *= flip;
  float far = smoothstep(9., 75., dist);
  // Colour: pale sheath, green body, tips that yellow or brown; straw and undergrowth differ.
  vec3 c = mix(base, tip, smoothstep(-.1, .75, t)); c *= mix(.86, 1.16, h.z) * mix(vec3(.96, 1., .96), vec3(1.10, 1., .84), h2.w); c = mix(c, c * vec3(1.34, 1.20, .92), t * t * .7);
  c = mix(c, duskTone(vec3(.440, .350, .180)) * (.78 + .4 * h.y), max(straw * .85, smoothstep(.62, 1., t) * step(.72 - dry * .35, h2.y) * .75));
  c = mix(c, c * vec3(.86, .94, .86), under * .6); c *= mix(.52, 1., smoothstep(0., .22, t + under * .05 + smoothstep(8., 34., dist)));
  float g = smoothstep(.34, 1.0, gust); c = mix(c, duskTone(vec3(.350, .315, .175)), g * t * mix(.62, .50, far) * mix(.4, 1., h2.z)); // pale undersides turned up by a gust
  float below = max(0., top * 1.02 - (P.y - root.y)) * (1. - .75 * flat_) * mix(1., .22, smoothstep(8., 42., dist));
  float ao = mix(.30, 1., pow(sat((P.y - root.y) / max(top, .05) + .04), .75)); ao = mix(ao, 1., smoothstep(8., 45., dist) * .6 + flat_ * .3);
  vec3 sun = uLightCol * (shadowAt(P + vec3(0., .06, 0.)) * airAt(root).x * swardLight(below)), amb = mix(uAmbGround * .8, uAmbSky, .25 + .75 * t) * ao * H.a;
  vec4 hz = airOf(P);
#ifdef NEAR
  vC = c; vN = normalize(mix(n, gn, .62 + .2 * far)); vT = T; vX = S * side; vSun = sun; vAmb = amb; vV = V; vP = vec3(t, broad, .10 + .16 * h.x); vHz = hz;
#else
  n = normalize(mix(n, gn, .62 + .30 * far));
  vCol = mix(leafLight(c, n, T, V, t, sun, amb, .13 * t * (1. - far)), hz.rgb, hz.a);
#endif
}`;
const bladeF = /* glsl */`
#ifdef NEAR
varying vec3 vC, vN, vT, vSun, vAmb, vP, vX, vV; varying vec4 vHz;
${BEND}
void main() {
  // A folded blade: each half tilts away from a darker midrib.
  float s = length(vX), rib = smoothstep(.30, .0, s); vec3 T = normalize(vT), n = normalize(vN + vX * .34 * (1. + vP.y * .5)), V = normalize(vV);
  vec3 c = vC * (1. - rib * .10 * (.4 + vP.y)) * (.93 + .14 * s);
  gl_FragColor = vec4(finish(mix(leafLight(c, n, T, V, vP.x, vSun, vAmb, vP.z * (.3 + vP.x)), vHz.rgb, vHz.a)), 1.);
}
#else
varying vec3 vCol; void main() { gl_FragColor = vec4(finish(vCol), 1.); }
#endif`;

// Everything that is not a plain blade: a bending stem with parts attached to it.
// aQ: offset across, along and out from the stem (in units of uSize); aT: position on the stem, palette slot, brightness, thinness.
const plantV = /* glsl */`
attribute vec2 aPos, aRnd, aTile; attribute vec3 aQ; attribute vec4 aT;
uniform vec3 uPal[6]; uniform vec4 uKind; /* length, size, softness, which */ uniform vec2 uReach; /* full to, gone by */
varying vec3 vCol;
${BEND}
void main() {
  vec4 h = hash42(aTile * .73 + aRnd.y * vec2(513.7, 771.3) + uKind.w * 9.1); vCol = vec3(0.);
  vec2 xz = aTile + aPos + (h.xy - .5) * 1.5, uv = worldUV(xz);
  vec4 M = textureLod(uMask, uv, 0.), H = textureLod(uHeight, uv, 0.); float cover = meadowAt(xz).a;
  // Each kind keeps to its own drifts.
  float n1 = textureLod(uNoise, xz / 83. + uKind.w * .171, 0.).r, n2 = textureLod(uNoise, xz / 21. + uKind.w * .37, 0.).a, want;
  if (uKind.w < 2.) want = M.r * (.12 + .88 * M.a) * smoothstep(.34, .62, n1 * .7 + n2 * .3) * cover;
  else if (uKind.w < 3.) want = M.r * smoothstep(.50, .62, n1 * .55 + n2 * .45) * (1. - .8 * M.a);
  else want = M.r * M.b * smoothstep(.46, .60, n1 * .7 + n2 * .3);
  vec3 root = vec3(xz.x, H.x - .02, xz.y); float dist = distance(root, cameraPosition);
  float keep = want * min(1., pow(uReach.x / dist, 1.15)), alive = smoothstep(0., .25, (keep - aRnd.x) / max(keep, .001)) * smoothstep(uReach.y, uReach.y * .7, dist) * smoothstep(.6, 1.6, dist);
  if (alive <= .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float top = mix(.26, .90, M.a) * .95, L = (uKind.w > 1.5 && uKind.w < 2.5 ? mix(.07, .16, h.z) : max(uKind.x, top * 1.12) * (.78 + .42 * h.z)) * alive;
  float ang = h.w * 6.2832; vec2 face = vec2(cos(ang), sin(ang)), a = face * (.05 + .16 * h.x), b = face * .25; float gust; windOn(xz, uKind.z * mix(.8, 1.15, h.y), h.x, a, b, gust);
  float flat_ = dist < 90. ? lie(trampleAt(xz), h.y, a, b, L) : 0.;
  vec3 T, P = root + stemAt(a, b, L, aT.x, T), V = normalize(cameraPosition - P);
  float grow = (1. + smoothstep(uReach.x, uReach.y, dist) * 1.7), sz = uKind.y * (.8 + .45 * h.x) * alive * grow;
  vec3 X = normalize(cross(T, vec3(face.x, .01, face.y))), Z = cross(X, T), n; vec3 c = uPal[int(aT.y + .5)] * aT.z;
  if (aT.y < .5) { X = normalize(cross(vec3(0., 1., 0.), V)); P += X * aQ.x * .0034 * grow; n = normalize(V + T * .2); c = mix(c, c * .5, 1. - aT.x); }
  else { vec3 o = X * aQ.x + T * aQ.y + Z * aQ.z; P += o * sz; n = normalize(o + T * .35); if (dot(n, V) < 0.) n = mix(n, -n, .5); }
  c = duskTone(c * (.85 + .3 * h.y)); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
  float below = max(0., top - (P.y - root.y)), nl = dot(n, uLightDir);
  vec3 sun = uLightCol * (shadowAt(P + vec3(0., .05, 0.)) * airAt(root).x * swardLight(below)); float ao = mix(.35, 1., sat((P.y - root.y) / max(top, .05)));
  float thru = (pow(sat(dot(-V, uLightDir)), 3.) * 1.25 + sat(-nl) * .5) * aT.w;
  vCol = haze(c * (sun * (sat(nl) * .75 + .18 + thru) + uAmbSky * ao), P);
}`;
const flat = 'varying vec3 vCol; void main() { gl_FragColor = vec4(finish(vCol), 1.); }';

// Additive low-discrepancy sequence: any prefix of it covers the tile evenly.
const spot = (i, s = 0) => [((0.5 + s * 0.31 + i * 0.7548776662466927) % 1) * TILE, ((0.5 + s * 0.17 + i * 0.5698402909980532) % 1) * TILE];

function instanced(attrs, index, max) {
  const g = new THREE.InstancedBufferGeometry();
  for (const [k, [arr, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(arr, n));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0; return g;
}

function bladeGeometry(count, seg, max, quarter) {
  if (quarter) count >>= 2;
  const vpb = seg * 2 + 1, ipb = (seg * 2 - 1) * 3, pos = new Float32Array(count * vpb * 2), vert = new Float32Array(count * vpb * 2), rnd = new Float32Array(count * vpb * 2), idx = new Uint32Array(count * ipb), r = rng(5); let seed = 0;
  for (let i = 0, v = 0, q = 0; i < count; i++) {
    const n = quarter ? i : i >> 2, q4 = quarter ? 0 : i & 3; if (quarter || !q4) seed = r();
    const [sx, sz] = spot(n), x = sx / 2 + (q4 & 1) * 4, z = sz / 2 + (q4 >> 1) * 4, s = seed, b = v;
    for (let k = 0; k < vpb; k++, v++) {
      const row = k >> 1, tip = k === vpb - 1;
      pos[v * 2] = x; pos[v * 2 + 1] = z; vert[v * 2] = tip ? 0 : k & 1 ? 1 : -1; vert[v * 2 + 1] = tip ? 1 : (row / seg) ** 0.9; rnd[v * 2] = n * 4 / PER_TILE; rnd[v * 2 + 1] = s;
    }
    for (let k = 0; k < seg - 1; k++) { const a = b + k * 2; idx[q++] = a; idx[q++] = a + 1; idx[q++] = a + 2; idx[q++] = a + 1; idx[q++] = a + 3; idx[q++] = a + 2; }
    idx[q++] = b + vpb - 3; idx[q++] = b + vpb - 2; idx[q++] = b + vpb - 1;
  }
  const g = instanced({ aPos: [pos, 2], aVert: [vert, 2], aRnd: [rnd, 2] }, idx, max); g.userData = { count, ipb, quarter };
  return g;
}

// Parts are triangles [x, y, z] in the stem's frame. d: detail, 1 near and 0 far.
const tau = 6.2832, petals = (add, n, len, wide, cup, t, slot, thin, shade = 1) => { for (let k = 0; k < n; k++) { const a = k / n * tau, p = (u, w, y) => [Math.cos(a) * u - Math.sin(a) * w, y, Math.sin(a) * u + Math.cos(a) * w]; add([p(0.12, 0, 0), p(len * 0.62, -wide, cup * 0.6), p(len, 0, cup)], t, slot, thin, shade * 0.9); add([p(0.12, 0, 0), p(len, 0, cup), p(len * 0.62, wide, cup * 0.6)], t, slot, thin, shade); } };
const button = (add, r, y, t, slot, n = 5) => { for (let k = 0; k < n; k++) { const a = k / n * tau, b = (k + 1) / n * tau; add([[0, y + r * 0.6, 0], [Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(b) * r, y, Math.sin(b) * r]], t, slot, 0.2, 0.85 + (k % 2) * 0.25); } };
const sliver = (add, t, a, out, up, w, slot, shade, drop = 0) => { const c = Math.cos(a), s = Math.sin(a); add([[-s * w, 0, c * w], [s * w, 0, -c * w], [c * out, up - drop, s * out]], t, slot, 1, shade); };
const KINDS = [
  // 0 open panicle: a loose, trembling seed head
  { n: 300, stem: 3, len: 0.60, size: 0.085, soft: 1.25, reach: [30, 165], pal: ['#a39255', '#c9ab6c', '#e0c88e', '#b58f62'], make: (add, d) => { const m = d ? 13 : 3; for (let k = 0; k < m; k++) { const q = k / m; sliver(add, 0.70 + 0.30 * q, k * 2.4, (1 - q * 0.75) * 0.85, 0.75, (d ? 0.10 : 0.2) * (1.1 - q * 0.5), 1 + (k % 3), 0.85 + 0.3 * q); } } },
  // 1 foxtail: a dense bristled ear
  { n: 150, stem: 3, len: 0.52, size: 0.046, soft: 1.05, reach: [26, 140], pal: ['#99904f', '#d0b77c', '#e4d3a0', '#bf9f68'], make: (add, d) => { const m = d ? 16 : 3; for (let k = 0; k < m; k++) { const q = k / m; sliver(add, 0.80 + 0.19 * q, k * 2.4, 0.55 * Math.sin((q * 0.8 + 0.2) * 3.0) + 0.1, 0.9, d ? 0.2 : 0.42, 1 + (k % 3), 0.8 + 0.35 * q); } } },
  // 2 clover: three leaflets with a pale chevron, close to the ground
  { n: 420, stem: 1, len: 0.1, size: 0.030, soft: 0.25, reach: [10, 34], pal: ['#5b7a3a', '#4f7f3a', '#7da05a', '#d9cfc6'], make: (add, d, i) => { if (i % 9 === 0) { for (let k = 0; k < (d ? 9 : 4); k++) sliver(add, 1, k * 2.4, 0.42, 0.55, 0.16, 3, 0.9 + (k % 2) * 0.15); return; } for (let k = 0; k < 3; k++) { const a = k / 3 * tau + 0.3, p = (u, w, y) => [Math.cos(a) * u - Math.sin(a) * w, y, Math.sin(a) * u + Math.cos(a) * w]; add([p(0, 0, 0), p(0.62, -0.42, 0.12), p(1, 0, 0.04)], 1, 1, 0.7, 0.92); add([p(0, 0, 0), p(1, 0, 0.04), p(0.62, 0.42, 0.12)], 1, 1, 0.7, 1.05); if (d) add([p(0.36, -0.22, 0.09), p(0.66, 0, 0.055), p(0.36, 0.22, 0.09)], 1, 2, 0.7, 1); } } },
  // 3 moon-daisy  4 coral bell  5 blue sage  6 cream umbel  7 buttercup
  { n: 90, stem: 2, len: 0.34, size: 0.024, soft: 0.8, reach: [26, 150], pal: ['#6c7f45', '#efe9da', '#d9a02a'], make: (add, d) => { petals(add, d ? 11 : 3, 1, d ? 0.16 : 0.6, 0.05, 1, 1, 0.7); button(add, 0.32, 0.03, 1, 2, d ? 5 : 3); } },
  { n: 90, stem: 2, len: 0.40, size: 0.027, soft: 0.95, reach: [26, 150], pal: ['#6c7f45', '#cf4e33', '#4a2620'], make: (add, d) => { petals(add, d ? 5 : 3, 1, d ? 0.55 : 0.8, 0.62, 1, 1, 1); if (d) button(add, 0.22, 0.02, 1, 2, 4); } },
  { n: 100, stem: 2, len: 0.42, size: 0.024, soft: 0.7, reach: [26, 150], pal: ['#5f7347', '#5a4fa0', '#7f73c4'], make: (add, d) => { const m = d ? 14 : 3; for (let k = 0; k < m; k++) { const q = k / m; sliver(add, 0.66 + 0.33 * q, k * 2.4, 0.72 - q * 0.45, 0.35, d ? 0.22 : 0.42, 1 + (k % 2), 0.85 + q * 0.3); } } },
  { n: 70, stem: 2, len: 0.46, size: 0.040, soft: 0.65, reach: [26, 150], pal: ['#748250', '#e6dfc6', '#cfc79f'], make: (add, d) => { const m = d ? 13 : 4; for (let k = 0; k < m; k++) { const R = Math.sqrt((k + 0.5) / m), a = k * 2.4, x = Math.cos(a) * R, z = Math.sin(a) * R, w = d ? 0.2 : 0.42, y = 0.35 - R * R * 0.18; add([[x - w, y, z - w * 0.6], [x + w, y, z - w * 0.6], [x, y + 0.05, z + w]], 1, 1 + (k % 2), 0.5, 0.9 + (k % 3) * 0.08); if (d) add([[0, -0.75, 0], [x * 0.96, y, z], [x * 0.96 + 0.05, y, z + 0.05]], 1, 0, 0.3, 1); } } },
  { n: 120, stem: 2, len: 0.26, size: 0.015, soft: 0.8, reach: [20, 110], pal: ['#6c7f45', '#e0ae1e', '#b9861a'], make: (add, d) => { petals(add, d ? 5 : 3, 1, 0.52, 0.4, 1, 1, 0.8); if (d) button(add, 0.25, 0.1, 1, 2, 4); } },
];

function plantGeometry(K, d, count, max, kind) {
  const pos = [], rnd = [], q = [], T = [], idx = [], r = rng(8 + kind); let v = 0;
  for (let i = 0; i < count; i++) {
    const p = spot(i, kind), s = r(), put = (o, t, slot, shade, thin) => { pos.push(p[0], p[1]); rnd.push(i / K.n, s); q.push(...o); T.push(t, slot, shade, thin); v++; };
    const m = d ? K.stem : 1; for (let k = 0; k <= m; k++) { put([-1, 0, 0], k / m, 0, 1, 0.3); put([1, 0, 0], k / m, 0, 1, 0.3); if (k < m) idx.push(v - 2, v - 1, v, v - 1, v + 1, v); }
    K.make((tri, t, slot, thin, shade) => { idx.push(v, v + 1, v + 2); for (const o of tri) put(o, t, slot, shade, thin); }, d, i);
  }
  return instanced({ aPos: [new Float32Array(pos), 2], aRnd: [new Float32Array(rnd), 2], aQ: [new Float32Array(q), 3], aT: [new Float32Array(T), 4] }, new Uint32Array(idx), max);
}

// Which kinds can grow in a tile (the shader's own rule, sampled on the CPU), worked out the first time it is needed.
const kindsIn = new Uint16Array(TILES * TILES), step = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
function kindsAt(t, x, z) {
  if (kindsIn[t]) return kindsIn[t]; let bits = 1 << 15;
  for (let w = 0; w < KINDS.length; w++) for (let k = 0; k < 9; k++) {
    const X = x + (k % 3) * 4, Z = z + Math.floor(k / 3) * 4, n1 = noiseAt(X / 83 + w * 0.171, Z / 83 + w * 0.171, 0), n2 = noiseAt(X / 21 + w * 0.37, Z / 21 + w * 0.37, 0 + 3), tall = maskAt(X, Z, 3);
    const want = w < 2 ? (0.12 + 0.88 * tall) * step(0.34, 0.62, n1 * 0.7 + n2 * 0.3) : w < 3 ? step(0.5, 0.62, n1 * 0.55 + n2 * 0.45) * (1 - 0.8 * tall) : maskAt(X, Z, 2) * step(0.46, 0.6, n1 * 0.7 + n2 * 0.3);
    if (want > 0.04) { bits |= 1 << w; break; }
  }
  return (kindsIn[t] = bits);
}

export function createGrass() {
  const group = new THREE.Group(), side = THREE.DoubleSide;
  const near = material(bladeV, bladeF, { side, defines: { NEAR: 1 } }), mat = material(bladeV, bladeF, { side });
  const caps = [40, 150, 190, 400, 800, 1300];
  const levels = LEVELS.map((l, i) => {
    const m = new THREE.Mesh(bladeGeometry(Math.ceil(PER_TILE * MAX_DENSITY * density(l.from - 1)), l.seg, caps[i], i < 2), i < 1 ? near : mat);
    m.frustumCulled = false; m.renderOrder = 0; group.add(m); return { ...l, m, cap: caps[i], n: 0 };
  });
  const plants = KINDS.flatMap((K, kind) => {
    const pal = Array.from({ length: 6 }, (_, i) => new THREE.Color(K.pal[Math.min(i, K.pal.length - 1)])), uniforms = { uPal: { value: pal }, uKind: { value: new THREE.Vector4(K.len, K.size, K.soft, kind) }, uReach: { value: new THREE.Vector2(...K.reach) } }, m = material(plantV, flat, { side, uniforms });
    const split = Math.min(26, K.reach[1]); // detailed heads close by, simple ones beyond
    return [[1, 0, split, 90, 1], [0, split, K.reach[1], 620, 0.55 * Math.min(1, (K.reach[0] / split) ** 1.15 + 0.12)]].filter((q) => q[2] > q[1]).map(([d, from, to, cap, part]) => { const o = new THREE.Mesh(plantGeometry(K, d, Math.ceil(K.n * part), cap, kind), m); o.frustumCulled = false; group.add(o); return { m: o, cap, from, to, n: 0, bit: 1 << kind }; });
  });
  const tufts = createTufts(BEND); for (const f of tufts) { group.add(f.m); plants.push(f); }
  const box = new THREE.Box3(), half = SIZE / 2, stats = { blades: 0 };

  const setDensity = (d) => { for (const f of tufts) { const { each, count } = f.m.geometry.userData; f.m.geometry.setDrawRange(0, Math.ceil(count * Math.min(1, d)) * each); } for (const l of levels) { const { count, ipb, quarter } = l.m.geometry.userData; l.m.geometry.setDrawRange(0, Math.min(count, Math.ceil(PER_TILE * d * density(l.from - 1) / (quarter ? 4 : 1))) * ipb); } };
  const update = (cam, frustum) => {
    for (const l of levels) l.n = 0; for (const f of plants) f.n = 0;
    const ci = Math.floor((cam.x + half) / TILE), cj = Math.floor((cam.z + half) / TILE), R = Math.ceil(RANGE / TILE);
    for (let j = Math.max(0, cj - R); j <= Math.min(TILES - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(TILES - 1, ci + R); i++) {
      const t = j * TILES + i; if (!tileGrass[t]) continue;
      const x = i * TILE - half, z = j * TILE - half, y = tileY[t];
      const dx = Math.max(x - cam.x, 0, cam.x - x - TILE), dz = Math.max(z - cam.z, 0, cam.z - z - TILE), dy = Math.max(0, cam.y - y - 1), d = Math.hypot(dx, dy, dz);
      if (d > RANGE) continue;
      box.min.set(x - 1, y - 9, z - 1); box.max.set(x + TILE + 1, y + 1.4, z + TILE + 1);
      if (!frustum.intersectsBox(box)) continue;
      if (d < 20) for (let q = 0; q < 4; q++) {
        const X = x + (q & 1) * 4, Z = z + (q >> 1) * 4, l = levels[Math.hypot(Math.max(X - cam.x, 0, cam.x - X - 4), dy, Math.max(Z - cam.z, 0, cam.z - Z - 4)) < 6 ? 0 : 1];
        box.min.set(X - 1, y - 9, Z - 1); box.max.set(X + 5, y + 1.4, Z + 5); if (l.n < l.cap && frustum.intersectsBox(box)) l.m.geometry.attributes.aTile.setXY(l.n++, X, Z);
      } else {
        let k = levels.length - 1; while (levels[k].from > d) k--;
        while (k < levels.length && levels[k].n >= levels[k].cap) k++; if (k === levels.length) continue;
        const l = levels[k]; l.m.geometry.attributes.aTile.setXY(l.n++, x, z);
      }
      if (d < 165) { const has = kindsAt(t, x, z); for (const f of plants) if (has & f.bit && d >= f.from && d < f.to && f.n < f.cap) f.m.geometry.attributes.aTile.setXY(f.n++, x, z); }
    }
    stats.blades = 0;
    for (const l of [...levels, ...plants]) {
      const g = l.m.geometry; g.instanceCount = l.n; l.m.visible = l.n > 0; g.attributes.aTile.needsUpdate = true;
      if (l.seg) stats.blades += l.n * g.drawRange.count / g.userData.ipb;
    }
  };
  setDensity(1);
  return { group, update, setDensity, stats };
}
