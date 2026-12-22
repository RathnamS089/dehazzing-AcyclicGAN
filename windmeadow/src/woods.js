// Trees, bushes, ferns and boulders. Each kind has near, middle and far shapes that dissolve into one another, and
// everything is sorted into cells so that only what the camera can see is drawn.
import * as THREE from 'three';
import { material, U } from './shared.js';
import { heightAt, slopeAt, maskAt, landAt, woodAt, fenAt, moorAt, HARPS, PLACES, GLADE, LAVENDER, roadPoints, rng, SIZE } from './world.js';
import { SOLID_V, SOLID_F, Builder, limb, casters } from './props.js';
import { addRound } from './collide.js';

const tex = {};
function leafTex(kind) {
  if (tex[kind]) return tex[kind]; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = rng(3); x.fillStyle = x.strokeStyle = '#fff';
  if (kind === 'broad') for (let i = 0; i < 34; i++) { const a = r() * 6.283, d = 8 + Math.sqrt(r()) * 40; x.save(); x.translate(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); x.rotate(a + (r() - 0.5) * 1.4); x.beginPath(); x.moveTo(-11, 0); x.quadraticCurveTo(0, -8, 12, 0); x.quadraticCurveTo(0, 8, -11, 0); x.fill(); x.restore(); }
  if (kind === 'needle') { x.lineWidth = 2.6; for (let i = 0; i < 46; i++) { const t = i / 46, y = 6 + t * 116, L = 12 + 46 * Math.sin((0.15 + t * 0.85) * 3.0); for (const s of [-1, 1]) { x.beginPath(); x.moveTo(64, y); x.lineTo(64 + s * L * (0.8 + r() * 0.3), y - 14 - r() * 6); x.stroke(); } } x.lineWidth = 7; x.beginPath(); x.moveTo(64, 4); x.lineTo(64, 124); x.stroke(); }
  if (kind === 'fern') { for (let i = 0; i < 26; i++) { const t = i / 26, y = 122 - t * 116, L = 44 * (1 - t) ** 0.8 + 3; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(64, y); x.quadraticCurveTo(64 + s * L * 0.6, y - 7, 64 + s * L, y - 10); x.quadraticCurveTo(64 + s * L * 0.6, y + 1, 64, y + 3); x.fill(); } } x.lineWidth = 3; x.beginPath(); x.moveTo(64, 124); x.lineTo(64, 6); x.stroke(); }
  x.beginPath(); x.arc(64, 64, 7, 0, 7); x.fill(); // solid spot: trunks share the texture
  tex[kind] = new THREE.CanvasTexture(c); tex[kind].anisotropy = 4; return tex[kind];
}
class Tree extends Builder {
  wood(g, col, H) { const b = this.u.length; this.add(g, col, (v) => Math.max(0, v.y / H) ** 2 * 0.5); for (let k = b; k < this.u.length; k++) this.u[k] = 0.5; }
  leaf(p, n, X, Y, s, c, sway) { const b = this.p.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.p.push(p.x + (X.x * x + Y.x * y) * s, p.y + (X.y * x + Y.y * y) * s, p.z + (X.z * x + Y.z * y) * s); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.s.push(sway); this.u.push(x * 0.5 + 0.5, y * 0.5 + 0.5); } this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
}
const V = (...a) => new THREE.Vector3(...a), C = (c) => new THREE.Color(c);
/* A crown is a set of clumps; lod 0..2 draws fewer, larger sprays over the same clumps. */
function crown(T, r, clumps, per, size, dark, light, mid, H, flat = 1) {
  const o = V(), v = V(), n = V(), a = V(), b = V(), c = C(), D = C(dark), L = C(light);
  for (const q of clumps) for (let k = 0; k < per; k++) { const y = 1 - (k + r()) / per * 2, R = Math.sqrt(Math.max(0, 1 - y * y)), t = k * 2.39996 + r() * 0.5; o.set(Math.cos(t) * R, y, Math.sin(t) * R); const rad = q[3] * (0.7 + 0.3 * r()); v.set(q[0] + o.x * rad, q[1] + o.y * rad * flat, q[2] + o.z * rad); n.copy(o).multiplyScalar(0.55).add(a.copy(v).sub(mid).normalize().multiplyScalar(0.75)).normalize(); a.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize(); b.crossVectors(n, a); c.copy(D).lerp(L, Math.min(1, Math.max(0, 0.45 + n.y * 0.42 + (r() - 0.5) * 0.35))); T.leaf(v, n, a, b, size * (0.8 + r() * 0.45), c, Math.max(0.15, v.y / H) ** 2 * 0.7); }
}
const MAKE = {
  bent(lod, seed) {
    const r = rng(11 + seed * 7), T = new Tree(), H = 3.6 + r() * 2.2, lean = 1.5 + r() * 1.6, tr = (t) => [lean * t * t * 1.5, H * t, Math.sin(t * 4 + seed) * 0.18], pts = [], m = lod ? 3 : 7; for (let k = 0; k <= m; k++) { const t = k / m, q = tr(t); pts.push([q[0], q[1] - 0.3, q[2], 0.34 * (1 - t) ** 0.8 + 0.09 + (k ? 0 : 0.16)]); } T.wood(limb(pts, lod ? 4 : 8), '#54463a', H);
    const pads = []; for (let k = 0; k < 8; k++) { const t = 0.55 + 0.45 * (k / 7), q = tr(t), out = 0.3 + r() * 2.7; pads.push([q[0] + out * 0.85 - 0.35, q[1] + (r() - 0.25) * 0.9 + 0.35, q[2] + (r() - 0.5) * 2.5, 0.95 + r() * 0.75]); } if (lod < 2) for (const b of pads.slice(0, 5)) { const q = tr(0.62 + r() * 0.2); T.wood(limb([0, 0.5, 1].map((t) => [q[0] + (b[0] - q[0]) * t, q[1] - 0.3 + (b[1] - q[1]) * t ** 0.7, q[2] + (b[2] - q[2]) * t, 0.12 * (1 - t) + 0.03]), 4), '#54463a', H); }
    crown(T, r, pads, [42, 11, 3][lod], [0.42, 0.78, 1.35][lod], '#34462a', '#84904a', V(lean * 1.3 + 0.8, H * 0.86, 0), H, 0.62); return T.build();
  },
  round(lod, seed) {
    const r = rng(41 + seed * 13), T = new Tree(), H = 9 + r() * 2.5, bark = '#4d4136', m = lod ? 2 : 6, pts = []; for (let k = 0; k <= m; k++) { const t = k / m; pts.push([Math.sin(t * 3 + seed) * 0.25 * t, H * 0.62 * t - 0.4, Math.cos(t * 2.4 + seed) * 0.2 * t, 0.52 * (1 - t * 0.62) + (k ? 0 : 0.34)]); } T.wood(limb(pts, lod ? 5 : 9), bark, H);
    const cl = [[0, H * 0.80, 0, 2.5]]; for (let k = 0; k < 9; k++) { const a = k * 2.4 + r(), d = 1.7 + r() * 1.2, y = H * (0.50 + 0.30 * ((k * 0.37 + seed * 0.2) % 1)); cl.push([Math.cos(a) * d, y, Math.sin(a) * d, 1.55 + r() * 0.75]); if (lod < 2 && k < 6) T.wood(limb([[0, H * 0.36, 0, 0.20], [Math.cos(a) * d * 0.5, (H * 0.36 + y) / 2 + 0.3, Math.sin(a) * d * 0.5, 0.13], [Math.cos(a) * d, y, Math.sin(a) * d, 0.05]], lod ? 3 : 5), bark, H); }
    crown(T, r, cl, [46, 12, 3][lod], [0.56, 1.02, 1.9][lod], '#293a22', ['#6f7f3c', '#7c8540', '#667a40'][seed % 3], V(0, H * 0.60, 0), H, 0.82); return T.build();
  },
  pine(lod, seed) {
    const r = rng(71 + seed * 5), T = new Tree(), H = 12 + r() * 4, tiers = [15, 9, 5][lod], v = V(), n = V(), a = V(), b = V(), c = C(), D = C('#16291f'), L = C('#3f5f3c'); T.wood(limb([[0, -0.4, 0, 0.42], [0.05, H * 0.5, 0, 0.22], [0, H * 0.98, 0, 0.03]], lod ? 4 : 7), '#40342b', H);
    for (let k = 0; k < tiers; k++) { const t = (k + 0.4) / tiers, y = H * (0.14 + 0.86 * t), R = (H * 0.215) * (1 - t) ** 0.85 + 0.25, m = Math.max(3, Math.round([10, 6, 4][lod] * (1 - t * 0.55))); for (let i = 0; i < m; i++) { const q = i / m * 6.283 + k * 1.1 + r() * 0.4, drop = 0.32 + 0.35 * (1 - t) + r() * 0.12, l = R * (0.82 + r() * 0.36); a.set(-Math.sin(q), 0, Math.cos(q)); b.set(-Math.cos(q), drop, -Math.sin(q)).normalize(); n.crossVectors(b, a).normalize(); if (n.y < 0) n.negate(); v.set(Math.cos(q) * l * 0.52, y - drop * l * 0.45, Math.sin(q) * l * 0.52); n.x += Math.cos(q) * 0.7; n.z += Math.sin(q) * 0.7; n.normalize(); c.copy(D).lerp(L, 0.15 + 0.6 * t * r() + 0.25 * r()); const s = T.p.length; T.leaf(v, n, a.multiplyScalar([0.62, 0.85, 1.25][lod]), b.multiplyScalar(1.02), l * 0.56, c, (y / H) ** 2 * 0.35); } }
    return T.build();
  },
  birch(lod, seed) {
    const r = rng(97 + seed * 3), T = new Tree(), H = 7.5 + r() * 2.5; const lean = 0.7; T.wood(limb([[0, -0.3, 0, 0.17], [lean * 0.2, H * 0.4, 0.1, 0.12], [lean, H * 0.95, 0, 0.03]], lod ? 4 : 7), '#b9b4a4', H); const cl = []; for (let k = 0; k < 8; k++) { const t = 0.36 + 0.62 * (k / 7), a = k * 2.4, d = 1.25 * (1 - t * 0.55); cl.push([lean * t + Math.cos(a) * d, H * t, Math.sin(a) * d, 0.95 * (1.15 - t * 0.5)]); if (lod < 1) T.wood(limb([[lean * t * 0.8, H * (t - 0.10), 0, 0.045], [lean * t + Math.cos(a) * d, H * t, Math.sin(a) * d, 0.015]], 3), '#8d877a', H); }
    crown(T, r, cl, [24, 7, 2][lod], [0.40, 0.74, 1.3][lod], '#40592a', '#83903f', V(lean * 0.6, H * 0.62, 0), H, 1.15); return T.build();
  },
  blossom(lod, seed) { // short dark trunk, wide low boughs, pink over white
    const r = rng(131 + seed * 17), T = new Tree(), H = 5.6 + r() * 1.4, bark = '#3d2f2e', m = lod ? 2 : 6, pts = []; for (let k = 0; k <= m; k++) { const t = k / m; pts.push([Math.sin(t * 2.6 + seed * 2) * 0.42 * t, H * 0.50 * t - 0.4, Math.cos(t * 2.1 + seed) * 0.32 * t, 0.36 * (1 - t * 0.55) + (k ? 0 : 0.22)]); } T.wood(limb(pts, lod ? 5 : 8), bark, H);
    const cl = [[0, H * 0.84, 0, 1.7]]; for (let k = 0; k < 10; k++) { const a = k * 2.4 + r(), d = 1.5 + r() * 1.7, y = H * (0.56 + 0.24 * ((k * 0.41 + seed * 0.3) % 1)); cl.push([Math.cos(a) * d, y, Math.sin(a) * d, 1.05 + r() * 0.6]); if (lod < 2 && k < 7) T.wood(limb([[0, H * 0.34, 0, 0.17], [Math.cos(a) * d * 0.5, H * 0.52, Math.sin(a) * d * 0.5, 0.10], [Math.cos(a) * d, y, Math.sin(a) * d, 0.03]], lod ? 3 : 5), bark, H); }
    crown(T, r, cl, [44, 12, 3][lod], [0.44, 0.82, 1.5][lod], ['#a9546c', '#b5718a', '#b98a94'][seed % 3], ['#f0b6c4', '#f6d3da', '#fbeef0'][seed % 3], V(0, H * 0.62, 0), H, 0.66); return T.build();
  },
  copper(lod, seed) {
    const r = rng(171 + seed * 19), T = new Tree(), H = 8.2 + r() * 2, bark = '#54453a', m = lod ? 2 : 6, pts = []; for (let k = 0; k <= m; k++) { const t = k / m; pts.push([Math.sin(t * 3 + seed) * 0.22 * t, H * 0.64 * t - 0.4, Math.cos(t * 2.4 + seed) * 0.18 * t, 0.42 * (1 - t * 0.62) + (k ? 0 : 0.28)]); } T.wood(limb(pts, lod ? 5 : 8), bark, H);
    const cl = [[0, H * 0.84, 0, 2.0]]; for (let k = 0; k < 9; k++) { const a = k * 2.4 + r(), d = 1.3 + r() * 1.1, y = H * (0.50 + 0.32 * ((k * 0.37 + seed * 0.2) % 1)); cl.push([Math.cos(a) * d, y, Math.sin(a) * d, 1.3 + r() * 0.6]); }
    crown(T, r, cl, [44, 12, 3][lod], [0.50, 0.94, 1.75][lod], ['#7a3018', '#8a5214'][seed % 2], ['#d98a3a', '#e6b64a'][seed % 2], V(0, H * 0.62, 0), H, 0.95); return T.build();
  },
  lavender(lod, seed) { const r = rng(211 + seed), T = new Tree(), n = [26, 11, 5][lod], up = V(0, 1, 0), c = C(), a = V(), b = V(), nn = V(); for (let k = 0; k < n; k++) { const q = k / n * 6.283 * 3.1, d = 0.10 + 0.34 * Math.sqrt(k / n), h = (0.62 + r() * 0.22) * (1 - d * 0.5); a.set(-Math.sin(q), 0, Math.cos(q)); b.set(Math.cos(q) * 0.25, 1, Math.sin(q) * 0.25).normalize(); nn.set(Math.cos(q), 1.2, Math.sin(q)).normalize(); c.set('#7d8f6a'); T.leaf(V(Math.cos(q) * d, h * 0.32, Math.sin(q) * d), nn, a, b, [0.17, 0.26, 0.40][lod], c, 0.1); c.set(k % 3 ? '#8d78c4' : '#b09ade'); T.leaf(V(Math.cos(q) * d * 1.3, h, Math.sin(q) * d * 1.3), nn, a, b, [0.14, 0.22, 0.36][lod], c, 0.35); } return T.build(); },
  gorse(lod, seed) { const r = rng(5 + seed), T = new Tree(), cl = []; for (let k = 0; k < 5; k++) cl.push([(r() - 0.5) * 1.5, 0.35 + r() * 0.35, (r() - 0.5) * 1.5, 0.42 + r() * 0.3]); crown(T, r, cl, [18, 6, 2][lod], [0.24, 0.40, 0.66][lod], '#26401f', '#56702f', V(0, 0, 0), 1.6, 0.8); if (lod < 2) crown(T, r, cl.slice(0, 3), [6, 2][lod], [0.10, 0.16][lod], '#c08f16', '#e6bb2a', V(0, 0, 0), 1.6, 0.95); return T.build(); },
  fern(lod, seed) { const r = rng(15 + seed), T = new Tree(), m = lod ? 5 : 9, a = V(), b = V(), n = V(), c = C(), up = V(0, 1, 0); for (let k = 0; k < m; k++) { const q = k / m * 6.283 + r() * 0.4, L = 0.42 + r() * 0.2; b.set(Math.cos(q), 0.85, Math.sin(q)).normalize(); a.set(-Math.sin(q), 0, Math.cos(q)).multiplyScalar(0.55); n.crossVectors(b, a).normalize(); if (n.y < 0) n.negate(); n.add(up).normalize(); c.set('#3c5a24').lerp(C('#7a7a34'), r() * 0.6); T.leaf(V(Math.cos(q) * L * 0.62, L * 0.80, Math.sin(q) * L * 0.62), n, a, b, L, c, 0.25); } return T.build(); },
};
// Boulders: a lump cut by joints, with ledges where softer beds have weathered back.
function boulder(lod, seed, col, tall) {
  const g = new THREE.IcosahedronGeometry(1, [4, 2, 1][lod]), q = rng(seed * 31 + 7), P = g.attributes.position, v = V(), cuts = Array.from({ length: 13 }, () => [V(q() * 2 - 1, q() * 1.6 - 0.6, q() * 2 - 1).normalize(), 0.50 + q() * 0.30]), off = q() * 9;
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); v.multiplyScalar(1 + 0.10 * Math.sin(v.x * 3.1 + off) * Math.sin(v.y * 2.7 + 1) + 0.05 * Math.sin(v.z * 7.3 + off * 2 + v.x * 4)); for (const [n, d] of cuts) { const e = v.dot(n) - d; if (e > 0) v.addScaledVector(n, -e * 0.90); } const led = Math.sin(v.y * 11 + v.x * 1.5 + off); v.x *= 1 - 0.07 * led; v.z *= 1 - 0.07 * led; if (!lod) v.multiplyScalar(1 + 0.012 * Math.sin(v.x * 23 + off) * Math.sin(v.z * 19) * Math.sin(v.y * 21)); v.y *= tall; P.setXYZ(i, v.x, v.y, v.z); }
  // shared vertices give smooth faces but the cuts stay readable
  const id = new Map(), pos = [], idx = []; for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((a) => a.toFixed(3)).join(); if (!id.has(k)) { id.set(k, pos.length / 3); pos.push(P.getX(i), P.getY(i), P.getZ(i)); } idx.push(id.get(k)); } const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); h.setIndex(idx); h.computeVertexNormals(); return new Builder().add(h, col).build();
}

