// Stone wind-harps, drifting pollen, and the simple mesh builder and material they share with the rest.
import * as THREE from 'three';
import { material, U } from './shared.js';
import { HARPS, heightAt, rng } from './world.js';
import { addRound } from './collide.js';

export const SOLID_V = /* glsl */`
attribute vec3 aColor; attribute float aSway; varying vec3 vW, vN, vC; varying vec2 vUv2; varying float vThin;
#ifdef BAND
uniform vec4 uBand; varying vec2 vB;
#endif
void main() {
  vThin = smoothstep(0., .03, aSway);
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.); vec2 o = m[3].xz;
  #ifdef BAND
  float dd = distance(m[3].xyz, cameraPosition); vB = vec2(smoothstep(uBand.x, uBand.y, dd), smoothstep(uBand.z, uBand.w, dd));
  #endif
  if (aSway > 0.) {
    float g = gustNear(o), ph = dot(o, vec2(.7, .4));
    float s = aSway * uWind * (.10 + .30 * g + .07 * sin(uTime * 1.7 + ph) * (.4 + g));
    w.xz += uWindDir * s; w.y -= s * s * .12;
    w.xyz += vec3(sin(uTime * 5.1 + position.x * 3. + ph), sin(uTime * 6.3 + position.z * 3.), cos(uTime * 4.7 + position.y * 3.)) * .022 * min(aSway, 1.5) * uWind * (.3 + g);
  }
  vW = w.xyz; vN = normalize(mat3(m) * normal); vC = aColor;
  #ifdef BAND
  vec4 hh = hash42(floor(o * 7.)); vC *= mix(vec3(.78, .84, .80), vec3(1.18, 1.12, .92), hh.x);
  #endif
  #ifdef LEAF
  vUv2 = uv;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const SOLID_F = /* glsl */`