const CUT = [72, 88, 235, 285]; // metres over which near gives way to middle, and middle to far
export function createWoods() {
  const group = new THREE.Group(), r = rng(4242), sl = { x: 0, y: 0 }, steep = (x, z) => { slopeAt(x, z, sl); return Math.hypot(sl.x, sl.y); };
  const places = Object.values(PLACES), free = (x, z, pad = 0) => Math.hypot(GLADE.x - x, GLADE.z - z) > GLADE.R && places.every((p) => Math.hypot(p.x - x, p.z - z) > p.R * (p === PLACES.ring ? 2.6 : p.kind === 'ruin' ? 0.62 : 0.86) + pad) && HARPS.every((h) => Math.hypot(h.x - x, h.z - z) > 9 * h.s + 5);
  // Coarse occupancy keeps plants apart and off the roads.
  const taken = new Set(), K = (x, z, s) => Math.floor(x / s) * 100003 + Math.floor(z / s), road = new Set(); for (const l of roadPoints) for (const [x, z] of l) for (const a of [-3, 0, 3]) for (const b of [-3, 0, 3]) road.add(K(x + a, z + b, 3));
  const kinds = {}; const kind = (name, geo, mat, cut, cast) => { kinds[name] = { lods: geo.map((g, i) => ({ g, i, items: 0 })), mat, cut, cast, items: [] }; };
  const mats = {}; const mat = (id, leaf, cut) => {
    const make = (defines, i, extra = {}) => { const band = i === 0 ? [-2, -1, cut[0], cut[1]] : i === 1 ? [cut[0], cut[1], cut[2], cut[3]] : [cut[2], cut[3], 1e6, 2e6]; return material(SOLID_V, SOLID_F, { defines: { ...defines, BAND: 1 }, side: leaf ? THREE.DoubleSide : THREE.FrontSide, uniforms: { ...(leaf ? { uLeaf: { value: leafTex(leaf) } } : {}), uBand: { value: new THREE.Vector4(...band) } }, ...extra }); };
    mats[id] = [0, 1, 2].map((i) => { const d = leaf ? { LEAF: 1 } : { STONE: 1 }, m = make(d, i); m.userData.depth = make({ ...d, DEPTH: 1 }, i, { colorWrite: false, side: THREE.DoubleSide }); return m; }); return mats[id];
  };
  mat('broad', 'broad', CUT); mat('needle', 'needle', CUT); mat('low', 'broad', [26, 34, 80, 100]); mat('fern', 'fern', [22, 30, 60, 75]); mat('stone', null, [30, 42, 130, 160]);
  const three = (f) => [0, 1, 2].map(f);
  for (let s = 0; s < 3; s++) { kind('bent' + s, three((l) => MAKE.bent(l, s)), mats.broad, CUT, 1); kind('round' + s, three((l) => MAKE.round(l, s)), mats.broad, CUT, 1); }
  for (let s = 0; s < 2; s++) { kind('pine' + s, three((l) => MAKE.pine(l, s)), mats.needle, CUT, 1); kind('birch' + s, three((l) => MAKE.birch(l, s)), mats.broad, CUT, 1); kind('gorse' + s, three((l) => MAKE.gorse(l, s)), mats.low, [26, 34, 80, 100, 210], 0); }
  for (let s = 0; s < 3; s++) kind('blossom' + s, three((l) => MAKE.blossom(l, s)), mats.broad, CUT, 1); for (let s = 0; s < 2; s++) kind('copper' + s, three((l) => MAKE.copper(l, s)), mats.broad, CUT, 1); kind('lavender0', three((l) => MAKE.lavender(l, 0)), mats.low, [26, 34, 80, 100, 260], 0);
  kind('fern0', three((l) => MAKE.fern(l, 0)), mats.fern, [22, 30, 60, 75, 110], 0);
  const PALE = '#c9c3b2', GREY = '#8b8c86'; for (let s = 0; s < 3; s++) { kind('chalk' + s, three((l) => boulder(l, s, PALE, 0.72)), mats.stone, [30, 42, 130, 160], 1); kind('tor' + s, three((l) => boulder(l, s + 5, GREY, [0.8, 1.15, 0.55][s])), mats.stone, [30, 42, 130, 160], 1); }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), windYaw = Math.atan2(-U.uWindDir.value.y, U.uWindDir.value.x);
  const add = (name, x, z, s, sy, yaw, tilt = 0, sink = 0.12) => { const y = heightAt(x, z) - sink * s; M.compose(V(x, y, z), Q.setFromEuler(E.set((r() - 0.5) * tilt, yaw, (r() - 0.5) * tilt)), S.set(s, sy, s)); kinds[name].items.push({ x, y, z, m: M.toArray(new Float32Array(16)) }); };
  const half = SIZE / 2;
  // Woods: walk a jittered lattice and keep what the wood map asks for.
  for (let gx = -1500; gx < 1500; gx += 6.4) for (let gz = -1500; gz < 1500; gz += 6.4) {
    const x = gx + r() * 6.4, z = gz + r() * 6.4, u = r(), u2 = r(); if (x * x + z * z > 2250000) continue; const h = heightAt(x, z); if (h < 0.9 || h > 150) continue;
    const [w, k] = woodAt(x, z); const lone = k ? 0 : 0.012 * (1 - 0.9 * landAt(x, z, 2)) * (Math.sin(x / 47) * Math.sin(z / 53 + 1) > 0.55 ? 11 : 0.22), p = Math.max(w * (k === 3 ? 0.35 : 0.80), h > 2.2 ? lone : 0); if (u > p) { if (w > 0.12 && k === 1 && u2 < 0.42 && free(x, z, 2) && !road.has(K(x, z, 3))) { add('round' + Math.floor(u2 * 7), x, z, 0.42 + r() * 0.35, 0.40 + r() * 0.25, r() * 6.28, 0.1, 3.3); continue; } if (w > 0.2 && k !== 3 && u2 < 0.55 && free(x, z) && !road.has(K(x, z, 3))) add('fern0', x, z, 0.9 + r() * 0.9, 1 + r() * 0.6, r() * 6.28, 0.2, 0.05); continue; }
    if (steep(x, z) > 0.75 || !free(x, z, 3) || road.has(K(x, z, 3)) || (!w && maskAt(x, z, 0) < 0.6)) continue;
    const type = w > 0.02 ? (k === 2 ? (u2 < 0.92 ? 'pine' + (u2 < 0.5 ? 0 : 1) : 'birch0') : k === 3 ? 'birch' + (u2 < 0.5 ? 0 : 1) : u2 < 0.86 ? 'round' + Math.floor(u2 * 3.4) : 'birch1') : landAt(x, z, 0) > 0.55 || u2 < 0.6 ? 'bent' + Math.floor(u2 * 2.99) : 'round' + Math.floor(u2 * 2.99);
    const s = (type.startsWith('bent') ? 0.85 + r() * 0.75 : 0.72 + r() ** 1.5 * 0.62), sy = s * (0.9 + r() * 0.28); add(type, x, z, s, sy, type.startsWith('bent') ? windYaw + (r() - 0.5) * 0.55 : r() * 6.28); if (!w && type.startsWith('round') && r() < 0.6) for (let q = 0; q < 2; q++) { const a = r() * 6.28, d = 2.6 + r() * 2.6, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (!road.has(K(X, Z, 3))) add(type, X, Z, 0.36 + r() * 0.3, 0.36 + r() * 0.2, r() * 6.28, 0.1, 3.2); } addRound(x, z, (type.startsWith('birch') ? 0.24 : type.startsWith('round') ? 0.58 : 0.42) * s, 9);
  }
  for (let t = 0, n = 0; t < 16000 && n < 1500; t++) { const x = (r() - 0.5) * 2700, z = (r() - 0.5) * 2700, h = heightAt(x, z), mo = landAt(x, z, 2), e = Math.sin(x / 47 + 2) * Math.sin(z / 53) + r() * 0.5; if (h < 3 || h > 130 || e < 0.55 - mo * 0.5 || steep(x, z) > 0.8 || !free(x, z) || road.has(K(x, z, 3))) continue; add('gorse' + (n % 2), x, z, 0.8 + r() * 1.2, 0.8 + r() * 0.9, r() * 6.28, 0.2, 0.05); n++; }
  /* Planted by somebody: blossom along the roads and round the towns, copper trees in stands, lavender in rows. */
  const plant = (name, x, z, s, tilt = 0.08) => { if (heightAt(x, z) < 1.2 || steep(x, z) > 0.6 || road.has(K(x, z, 3)) || !free(x, z, -4)) return false; add(name, x, z, s, s * (0.92 + r() * 0.2), r() * 6.28, tilt); addRound(x, z, 0.4 * s, 6); return true; };
  roadPoints.forEach((l, q) => { let side = 1; for (let i = 3; i < l.length - 1; i += 2) { const [x, z] = l[i], [a, b] = l[i + 1], L = Math.hypot(a - x, b - z) || 1, run = Math.sin(i * 0.085 + q * 2.1); if (run < 0.18 || woodAt(x, z)[0] > 0.3) continue; side = -side; const d = 6.2 + r() * 2.6, gold = Math.sin(i * 0.031 + q * 1.3) < -0.45; plant(gold ? 'copper' + Math.floor(r() * 1.99) : 'blossom' + Math.floor(r() * 2.99), x - (b - z) / L * d * side, z + (a - x) / L * d * side, 0.78 + r() * 0.42); } });
  for (const [cx, cz, R, n, name] of [[-104, 96, 26, 13, 'blossom'], [-196, 96, 24, 9, 'blossom'], [-36, 10, 26, 8, 'blossom'], [66, 168, 30, 15, 'blossom'], [-250, -96, 34, 15, 'copper'], [230, 120, 38, 17, 'copper'], [-30, -190, 34, 14, 'blossom'], [330, -30, 40, 16, 'copper'], [-560, 300, 44, 18, 'blossom'], [560, 40, 40, 16, 'blossom'], [-380, 420, 44, 18, 'copper'], [180, -430, 44, 16, 'blossom']]) for (let k = 0, t = 0; k < n && t < n * 6; t++) { const a = r() * 6.28, d = Math.sqrt(r()) * R; if (plant(name + Math.floor(r() * (name === 'copper' ? 1.99 : 2.99)), cx + Math.cos(a) * d, cz + Math.sin(a) * d, 0.8 + r() * 0.5)) k++; }
  for (const p of places) if (p.kind === 'town') for (let k = 0; k < 26; k++) { const a = k / 26 * 6.28 + r() * 0.2, d = p.R * (0.92 + r() * 0.35); plant('blossom' + (k % 3), p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, 0.8 + r() * 0.4); }
  for (const [cx, cz, w, h, yaw] of LAVENDER) for (let i = -w; i <= w; i += 1.9) for (let j = -h; j <= h; j += 0.95) { const x = cx + Math.cos(yaw) * i + Math.sin(yaw) * j, z = cz - Math.sin(yaw) * i + Math.cos(yaw) * j; if (heightAt(x, z) < 1.2 || steep(x, z) > 0.7 || road.has(K(x, z, 3))) continue; add('lavender0', x, z, 0.95 + r() * 0.3, 0.9 + r() * 0.35, r() * 6.28, 0.1, 0.02); }
  // Boulders: chalk on the downs, grey tors on the moor and the northern range, singly and in families.
  for (let t = 0, n = 0; t < 26000 && n < 520; t++) {
    const x = (r() - 0.5) * 2800, z = (r() - 0.5) * 2800, h = heightAt(x, z), mo = landAt(x, z, 2), q = steep(x, z), north = z < -930; if (h < -0.6 || !free(x, z, 4) || road.has(K(x, z, 3))) continue; const want = (q > 0.35 ? 0.5 : 0.02) + mo * 0.5 + (north ? 0.4 : 0) + (h < 2 ? 0.06 : 0); if (r() > want * 0.55) continue; n++;
    const base = mo > 0.35 || north ? 'tor' : 'chalk', big = r() ** 4 * (base === 'tor' ? 4.6 : 2.6); const family = 1 + Math.floor(r() * 4); for (let k = 0; k < family; k++) { const s = (0.4 + big) * (k ? 0.25 + r() * 0.45 : 1), a = r() * 6.28, d = k ? (0.9 + big) * (0.9 + r()) : 0, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (road.has(K(X, Z, 3))) continue; add(base + Math.floor(r() * 3), X, Z, s, s * (0.8 + r() * 0.4), r() * 6.28, 0.5, 0.25); if (s > 0.55) addRound(X, Z, s * 0.85, s * 0.62); }
  }
  // The first hilltop is dressed by hand: a wind-bent thorn and mossed boulders to look past.
  for (const [k, x, z, s, sy, yaw] of [['bent1', -136, 86, 1.45, 1.35, windYaw + 0.2], ['tor1', -126, 50, 2.1, 1.7, 0.6], ['tor0', -122.5, 53.6, 1.0, 0.8, 2.2], ['chalk1', -129, 72.5, 1.1, 0.8, 1.2], ['tor2', -131, 47, 1.3, 1.6, 4], ['chalk2', -136.5, 78.5, 0.8, 0.7, 3]]) { add(k, x, z, s, sy, yaw, 0.2, 0.2); addRound(x, z, s * (k === 'bent1' ? 0.3 : 0.85), s * 1.2); }
  // The Minster stands among wind-bent thorns and its own fallen stone.
  { const M = PLACES.minster; for (let t = 0, n = 0; t < 400 && n < 46; t++) { const a = r() * 6.28, d = 34 + r() * 74, x = M.x + Math.cos(a) * d, z = M.z + Math.sin(a) * d; if ((Math.abs(x - M.x) < 32 && Math.abs(z - M.z) < 62) || road.has(K(x, z, 3)) || steep(x, z) > 0.7) continue; n++; if (n % 4 === 0) { const s = 0.9 + r() * 0.7; add('bent' + (n % 3), x, z, s, s * 1.05, windYaw + (r() - 0.5) * 0.5, 0.1, 0.1); addRound(x, z, 0.3, 6); } else { const s = 0.5 + r() ** 2 * 2.4, sy = s * (0.7 + r() * 0.7); add('tor' + (n % 3), x, z, s, sy, r() * 6.28, 0.4, 0.22); if (s > 0.55) addRound(x, z, s * 0.8, sy * 0.7); } } }
  // Tors: stacked slabs crowning the moor.
  for (const [x, z] of [[-905, 640], [-640, 870], [-980, 880], [-560, 720], [120, -1180], [-520, -1130], [620, -1150]]) for (let k = 0; k < 13; k++) { const a = r() * 6.28, d = r() * 11, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, s = 2.2 + r() * 2.8; add('tor' + (k % 3), X, Z, s, s * (0.9 + r() * 0.8), r() * 6.28, 0.3, 0.12); addRound(X, Z, s * 0.85, s * 0.9); if (k < 5) { const o = kinds['tor' + (k % 3)].items.at(-1); o.m[13] += s * 0.9; } }

  // Sort into cells.
  const CS = 48, list = Object.values(kinds); let count = 0;
  for (const k of list) { const cells = new Map(); for (const o of k.items) { const id = K(o.x, o.z, CS); let c = cells.get(id); if (!c) cells.set(id, (c = { sph: new THREE.Sphere(V((Math.floor(o.x / CS) + 0.5) * CS, o.y, (Math.floor(o.z / CS) + 0.5) * CS), 44), items: [] })); c.items.push(o); } k.cells = [...cells.values()]; count += k.items.length;
    k.meshes = k.lods.map(({ g }, i) => { const cap = Math.max(4, i === 0 ? Math.min(k.items.length, 420) : k.items.length), m = new THREE.InstancedMesh(g, k.mat[i], cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.userData.mat = k.mat[i]; if (i === 0 && k.cast) { m.layers.enable(1); casters.push(m); } group.add(m); return m; }); }
  function update(cam, frustum, scale = 1) {
    for (const k of list) {
      const n = [0, 0, 0], A = k.meshes.map((m) => m.instanceMatrix.array), [a1, b1, a2, b2, end = 2600] = k.cut;
      for (const c of k.cells) {
        const D = Math.hypot(c.sph.center.x - cam.x, c.sph.center.z - cam.z); if (D - 34 > end) continue; const seen = frustum.intersectsSphere(c.sph); if (!seen && D > b1 + 34) continue;
        for (const o of c.items) { const d = Math.hypot(o.x - cam.x, o.y - cam.y, o.z - cam.z); if (d > end) continue; const put = (i) => { if ((n[i] + 1) * 16 <= A[i].length) A[i].set(o.m, 16 * n[i]++); }; if (d < b1) put(0); if (!seen) continue; if (d > a1 && d < b2) put(1); if (d > a2) put(2); }
      }
      k.meshes.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n[i] * 16); m.instanceMatrix.needsUpdate = true; });
    }
  }
  return { group, update, kinds, count };
}