varying vec3 vW, vN, vC; varying vec2 vUv2; varying float vThin;
#ifdef LEAF
uniform sampler2D uLeaf;
#endif
#ifdef BAND
varying vec2 vB;
#endif
void main() {
  #if defined(BAND) && !defined(DEPTH)
  float ign = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); if (ign >= vB.x || ign < vB.y) discard;
  #endif
  #ifdef LEAF
  vec2 fw = fwidth(vUv2) * 128.; // keep crowns full as mip levels average the leaf shapes away
  if (texture(uLeaf, vUv2).a * (1. + .5 * max(0., log2(max(fw.x, fw.y)))) < .45) discard;
  #endif
  #ifdef DEPTH
  gl_FragColor = vec4(1.);
  #else
  vec3 n = normalize(vN), V = normalize(cameraPosition - vW), L = uLightDir, c = vC;
  #ifndef LEAF
  if (!gl_FrontFacing) n = -n;
  #endif
  #ifdef STONE
  float g1 = texture(uNoise, vec2(vW.x + vW.z, vW.y) / 3.3).a, g2 = texture(uNoise, vec2(vW.x - vW.z, vW.y * 2.) / 9.).r;
  float g3 = texture(uNoise, vec2(vW.x * .8 + vW.z, vW.y * 1.3) / .9).a, crack = smoothstep(.10, .0, abs(g2 - .47)); c *= .58 + .45 * g1 + .15 * g2 + .22 * (g3 - .4); c *= 1. - .35 * crack; c = mix(c, vec3(.36, .37, .26), smoothstep(.62, .80, g3 * .6 + g2 * .5) * .6); c = mix(c, vec3(.105, .135, .050), smoothstep(.45, .80, g2 * .8 + n.y * .5 - .15) * .7);
  n = normalize(n + (vec3(g1, g2, g3) - .5) * .45);
  #endif
  float sh = shadowAt(vW + n * .06) * cloudShade(vW);
  #ifdef LEAF
  float d = band(sat(dot(n, L) * .70 + .30)), back = pow(sat(dot(-V, L)), 3.) * .9; float dab = texture(uNoise, vec2(vW.x + vW.z * .6, vW.y * 1.4 - vW.z) / 5.5).a; float leafy = step(.004, distance(vUv2, vec2(.5))); c *= mix(vec3(1.), mix(vec3(.66, .84, 1.0), vec3(1.26, 1.14, .78), smoothstep(.3, .7, dab * .5 + d * .5)), leafy); c = mix(vec3(dot(c, vec3(.33))) * vec3(1.02, 1., .95), c, .45 + .55 * leafy);
  sh = mix(sh, 1., .15);
  float lit = sat(dot(uLightCol, vec3(.33)) / 2.4); c = mix(vec3(dot(c, vec3(.33))) * vec3(.94, 1.04, .84), c, mix(1., .60 + .40 * lit, leafy)) * mix(1., mix(.60, .90, lit), leafy);
  #else
  float d = band(sat(dot(n, L) * .9 + .10)), back = sat(-dot(n, L)) * .55 * vThin; // light through cloth and hair
  #endif
  vec3 col = c * (uLightCol * sh * (d + back) + mix(uAmbGround, uAmbSky, n.y * .5 + .5)) + rimLight(n, V, sh, .55) * (.25 + c);
  #ifdef LAMP
  col += vec3(1., .62, .22) * (.25 + uNight * 2.2) * (.9 + .1 * sin(uTime * 9.));
  #elif defined(GLOWS)
  col += vec3(.45, .85, .80) * (gustAt(vW.xz) * .8 + .08) * (.12 + uNight * 1.3) * c.r;
  #endif
  gl_FragColor = vec4(finish(haze(col, vW)), 1.);
  #endif
}`;

export function solid(defines = {}, side = THREE.FrontSide) {
  const uniforms = {};
  const mat = material(SOLID_V, SOLID_F, { defines, side, uniforms });
  mat.userData.depth = material(SOLID_V, SOLID_F, { defines: { ...defines, DEPTH: 1 }, side: THREE.DoubleSide, uniforms, colorWrite: false });
  return mat;
}
export const casters = [];
export function castsShadow(mesh) { mesh.layers.enable(1); mesh.userData.mat = mesh.material; casters.push(mesh); return mesh; }

// Minimal mesh builder: position, normal, colour and sway.
export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.u = []; this.i = []; }
  add(geo, color, sway = 0, mat) {
    const g = geo.index ? geo : geo, b = this.p.length / 3; if (mat) g.applyMatrix4(mat);
    const P = g.attributes.position, Nn = g.attributes.normal, col = new THREE.Color(color), v = new THREE.Vector3();
    for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k); this.p.push(v.x, v.y, v.z); this.n.push(Nn.getX(k), Nn.getY(k), Nn.getZ(k)); this.c.push(col.r, col.g, col.b); this.s.push(typeof sway === 'function' ? sway(v) : sway); this.u.push(0, 0); }
    if (g.index) for (const q of g.index.array) this.i.push(b + q); else for (let k = 0; k < P.count; k++) this.i.push(b + k);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('aColor', f(this.c, 3)); g.setAttribute('aSway', f(this.s, 1)); g.setAttribute('uv', f(this.u, 2)); g.setIndex(this.i);
    return g;
  }
}

// Tapered tube along points [x, y, z, radiusX, radiusZ].
export function limb(pts, sides = 7) {
  const p = [], idx = [], fr = pts.length;
  for (let k = 0; k < fr; k++) for (let s = 0; s < sides; s++) { const a = s / sides * 6.28318, q = pts[k]; p.push(q[0] + Math.cos(a) * q[3], q[1], q[2] + Math.sin(a) * (q[4] ?? q[3])); }
  for (let k = 0; k < fr - 1; k++) for (let s = 0; s < sides; s++) { const a = k * sides + s, b = k * sides + (s + 1) % sides; idx.push(a, a + sides, b, b, a + sides, b + sides); }
  const top = p.length / 3, e = pts[fr - 1]; p.push(e[0], e[1] + e[3] * 0.4, e[2]); for (let s = 0; s < sides; s++) idx.push(top, (fr - 1) * sides + (s + 1) % sides, (fr - 1) * sides + s);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function createProps() {
  const group = new THREE.Group();

  const stoneM = solid({ STONE: 1 });
  // Wind-harp: a tall leaning stone and a short answering one, strung between.
  const harp = new Builder(), strings = new Builder(), tall = [], low = [];
  for (let k = 0; k <= 12; k++) { const t = k / 12, taper = (1 - t) ** 0.75; tall.push([-3.1 - Math.sin(t * 2.5) * 1.25 + t * t * 3.9, t * 13 - 0.8, 0, 0.95 * taper + 0.22, 0.62 * taper + 0.17]); }
  for (let k = 0; k <= 8; k++) { const t = k / 8, taper = (1 - t) ** 0.8; low.push([2.9 + Math.sin(t * 2.6) * 0.75 - t * 0.5, t * 5.4 - 0.8, 0, 0.8 * taper + 0.2, 0.55 * taper + 0.16]); }
  harp.add(limb(tall, 9), '#ddd6c2').add(limb(low, 9), '#ddd6c2');
  harp.add(new THREE.CylinderGeometry(4.9, 5.5, 1.1, 22), '#c4bca6', 0, new THREE.Matrix4().makeTranslation(0, -0.45, 0));
  for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + 0.2; harp.add(new THREE.CylinderGeometry(0.2, 0.36, 0.8 + (k % 3) * 0.4, 6), '#cfc7b2', 0, new THREE.Matrix4().makeRotationZ(0.08).setPosition(Math.cos(a) * 6.6, 0.1, Math.sin(a) * 6.6)); }
  const along = (pts, t) => { const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), q = f - i; return new THREE.Vector3(...[0, 1, 2].map((c) => pts[i][c] * (1 - q) + pts[i + 1][c] * q)); };
  for (let k = 0; k < 9; k++) {
    const a = along(tall, 0.28 + k * 0.077), b = along(low, 0.2 + k * 0.092), L = a.distanceTo(b), g = new THREE.CylinderGeometry(0.022, 0.022, L, 4, 1), m = new THREE.Matrix4();
    m.compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1)); strings.add(g, '#e9d9a0', 0, m);
  }
  const hg = harp.build(), sg = strings.build(), glow = solid({ GLOWS: 1 });
  for (const h of HARPS) {
    let lo = 1e9; for (let a = 0; a < 6.28; a += 0.5) lo = Math.min(lo, heightAt(h.x + Math.cos(a) * 4.5 * h.s, h.z + Math.sin(a) * 4.5 * h.s));
    const y = Math.max(lo + 0.35, heightAt(h.x, h.z) - 0.3); h.y = y;
    for (const [g, m] of [[hg, stoneM], [sg, glow]]) { const o = new THREE.Mesh(g, m); o.position.set(h.x, y, h.z); o.rotation.y = h.yaw; o.scale.setScalar(h.s); group.add(castsShadow(o)); }
    for (const [lx, rad] of [[-3.3, 1.1], [3.1, 1]]) addRound(h.x + Math.cos(h.yaw) * lx * h.s, h.z - Math.sin(h.yaw) * lx * h.s, rad * h.s, 14);
  }
  return group;
}

export function createDrift() {
  const n = 1150, r = rng(6), p = new Float32Array(n * 3), k = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { p.set([r() * 60, r() * 16, r() * 60], i * 3); k.set([r(), r()], i * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aK', new THREE.BufferAttribute(k, 2));
  const m = new THREE.Points(g, material(/* glsl */`
attribute vec2 aK; varying vec4 vC; varying float vPetal, vRot; uniform float uPx;
void main() {
  vec3 q = position; q.xz += uWindDir * uWindPhase * (.32 + .3 * aK.x);
  q.x += sin(uTime * .7 + aK.y * 40.) * 1.1; q.z += cos(uTime * .6 + aK.x * 40.) * 1.1; q.y += sin(uTime * .9 + aK.x * 30.) * .7 - uTime * .12 * aK.y;
  vec3 box = vec3(60., 16., 60.), c = cameraPosition - vec3(30., 7., 30.); q = mod(q - c, box) + c;
  vec4 G = textureLod(uHeight, worldUV(q.xz), 0.), M = textureLod(uMask, worldUV(q.xz), 0.);
  float d = distance(q, cameraPosition), above = q.y - max(G.x, 0.);
  vPetal = step(.55, aK.x); vRot = uTime * (1. + 2. * aK.y) + aK.x * 50.;
  float a = smoothstep(30., 18., d) * smoothstep(1., 3., d) * smoothstep(.1, .5, above) * smoothstep(9., 4., above) * (.25 + .75 * M.r) * mix(1., .25 + M.b, vPetal);
  float back = pow(sat(dot(normalize(q - cameraPosition), uLightDir)), 3.);
  vec3 pollen = vec3(1., .93, .68) * (uLightCol * (.25 + back * 1.6) + uAmbSky * .5) + vec3(.5, .9, .7) * uNight * .5, petal = mix(vec3(.9, .82, .68), vec3(.86, .35, .28), step(.82, aK.x)) * (uLightCol * (.45 + .5 * back) + uAmbSky);
  vC = vec4(mix(pollen, petal, vPetal), a * mix(.55, .95, vPetal));
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); gl_PointSize = uPx * mix(.050, .15, vPetal) * (.7 + .6 * aK.y) / gl_Position.w;
}`, /* glsl */`
varying vec4 vC; varying float vPetal, vRot;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.; float c = cos(vRot), s = sin(vRot); p = mat2(c, -s, s, c) * p; p.y *= mix(1., 1.6 + sin(vRot * 1.7) * .8, vPetal);
  float a = mix(smoothstep(1., .1, length(p)), smoothstep(1., .8, length(p)), vPetal) * vC.a; if (a < .01) discard;
  gl_FragColor = vec4(finish(vC.rgb), a);
}`, { transparent: true, depthWrite: false, uniforms: { uPx: { value: 1000 } } }));
  m.frustumCulled = false; m.renderOrder = 6; return m;
}
