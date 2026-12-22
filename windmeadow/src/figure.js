// One jointed rig for everybody: hips, chest, head, two-part arms and legs, plus cloth, hair, glider and ribbons.
// A character is only a definition (see cast.js) that dresses this rig.
import * as THREE from 'three';
import { U } from './shared.js';
import { noiseAt, landAt } from './world.js';
import { floorAt } from './collide.js';
import { Builder, solid, castsShadow, limb } from './props.js';
import { model, wearModel, looseProp } from './model.js';
import { Sculpt, skeleton, skinned, outline, Drape, fabric, plainFabric, shade } from './body.js';
import { sculptHead } from './head.js';
import { wearFace, face } from './face.js';

export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const angle = (d) => Math.atan2(Math.sin(d), Math.cos(d));
const sat = (x) => Math.min(1, Math.max(0, x)), sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// The same gust field as the grass shader (shared.js), evaluated on the CPU for ribbons and cloth.
export function gustAt(x, z) {
  const w = U.uWindDir.value, ph = U.uWindPhase.value, qx = x * w.x + z * w.y, qy = -x * w.y + z * w.x, ex = landAt(x, z, 0);
  const s = (qx + noiseAt(x / 430, z / 430, 0) * 80 + noiseAt(qy / 310, ph / 2600, 0) * 70 - ph + ex * 26) / 118, c = Math.floor(s), f = s - c;
  const front = sstep(1, 0.9, f) * Math.exp((f - 1) * 3.1) * sstep(0.34, 0.72, noiseAt(c * 0.377 + 0.11, qy / 360 + c * 0.619, 1));
  const paws = noiseAt((qx - ph * 1.22) / 71 + 0.37, qy / 128 + 0.37, 0) * noiseAt((qx - ph * 0.66) / 43 + 0.71, (qy + ph * 0.09) / 83 + 0.71, 0);
  return (front * 1.05 + sstep(0.14, 0.52, paws) * 0.42) * (0.3 + 1.12 * ex);
}

// Geometry helpers
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
export const mat = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)).clone(), new THREE.Vector3(sx, sy, sz));
export const ball = (x, y, z, r, sx = 1, sy = 1, sz = 1, seg = 12) => new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0)).applyMatrix4(mat(x, y, z, 0, 0, 0, sx, sy, sz));
export const box = (w, h, d, m) => new THREE.BoxGeometry(w, h, d).applyMatrix4(m || M.identity());
export const rod = (a, b, r, r2 = r, seg = 7) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B); return new THREE.CylinderGeometry(r2, r, l, seg).applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()), new THREE.Vector3(1, 1, 1))); };
export const tube = (pts, r, seg = 14, sides = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, sides);
// Profile of [radius, y], subdivided so cloth can ripple. gap leaves the front (+z) open.
export function robe(pts, { rows = 3, seg = 20, gap = 0, sx = 1, sz = 1, scallop = 0 } = {}) {
  const p = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < rows; k++) { const t = k / rows; p.push(new THREE.Vector2(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t)); }
  p.push(new THREE.Vector2(...pts.at(-1)));
  const g = new THREE.LatheGeometry(p, seg, gap, Math.PI * 2 - gap * 2), P = g.attributes.position, lo = Math.min(...pts.map((q) => q[1]));
  for (let i = 0; i < P.count; i++) { let y = P.getY(i); if (scallop && y < lo + 0.02) y += scallop * Math.abs(Math.sin(Math.atan2(P.getX(i), P.getZ(i)) * 4)); P.setXYZ(i, P.getX(i) * sx, y, P.getZ(i) * sz); }
  if (scallop) g.computeVertexNormals(); return g;
}
const down = (len, r0, r1) => limb([[0, -len, 0, r1], [0, -len * 0.5, 0, (r0 + r1) / 2 * 1.04], [0, 0, 0, r0]], 8);
export const hem = (top, len, k) => (v) => k * sat((top - v.y) / len) ** 1.5;

let MAT, GLOW; export const cloth = () => (MAT ??= solid({}, THREE.DoubleSide)), glow = () => (GLOW ??= solid({ GLOWS: 1, LAMP: 1 }, THREE.DoubleSide));
export function node(parent, x = 0, y = 0, z = 0, draw, m = cloth()) {
  const n = new THREE.Group(); n.position.set(x, y, z); parent.add(n);
  if (draw) { const b = new Builder(); draw(b); if (b.i.length) { const o = castsShadow(new THREE.Mesh(b.build(), m)); o.frustumCulled = false; n.add(o); } }
  return n;
}

// A chain of points, pinned to a joint and carried by the wind.
export class Ribbon {
  constructor(parent, { at = [0, 0, 0], n = 10, len = 1, width = 0.07, colors = ['#fff'], weight = 5, taper = 0 }) {
    this.parent = parent; this.at = new THREE.Vector3(...at); this.seg = len / (n - 1); this.w = width; this.weight = weight; this.taper = taper; this.fresh = true;
    this.r = Array.from({ length: n }, () => ({ p: new THREE.Vector3(), q: new THREE.Vector3() }));
    const g = new THREE.BufferGeometry(), c = new THREE.Color(), col = [], idx = [];
    for (let i = 0; i < n; i++) { c.set(colors[Math.min(colors.length - 1, Math.floor(i / n * colors.length))]); col.push(c.r, c.g, c.b, c.r, c.g, c.b); if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(n * 2), 1)); g.setIndex(idx);
    this.mesh = castsShadow(new THREE.Mesh(g, cloth())); this.mesh.frustumCulled = false;
  }
  update(dt, t, gust) {
    const r = this.r, root = r[0].p.copy(this.at).applyMatrix4(this.parent.matrixWorld), w = U.uWindDir.value, k = U.uWind.value * (0.45 + 0.9 * gust), h = Math.min(dt, 0.03) ** 2 * 3, S = this.seg;
    if (this.fresh || r[1].p.distanceToSquared(root) > 9) { this.fresh = false; r.forEach((a, i) => { a.p.set(root.x + w.x * S * i * 0.6, root.y - S * i * 0.8, root.z + w.y * S * i * 0.6); a.q.copy(a.p); }); }
    for (let i = 1; i < r.length; i++) { const a = r[i], x = (a.p.x - a.q.x) * 0.94, y = (a.p.y - a.q.y) * 0.94, z = (a.p.z - a.q.z) * 0.94, f = Math.sin(t * 9 - i * 0.9 + this.at.x * 20) * 2.2 * Math.min(1.4, k + 0.2); a.q.copy(a.p); a.p.x += x + (w.x * k * 8 - w.y * f) * h; a.p.y += y + (-this.weight + Math.sin(t * 6 - i * 0.7) * 2.5 * k) * h; a.p.z += z + (w.y * k * 8 + w.x * f) * h; }
    for (let n = 0; n < 5; n++) for (let i = 1; i < r.length; i++) { const a = r[i - 1].p, b = r[i].p, d = b.distanceTo(a) || 1e-4, m = (d - S) / d; if (i === 1) b.lerp(a, m); else { const x = (b.x - a.x) * m * 0.5, y = (b.y - a.y) * m * 0.5, z = (b.z - a.z) * m * 0.5; b.x -= x; b.y -= y; b.z -= z; a.x += x; a.y += y; a.z += z; } }
    const P = this.mesh.geometry.attributes.position; for (let i = 0; i < r.length; i++) { const b = r[i].p, wd = this.w * (1 - this.taper * i / r.length); P.setXYZ(i * 2, b.x, b.y + wd, b.z); P.setXYZ(i * 2 + 1, b.x + 0.02, b.y - wd, b.z + 0.02); } P.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}


/* ---- The rig ---- */
const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, SK = 8;
export function joints(d) {
  const L = 0.92 * d.leg, T = d.torso, nk = L + 0.565 * T, sx = 0.178 * d.sh, sy = nk - 0.052, A = d.arm, hx = 0.092 * d.hip, kn = L * 0.525, hs = d.head;
  const t = [['hips', null, 0, L + 0.04, 0], ['spine', 'hips', 0, L + 0.16 * T, 0], ['chest', 'spine', 0, L + 0.33 * T, 0], ['neck', 'chest', 0, nk, -0.012], ['head', 'neck', 0, nk + 0.066 * hs, 0.004]];
  const face = [0, nk + 0.170 * hs, 0.018], ey = 0.0315, ez = 0.066;
  t.push(['jaw', 'head', 0, face[1] - 0.012 * hs, face[2] + 0.005], ['hair1', 'head', 0, face[1] - 0.02 * hs, face[2] - 0.095 * hs], ['hair2', 'hair1', 0, face[1] - 0.17 * hs, face[2] - 0.11 * hs]);
  for (const [n, s] of [['L', -1], ['R', 1]]) {
    t.push(['eye' + n, 'head', s * ey * hs, face[1] + 0.014 * hs, face[2] + ez * hs], ['lid' + n, 'head', s * ey * hs, face[1] + 0.014 * hs, face[2] + ez * hs]);
    t.push(['uarm' + n, 'chest', s * sx, sy, -0.012], ['farm' + n, 'uarm' + n, s * sx, sy - 0.285 * A, -0.012], ['hand' + n, 'farm' + n, s * sx, sy - 0.54 * A, -0.012], ['fing' + n, 'hand' + n, s * sx, sy - 0.54 * A - 0.088 * d.hand, -0.012], ['thumb' + n, 'hand' + n, s * (sx - 0.012), sy - 0.54 * A - 0.03 * d.hand, 0.016]);
    t.push(['thigh' + n, 'hips', s * hx, L, 0], ['shin' + n, 'thigh' + n, s * hx, kn, 0], ['foot' + n, 'shin' + n, s * hx, 0.088, 0], ['toe' + n, 'foot' + n, s * hx, 0.03, 0.115]);
  }
  for (let k = 0; k < SK; k++) { const a = (k / SK) * TAU, r = 0.1; t.push(['sk' + k, 'hips', Math.sin(a) * r, L + 0.02, Math.cos(a) * r, a], ['sl' + k, 'sk' + k, Math.sin(a) * r, L - 0.40 * d.leg, Math.cos(a) * r]); }
  return { t, L, T, nk, sx, sy, A, hx, kn, face, hs, elbow: sy - 0.285 * A, wrist: sy - 0.54 * A };
}

/* ---- Tailoring. Each function adds one garment to the sculpture. w is { S, J, d, c }. ---- */
const torsoW = (J) => (y) => { const { L, T } = J, a = [['hips', L + 0.04], ['spine', L + 0.17 * T], ['chest', L + 0.36 * T]]; if (y <= a[0][1]) return { hips: 1 }; for (let i = 0; i < 2; i++) if (y < a[i + 1][1]) { const t = sstep(a[i][1], a[i + 1][1], y); return { [a[i][0]]: 1 - t, [a[i + 1][0]]: t }; } return { chest: 1 }; };
// Half width, front, back at heights up the torso; everything worn on the body follows it.
export function torsoRings(w, grow = 0, from = -0.03, to = 0.565) {
  const { J, d } = w, W = torsoW(J), g = d.girth, b = d.belly || 0, bu = d.bust || 0, K = [[-0.03, 0.168 * d.hip, 0.108, 0.128], [0.05, 0.166 * d.hip, 0.106 + b * 0.05, 0.122], [0.17, 0.140 * (d.waist || 1), 0.098 + b * 0.075, 0.094], [0.28, 0.150, 0.108 + b * 0.05, 0.098], [0.385, 0.166 * (0.6 + 0.4 * d.sh), 0.120 + bu * 0.032, 0.108], [0.455, 0.172 * (0.45 + 0.55 * d.sh), 0.112 + bu * 0.012, 0.106], [0.515, 0.150 * d.sh, 0.082, 0.090], [0.545, 0.098, 0.062, 0.076], [0.565, 0.066, 0.050, 0.070]];
  return K.filter((k) => k[0] >= from - 1e-6 && k[0] <= to + 1e-6).map(([t, x, f, r]) => { const y = J.L + t * J.T, gg = t > 0.5 ? 1 : g; return { p: [0, y, t > 0.5 ? -0.010 : 0], r: [x * gg + grow, f * gg + grow, r * gg + grow], n: t > 0.3 && t < 0.53 ? 2.35 : 2.15, w: W(y) }; });
}
export const wear = {
  top(w, { color, fab = 'linen', grow = 0.008, from = -0.03, to = 0.565, paint, rough = 0.0022 } = {}) { const R = torsoRings(w, grow, from, to), e = R.at(-1); if (to < 0.56) R.push({ ...e, p: [e.p[0], e.p[1] + 0.010, e.p[2]], r: e.r.map((v) => v * 0.955 - 0.004) }, { ...e, p: [e.p[0], e.p[1] + 0.004, e.p[2]], r: e.r.map((v) => v * 0.90 - 0.012) }); w.S.loft(R, { seg: 28, sub: 5, fab, color, rough, paint }); },
  // An opening collar or cowl around the neck.
  collar(w, { color, fab = 'linen', r = 0.074, h = 0.05, flare = 0.02, y = 0.545, gap = 0 }) { const Y = w.J.L + y * w.J.T; w.S.loft([{ p: [0, Y - 0.012, -0.012], r: [r + 0.028, r + 0.008, r + 0.022], w: 'chest' }, { p: [0, Y + h * 0.5, -0.012], r: [r + 0.004, r - 0.004, r + 0.010], w: { chest: 0.6, neck: 0.4 } }, { p: [0, Y + h, -0.013], r: [r + flare, r + flare * 0.8, r + 0.006 + flare], w: { chest: 0.5, neck: 0.5 } }, { p: [0, Y + h * 0.9, -0.013], r: [r + flare - 0.012, r + flare * 0.8 - 0.012, r + flare - 0.006], w: { chest: 0.5, neck: 0.5 } }], { seg: 24, sub: 3, fab, color, gap, rough: 0.002 }); },
  belt(w, { color = '#4a3222', y = 0.10, width = 0.042, buckle = '#a98d4f', grow = 0.016, tail = 0 }) {
    const rr = torsoRings(w, grow), Y = w.J.L + y * w.J.T, i = Math.max(0, rr.findIndex((q) => q.p[1] > Y) - 1), a = rr[i], b = rr[i + 1], t = (Y - a.p[1]) / (b.p[1] - a.p[1]), r = [0, 1, 2].map((k) => mix(a.r[k], b.r[k], t)), W = torsoW(w.J)(Y), at = (dy, e) => ({ p: [0, Y + dy, 0], r: r.map((v) => v + e), w: W, n: 2.2 });
    w.S.loft([at(-width / 2, 0), at(-width / 2, 0.005), at(width / 2, 0.005), at(width / 2, 0)], { seg: 28, sub: 1, fab: 'leather', color }); const z = r[1] + 0.008;
    if (buckle) { w.S.cord([[-0.022, Y - 0.02, z], [0.022, Y - 0.02, z], [0.022, Y + 0.02, z], [-0.022, Y + 0.02, z], [-0.022, Y - 0.02, z]], 0.0042, 'hips', { fab: 'plate', color: buckle, sub: 2, ax: [0, 0, 1] }); w.S.bar([-0.02, Y, z + 0.004], [0.022, Y, z + 0.004], 0.0028, 'hips', { fab: 'plate', color: buckle }); }
    if (tail) w.S.lock([[0.03, Y, z], [0.05, Y - 0.05, z + 0.008], [0.055, Y - tail, z + 0.004]], 0.014, { hips: 0.6, sk0: 0.4 }, { color, fab: 'leather', curl: 0.05, tip: 0.6 }); w.belt = { y: Y, r };
  },
  pouch(w, { a = 0.9, color = '#6b4a30', size = 1, y }) { const B = w.belt, x = Math.sin(a) * (B.r[0] + 0.022), z = Math.cos(a) * (B.r[1] + 0.022), Y = (y ?? B.y) - 0.045 * size; w.S.blob([x, Y, z], [0.045 * size, 0.052 * size, 0.030 * size], 'hips', { fab: 'leather', color, rot: [0, a, 0] }); w.S.blob([x * 1.02, Y + 0.022 * size, z * 1.02], [0.047 * size, 0.03 * size, 0.033 * size], 'hips', { fab: 'leather', color: shade(color, 0.8), rot: [0, a, 0] }); w.S.blob([x + Math.sin(a) * 0.033 * size, Y + 0.004, z + Math.cos(a) * 0.033 * size], 0.006, 'hips', { fab: 'plate', color: '#b99a55', seg: 8 }); },
  /* Skirts of tunics, gowns and coats. Hung from eight pairs of bones that swing clear of the legs. */
  skirt(w, { color, fab = 'wool', len = 0.45, flare = 0.10, folds = 9, fold = 0.018, gap = 0, trim, trimW = 0.035, y = 0.10, sway = 0.5, scallop = 0, grow = 0.010, paint, turn = 0, trimFab, pleats = 0, pleat = 0.012 }) {
    const { J, d, S } = w, Y = J.L + y * J.T, rr = torsoRings(w, grow), i = Math.max(0, rr.findIndex((q) => q.p[1] > Y) - 1), a = rr[i], b = rr[i + 1], t = (Y - a.p[1]) / (b.p[1] - a.p[1]), r0 = [0, 1, 2].map((k) => mix(a.r[k], b.r[k], t)), hip = [0.168 * d.hip * d.girth + grow, 0.110 * d.girth + grow, 0.130 * d.girth + grow], n = 6, R = [];
    for (let k = 0; k <= n; k++) { const q = k / n, yy = Y - len * q, h = sat((Y - yy) / 0.12), e = flare * q ** 1.15; R.push({ p: [0, yy, 0], r: [0, 1, 2].map((m) => mix(r0[m], Math.max(r0[m], hip[m]), h) + e * (m ? 1.12 : 0.9)), w: 'hips', n: 2.1 }); }
    const y1 = J.L + 0.02, y2 = J.L - 0.40 * d.leg, weight = (ang, q, p) => { const s = ss(y1 + 0.02, y1 - 0.10, p[1]), l = ss(y2 + 0.09, y2 - 0.09, p[1]), u = ((ang / TAU) * SK + SK) % SK, k = Math.floor(u) % SK, f = u - Math.floor(u), o = { hips: 1 - s }; for (const [m, v] of [[k, 1 - f], [(k + 1) % SK, f]]) { if (s > 0.01) { o['sk' + m] = (o['sk' + m] || 0) + v * s * (1 - l); o['sl' + m] = v * s * l; } } return o; };
    const pt = (ang, q) => (trim && q.t > 1 - trimW / len ? trim : paint ? paint(ang, q) : color); w.hasSkirt = Math.max(w.hasSkirt || 0, len); w.skirtR = R.map((q) => [q.p[1], q.r]);
    S.loft(R, { seg: pleats ? pleats * 4 : 48, sub: 3, fab, disp: pleats ? (a, q) => { const s = ((a / TAU) * pleats) % 1; return pleat * (0.25 + q.t) * (s < 0.7 ? s / 0.7 : (1 - s) / 0.3); } : undefined, fold: pleats ? 0 : fold, folds, foldAt: 0.8, gap, turn, weight, paint: pt, sway: (q) => sway * q.t, paintFab: trimFab ? (ang, q) => (q.t > 1 - trimW / len ? trimFab : undefined) : undefined });
  },
  sleeves(w, { color, fab = 'linen', loose = 0.012, to = 1, cuff, cuffColor, cuffFab, puff = 0, only }) {
    const { J, S, d } = w, m = d.limb; for (const [n, s] of [['L', -1], ['R', 1]]) { if (only && only !== n) continue; const x = s * J.sx, z = -0.012, Y = (t) => J.sy - (J.sy - J.wrist) * t, e = 0.285 / 0.54, r = (t) => mix(0.052, 0.033, sat(t)) * m + loose * (0.6 + 0.6 * Math.sin(sat(t / Math.max(to, 0.3)) * 3.1)), U = 'uarm' + n, F = 'farm' + n;
      const K = [[-0.012, 0.050 * m + loose * 0.35, { chest: 0.55, [U]: 0.45 }, -0.017], [0.045, 0.055 * m + loose * (0.6 + puff), { chest: 0.15, [U]: 0.85 }, -0.006], [0.15, r(0.15) + 0.002 + puff * 0.02, U, 0], [e - 0.12, r(e - 0.12), U, 0], [e - 0.03, r(e) * 1.02, { [U]: 0.7, [F]: 0.3 }, 0], [e + 0.04, r(e) * 1.0, { [U]: 0.25, [F]: 0.75 }, 0], [e + 0.14, r(e + 0.1) * 1.03, F, 0], [0.86, r(0.86), F, 0], [0.985, r(1) * 0.96, F, 0]].filter((k) => k[0] <= to);
      if (K.length > 9 || to < 1) K.push([Math.min(to, 0.985) + 0.012, (K.at(-1)[1]) * 0.88, K.at(-1)[2], 0]); S.loft(K.map(([t, q, b, dx]) => ({ p: [x + s * dx, Y(t), z], r: q, w: b })), { seg: 14, sub: 4, fab, color, cap: [0.5, 0], rough: 0.0022 * Math.min(2, loose / 0.012) });
      if (cuff) S.loft([[Math.min(to, 0.985) - cuff, 0.003], [Math.min(to, 0.985) - cuff * 0.1, 0.006], [Math.min(to, 0.985) + 0.01, 0.004], [Math.min(to, 0.985) + 0.005, -0.004]].map(([t, g]) => ({ p: [x, Y(t), z], r: r(t) + g, w: t < e ? U : F })), { seg: 14, sub: 2, fab: cuffFab || fab, color: cuffColor || color }); }
  },
  hands(w, { color, fab = 'skin' } = {}) {
    const { J, S, d, c } = w, h = d.hand, col = color || c.skin; for (const [n, s] of [['L', -1], ['R', 1]]) {
      const x = s * J.sx, y = J.wrist, z = -0.012, H = 'hand' + n, G2 = 'fing' + n, k = (a) => (typeof col === 'string' && fab === 'skin' ? shade(col, a, '#a8402f') : col);
      S.loft([{ p: [x, y + 0.05, z], r: [0.021 * h, 0.028 * h], w: { ['farm' + n]: 1 } }, { p: [x, y + 0.004, z], r: [0.018 * h, 0.026 * h], w: { ['farm' + n]: 0.5, [H]: 0.5 } }, { p: [x, y - 0.03 * h, z + 0.002], r: [0.0185 * h, 0.036 * h], w: H }, { p: [x, y - 0.066 * h, z + 0.002], r: [0.0165 * h, 0.042 * h], w: H }, { p: [x, y - 0.092 * h, z + 0.001], r: [0.0125 * h, 0.040 * h], w: { [H]: 0.7, [G2]: 0.3 } }], { seg: 14, sub: 3, fab, color: k(0.04), cap: [0, 0.35] });
      [[0.028, 0.072, 0.0088], [0.0095, 0.082, 0.0092], [-0.0095, 0.076, 0.0088], [-0.027, 0.060, 0.0078]].forEach(([fz, L, r]) => { const Y = y - 0.086 * h, Z = z + fz * h, q = (t, rr, dx) => ({ p: [x - s * dx * h, Y - L * h * t, Z + fz * 0.10 * t], r: rr * h, w: G2 }); S.loft([q(-0.12, r, 0), q(0.3, r * 1.02, 0.001), q(0.48, r * 1.08, 0.003), q(0.72, r * 0.94, 0.006), q(0.95, r * 0.78, 0.011)], { seg: 8, sub: 2, fab, color: k(0.10), cap: [0, 0.9] }); });
      const T = 'thumb' + n; S.loft([{ p: [x - s * 0.006, y - 0.012 * h, z + 0.018 * h], r: 0.0150 * h, w: H }, { p: [x - s * 0.013, y - 0.038 * h, z + 0.036 * h], r: 0.0128 * h, w: { [H]: 0.4, [T]: 0.6 } }, { p: [x - s * 0.017, y - 0.066 * h, z + 0.047 * h], r: 0.0108 * h, w: T }, { p: [x - s * 0.018, y - 0.090 * h, z + 0.051 * h], r: 0.0085 * h, w: T }], { seg: 8, sub: 3, fab, color: k(0.08), cap: [0.4, 0.9] }); }
  },
  legs(w, { color, fab = 'wool', loose = 0.010, to = 0.10, bind }) {
    const { J, S, d } = w, m = d.limb; for (const [n, s] of [['L', -1], ['R', 1]]) { const x = s * J.hx, A = 'thigh' + n, B = 'shin' + n, q = (y, r, b, z = 0, dx = 0) => ({ p: [x + s * dx, y, z], r: [r * m + loose, r * m + loose, r * m * 1.06 + loose], w: b });
      S.loft([q(J.L + 0.06, 0.080, { hips: 0.9, [A]: 0.1 }, -0.004, -0.012), q(J.L - 0.02, 0.086, { hips: 0.5, [A]: 0.5 }, -0.004, -0.008), q(J.L - 0.10, 0.082, A, 0, -0.004), q(mix(J.L, J.kn, 0.55), 0.070, A, 0.004), q(J.kn + 0.07, 0.056, A, 0.004), q(J.kn + 0.01, 0.054, { [A]: 0.5, [B]: 0.5 }, 0.006), q(J.kn - 0.06, 0.049, B, 0), q(J.kn - 0.13, 0.054, B, -0.010), q(mix(J.kn, 0.088, 0.62), 0.043, B, -0.006), q(to, 0.034, B, 0)], { seg: 16, sub: 4, fab, color, rough: loose * 0.42 });
      if (bind) for (let k = 0; k < 5; k++) { const y = mix(J.kn - 0.08, 0.13, k / 4); S.loft([{ p: [x, y - 0.012, -0.005], r: 0.050 * m + loose, w: B }, { p: [x, y + 0.012, -0.005], r: 0.051 * m + loose, w: B }], { seg: 14, sub: 1, fab: 'linen', color: bind }); } }
  },
  boots(w, { color, top = 0.34, cuff, fab = 'leather', sole = '#2a1f18', toe = 1, strap }) {
    const { J, S, d } = w, m = d.limb; for (const [n, s] of [['L', -1], ['R', 1]]) { const x = s * J.hx, B = 'shin' + n, Ft = 'foot' + n, To = 'toe' + n, Y = Math.max(0.12, top), z0 = -0.006;
      S.loft([{ p: [x, Y, z0], r: 0.054 * m + 0.010, w: B }, { p: [x, mix(Y, 0.13, 0.35), z0 - 0.003], r: [0.049 * m + 0.007, 0.047 * m + 0.007, 0.056 * m + 0.007], w: B }, { p: [x, 0.145, 0], r: [0.037 * m + 0.008, 0.038 * m + 0.010, 0.040 * m + 0.008], w: { [B]: 0.8, [Ft]: 0.2 } }, { p: [x, 0.092, 0.004], r: [0.038, 0.052, 0.046], w: { [B]: 0.25, [Ft]: 0.75 } }, { p: [x, 0.055, 0.010], r: [0.040, 0.058, 0.052], w: Ft }], { seg: 16, sub: 4, fab, color, rough: 0.0035 });
      // Foot: heel to toe.
      S.loft([{ p: [x, 0.040, -0.052], r: [0.028, 0.030, 0.026], w: Ft }, { p: [x, 0.047, -0.020], r: [0.037, 0.036, 0.034], w: Ft }, { p: [x, 0.052, 0.040], r: [0.040, 0.034, 0.040], w: Ft }, { p: [x + s * 0.004, 0.040, 0.100], r: [0.046, 0.024, 0.030], w: { [Ft]: 0.6, [To]: 0.4 } }, { p: [x + s * 0.003, 0.032, 0.150 * toe], r: [0.040, 0.019, 0.024], w: To }, { p: [x, 0.028, 0.178 * toe], r: [0.024, 0.012, 0.016], w: To }].map((q) => ({ ...q, r: [q.r[0], q.r[2], q.r[1]] })), { seg: 16, sub: 3, fab, color, cap: [0.6, 0.7] });
      S.loft([{ p: [x, 0.008, -0.072], r: [0.030, 0.008, 0.008], w: Ft }, { p: [x, 0.008, 0.02], r: [0.040, 0.008, 0.008], w: Ft }, { p: [x + s * 0.004, 0.008, 0.105], r: [0.049, 0.008, 0.008], w: { [Ft]: 0.6, [To]: 0.4 } }, { p: [x, 0.009, 0.186 * toe], r: [0.026, 0.008, 0.008], w: To }], { seg: 8, sub: 3, fab, color: sole, cap: [0.5, 0.5] });
      if (cuff) S.loft([{ p: [x, Y - 0.055, z0], r: 0.056 * m + 0.013, w: B }, { p: [x, Y - 0.045, z0], r: 0.060 * m + 0.017, w: B }, { p: [x, Y + 0.004, z0], r: 0.058 * m + 0.017, w: B }, { p: [x, Y + 0.002, z0], r: 0.050 * m + 0.008, w: B }], { seg: 16, sub: 2, fab, color: cuff });
      if (strap) for (const y of [0.14, 0.20]) if (y < Y - 0.05) { S.loft([{ p: [x, y - 0.009, 0], r: 0.047 * m + 0.013, w: B }, { p: [x, y + 0.009, 0], r: 0.047 * m + 0.013, w: B }], { seg: 14, sub: 1, fab, color: strap }); S.blob([x + s * (0.047 * m + 0.014), y, 0], [0.004, 0.010, 0.010], B, { fab: 'plate', color: '#a98d4f', seg: 8 }); } }
  },
  // Cap of plate or boiled leather on a shoulder; lames is the number of overlapping bands.
  pauldron(w, { side = 'R', color = '#8d9298', fab = 'plate', lames = 3, size = 1, trim }) { const s = side === 'L' ? -1 : 1, { J, S } = w; for (let k = 0; k < lames; k++) { const y = J.sy + 0.040 - k * 0.042 * size, r = (0.080 - k * 0.006) * size + 0.004; S.loft([{ p: [s * (J.sx + 0.004), y + 0.030, -0.012], r: r * (k ? 0.93 : 0.45), w: { ['uarm' + side]: 0.7, chest: 0.3 } }, { p: [s * (J.sx + 0.006), y + 0.004, -0.012], r: r * 0.95, w: { ['uarm' + side]: 0.75, chest: 0.25 } }, { p: [s * (J.sx + 0.008), y - 0.030, -0.012], r: r * 1.04, w: { ['uarm' + side]: 0.85, chest: 0.15 } }], { seg: 18, sub: 3, fab, color, cap: [k ? 0 : 0.6, 0], paint: trim ? (a, q) => (q.t > 0.86 ? trim : color) : undefined }); } },
  strap(w, { a = [-1, 0.52], b = [1, 0.12], color = '#5b3d28', width = 0.03 }) { // baldric from one shoulder to the other hip, front and back
    const { J, S } = w, W = torsoW(J); for (const f of [1, -1]) { const pts = [], n = 8; for (let k = 0; k <= n; k++) { const t = k / n, y = J.L + mix(a[1], b[1], t) * J.T, rr = torsoRings(w, 0.017), i = Math.min(rr.length - 2, Math.max(0, rr.findIndex((q) => q.p[1] > y) - 1)), g = (y - rr[i].p[1]) / (rr[i + 1].p[1] - rr[i].p[1]), rx = mix(rr[i].r[0], rr[i + 1].r[0], g), rz = mix(rr[i].r[f > 0 ? 1 : 2], rr[i + 1].r[f > 0 ? 1 : 2], g), x = mix(a[0] * 0.72, b[0] * 0.97, t); pts.push([[x * rx, y, f * rz * Math.sqrt(Math.max(0, 1 - Math.abs(x) ** 2.3)) ** 0.9 + rr[i].p[2]], W(y)]); }
      S.grid(3, n, (i, j) => { const [p, bw] = pts[j], q = pts[Math.min(n, j + 1)][0], o = pts[Math.max(0, j - 1)][0], tx = q[0] - o[0], ty = q[1] - o[1], l = Math.hypot(tx, ty) || 1, e = (i / 3 - 0.5) * width; return { p: [p[0] - (ty / l) * e, p[1] + (tx / l) * e, p[2]], c: color, w: bw, u: [e, j * 0.06] }; }, { closed: false, fab: 'leather' }); } },
};
const ss = sstep;

let serial = 0;
// Give the shared skeleton a sculpted model's own proportions.
function fitJoints(J, r, d) {
  const q = r.rest; for (const row of J.t) { const p = q[row[0]]; if (p) [row[2], row[3], row[4]] = p; } for (const n of ['L', 'R']) if (q['tips' + n]) J.t.push(['tips' + n, 'fing' + n, ...q['tips' + n]]);
  Object.assign(J, { L: r.L, hx: q.thighR[0], kn: 0.088 + r.l2, nk: q.neck[1], sx: q.uarmR[0], sy: q.uarmR[1], elbow: q.farmR[1], wrist: q.handR[1], face: [0, r.top - 0.13 * d.head, 0.02] });
}

// When each strike swings, lands and recovers, as fractions of its length.
const CUTS = { light1: [0.24, 0.46, 0.68], light2: [0.24, 0.46, 0.68], heavy: [0.46, 0.60, 0.80], thrust: [0.40, 0.55, 0.75] };

export class Figure {
  constructor(def, scene) {
    const d = (this.d = { leg: 1, torso: 1, sh: 1, hip: 1, arm: 1, girth: 1, limb: 1, head: 1.08, hand: 1, scale: 0.96, stride: 1, lean: 1, pitch: 0.75, ...def.dims }), drawn = def.model ? 0 : [(d.head *= 1.12), (d.girth *= 0.90), (d.limb *= 0.86), (d.sh *= 0.93), (d.hand *= 0.92)], c = { skin: '#b98262', ...def.colors };
    this.def = def; this.c = c; this.seed = serial++ * 7.31; this.phase = this.seed % 1; this.open = 0; this.squash = 0; this.airT = 0; this.sit = 0; this.talk = 0; this.gust = 0; this.look = 0; this.nod = 0; this.blinkT = 2; this.shift = 0; this.shiftTo = 1; this.shiftT = 3; this.drop = 0; this.tilt = 0; this.rideW = 0; this.accel = 0; this.lastSpeed = 0; this.eyes = [0, 0, 0]; this.feet = [{ y: 0 }, { y: 0 }]; this.swing = Array.from({ length: SK }, () => [0, 0]);
    this.group = new THREE.Group(); this.group.scale.setScalar(d.scale); scene.add(this.group);
    const made = def.model && model(def.model.id); if (made) { const r = made.rig, q = r.rest; d.leg = r.L / 0.92; d.torso = (q.neck[1] - r.L) / 0.565; d.arm = (q.uarmR[1] - q.handR[1]) / 0.54; }
    const J = (this.J = joints(d)); if (made) fitJoints(J, made.rig, d); const sk = skeleton(J.t), S = new Sculpt(sk.index), w = (this.w = { S, J, d, c }); this.b = sk.bones;
    if (made) { this.mat = made.mat; this.own = wearModel(made, sk.bones, this.group); this.group.add(sk.list[0]); if (made.rig.hang) { w.hasSkirt = 0.4; w.skirtR = made.rig.hang; } if (def.over) { def.over(w, wear); this.group.add(skinned(S, sk, plainFabric())); } } else {
    const eyes = {}, H = sculptHead(S, { s: J.hs, at: J.face, eyes, cols: def.fine ? 88 : 60 }, { skin: c.skin, hair: c.hair, worn: face('mishu') ? 'mishu' : null, ...def.face }); w.H = H;
    for (const n of ['L', 'R']) for (const k of ['eye', 'lid']) { const o = sk.bones[k + n], h = sk.bones.head, e = eyes[n]; o.position.set(e[0] - sk.at.head[0], e[1] - sk.at.head[1], e[2] - sk.at.head[2]); }
    def.dress(w, wear);
    this.mat = def.own ? fabric() : plainFabric(); this.mesh = skinned(S, sk, this.mat); this.group.add(this.mesh); if (H.f.worn) { const p = H.P(0, -0.004, 0.047), h = sk.at.head; this.worn = wearFace(H.f.worn, sk.bones.head, p.map((v, i) => v - h[i]), J.hs, H.f, c); this.worn.uniforms = this.worn.material.uniforms; } }
    this.held = {}; // props that can be shown and hidden, each riding on a bone
    for (const [name, [bone, draw, place]] of Object.entries(def.props || {})) { const P = new Sculpt({ x: 0 }); draw(P, d); const o = outline(castsShadow(new THREE.Mesh(P.geometry(), made ? plainFabric() : this.mat))); o.frustumCulled = false; if (place) o.position.set(...place); sk.bones[bone].add(o); this.held[name] = o; }
    if (made) for (const [name, [from, bone, at, turn]] of Object.entries(def.model.props || {})) { const o = looseProp(this.own[from]); o.position.set(...at); o.rotation.set(...turn); sk.bones[bone].add(o); this.held[name] = o; }
    if (def.own) this.prop('weapon', false);
    if (def.wings) this.wings = [-1, 1].map((s) => node(sk.bones.chest, 0, J.nk - J.L - 0.33 * d.torso - 0.05, -(def.wingZ ?? 0.13), (b) => def.wings(b, s, d)));
    if (def.sail) this.sail = node(sk.bones.chest, 0, J.nk - J.L - 0.33 * d.torso, 0, (b) => def.sail(b, d));
    this.ribbons = (def.ribbons || []).map((r) => { const o = new Ribbon(r.on === 'sail' ? this.sail : sk.bones[r.on || 'chest'], r); scene.add(o.mesh); return o; });
    this.drapes = (def.drapes ? def.drapes(J, d) : []).map((o) => new Drape(scene, o));
    this.at = new THREE.Vector3(); this.group.traverse((o) => { if (o.isMesh) o.userData.person = this.at; }); for (const r of [...this.ribbons, ...this.drapes]) r.mesh.userData.person = this.at;
    this.height = (J.face[1] + 0.13 * J.hs) * d.scale; this.L1 = J.L - J.kn; this.L2 = J.kn - 0.088;
  }

  show(on) { this.group.visible = on; for (const r of this.ribbons) { r.mesh.visible = on; if (!on) r.fresh = true; } for (const r of this.drapes) { r.mesh.visible = on; if (!on) r.fresh = true; } }
  settle() { for (const r of [...this.ribbons, ...this.drapes]) r.fresh = true; }
  prop(name, on) { if (name === 'weapon' && this.held.sheathed) this.held.sheathed.visible = !on; if (this.held[name]) this.held[name].visible = on; }

  /* speed: over the ground; dir: direction of travel relative to facing; act: a named gesture; fight: { kind, t } with t 0..1;
     ride: astride something whose back is at pos; pace, sway: the mount's motion. */
  pose(dt, pos, yaw, { speed = 0, dir = 0, ground = true, gliding = false, vy = 0, bank = 0, act = null, talking = false, sit = false, gaze = 0, up = 0, fight = null, ride = null, turn = 0, vel = null, still = false, armed = false } = {}) {
    const cutAt = fight && CUTS[fight.kind]; if (cutAt) speed = 0; // strikes place their own feet
    if (this.def.spin) for (const k in this.def.spin) { const r = this.held[k].rotation, s = this.def.spin[k]; r.z += s[2] * dt; }
    const { d, b, J } = this, t = U.uTime.value + this.seed, sc = d.scale, S0 = sat, walk = sat(speed / 1.3), run = sstep(2.5, 4.9, speed);
    this.gust = damp(this.gust, gustAt(pos.x, pos.z), 4, dt); const wind = U.uWind.value * (0.25 + this.gust);
    this.accel = damp(this.accel, dt > 0 ? (speed - this.lastSpeed) / dt : 0, 6, dt); this.lastSpeed = speed; this.carve = damp(this.carve || 0, Math.max(-0.30, Math.min(0.30, turn * speed * 0.055)) * (ground ? 1 : 0), 7, dt);
    if (!ground) this.airT += dt; else { if (this.airT > 0.22) this.squash = Math.min(1, 0.35 + this.airT * 0.35); this.airT = 0; } this.squash = damp(this.squash, 0, 6.5, dt);
    const o = (this.open = damp(this.open, gliding ? 1 : 0, 8, dt)), air = (this.airW = damp(this.airW || 0, ground ? 0 : 1, 12, dt)), g = 1 - air, R = (this.rideW = damp(this.rideW, ride ? 1 : 0, 10, dt)); this.sit = damp(this.sit, sit ? 1 : 0, 6, dt); this.talk = damp(this.talk, talking ? 1 : 0, 6, dt); const seat = Math.max(this.sit, R);

    // Gait. Strides lengthen with speed, and a planted foot moves back exactly as fast as the body moves forward, so it never slides.
    const legL = J.L * sc, fast = sat((speed - 4) / 6), duty = mix(mix(0.64, 0.58, sat(speed / 2.2)), 0.32 - 0.05 * fast, run), stride = legL * mix(0.95 + 0.34 * Math.min(speed, 2.6), 2.35 + 0.155 * (speed - 4), run) * d.stride, freq = speed / Math.max(stride, 0.3); this.phase = (this.phase + dt * freq) % 1;
    const ph = this.phase, T0 = (stride * duty) / sc, zOn = T0 * mix(0.47, 0.37, run), zOff = zOn - T0, over = (T0 * (1 - duty)) / duty, cw = Math.cos(yaw), sw = Math.sin(yaw), dx = Math.sin(dir), dz = Math.cos(dir), idle = 1 - walk, halt = Math.sin(walk * Math.PI) * sat(-this.accel * 0.2);
    // Standing weight moves from hip to hip now and then.
    this.shiftT -= dt; if (this.shiftT < 0) { this.shiftTo = -this.shiftTo * (0.6 + 0.4 * Math.abs(Math.sin(t * 3))); this.shiftT = 3.5 + 4 * Math.abs(Math.sin(t * 1.7)); } this.shift = damp(this.shift, this.shiftTo, 2.2, dt);
    const lean0 = this.shift * idle * g * (1 - seat), stride2 = Math.sin(ph * TAU * 2 + 0.6), fightW = fight ? 1 : 0; this.fightW = damp(this.fightW || 0, fightW, 14, dt);
    // A strike steps into the blow: the front foot reaches, the back foot is left behind on its toes, then follows.
    const go = cutAt ? sstep(cutAt[0] * 0.8, cutAt[1], fight.t) : 0, back = cutAt ? sstep(cutAt[2], 1, fight.t) : 0; this.lunge = damp(this.lunge || 0, go * (1 - back) * (fight?.kind === 'heavy' ? 1.2 : 1), 22, dt); const Lu = this.lunge, front = this.def.right ? 1 : 0;
    let low = 0; const F = [0, 1].map((i) => {
      const s = i ? 1 : -1, p = (ph + i * 0.5) % 1, st = p < duty, q = st ? p / duty : (p - duty) / (1 - duty); let along, lift = 0, pitch = 0, toe = 0;
      if (st) { along = zOn - T0 * q; pitch = mix(-0.36, -0.10, run) * (1 - sstep(0, mix(0.20, 0.12, run), q)) + mix(0.86, 1.05, run) * sstep(mix(0.52, 0.40, run), 1.06, q); toe = -Math.max(0, pitch) * 0.85; }
      else { // the leg leaves the ground still travelling back, folds, drives through and reaches
        const m0 = -over * mix(0.65, 0.22, run), m1 = -over * mix(0.55, 0.30, run), q2 = q * q, q3 = q2 * q; along = zOff * (2 * q3 - 3 * q2 + 1) + m0 * (q3 - 2 * q2 + q) + zOn * (3 * q2 - 2 * q3) + m1 * (q3 - q2);
        lift = mix(0.050 * Math.sin(q * Math.PI) ** 2, (0.36 + 0.12 * fast) * Math.sin(Math.PI * q ** 0.72) ** 1.35, run); pitch = mix(mix(0.84, -0.36, sstep(0, 0.72, q)), 1.0 + 0.45 * Math.sin(Math.PI * sat(q / 0.6)) - 1.10 * sstep(0.28, 0.92, q), run); toe = -Math.max(0, pitch) * 0.85 * (1 - sstep(0, 0.35, q)); }
      if (Lu > 0.01) { if (i === front) lift += 0.12 * Math.sin(go * Math.PI) * (1 - back); else { pitch += 0.75 * Lu; toe = -0.65 * Lu; lift += 0.07 * Math.sin(back * Math.PI); } }
      lift = lift * (Lu > 0.01 ? 1 : walk) + halt * 0.07 * Math.abs(along) / T0; if (Lu <= 0.01) { pitch *= walk; toe *= walk; }
      along *= walk; const width = J.hx * mix(1.0, mix(0.68, 0.50, run), walk) + idle * (0.022 + 0.035 * this.fightW) + (s * lean0 < 0 ? 0.035 * Math.abs(lean0) : 0), fz = idle * (s * lean0 < 0 ? 0.05 * Math.abs(lean0) : -0.01) + idle * this.fightW * (i ? -0.15 : 0.17) * (this.def.right ? -1 : 1) + (i === front ? 0.27 : -0.30) * Lu;
      // The foot rolls over the heel as it lands and over the ball as it leaves, carrying the ankle with it.
      const pc = Math.cos(pitch), ps = Math.sin(pitch), rz = pitch > 0 ? 0.15 * (1 - pc) + 0.088 * ps : -0.06 * (1 - pc) + 0.088 * ps, ry = pitch > 0 ? 0.15 * ps + 0.088 * pc : -0.06 * ps + 0.088 * pc;
      const x = s * width + along * dx, z = along * dz + fz + rz * g; const wx = pos.x + (x * cw + z * sw) * sc, wz = pos.z + (-x * sw + z * cw) * sc;
      const fy = ground && !ride && !still ? Math.max(-0.45, Math.min(0.45, (floorAt(wx, wz, pos.y + 0.45) - pos.y) / sc)) : 0, f = this.feet[i]; f.y = st ? damp(f.y, fy, 30, dt) : damp(f.y, fy, 16, dt); low = Math.min(low, f.y);
      return { s, x, z, y: ry + f.y + lift, pitch, toe, lift };
    });
    this.drop = damp(this.drop, low * g, 12, dt);
    // Pelvis: vaults over the standing leg when walking, springs when running, sinks on landing.
    const breath = Math.sin(t * 1.55), q0 = this.squash, Lg = J.L - 0.088, beat = Math.cos((ph - duty * 0.5) * TAU * 2), high = 0.135 + Math.sqrt(Math.max(0.2, (0.995 * Lg) ** 2 - (zOn - 0.03) ** 2)) - J.L, bob = g * walk * mix(Math.min(-0.010, high + 0.032 + 0.022 * beat), -0.085 - 0.040 * beat, run), sideStep = Math.cos((ph - duty * 0.5) * TAU) * -0.030 * walk * (1 - run * 0.6) * g;
    const H = b.hips; H.position.set(sideStep + lean0 * 0.034, J.L + 0.04 + (this.drop + bob - q0 * 0.24 - idle * 0.012 - this.fightW * 0.07 - Lu * 0.085) * (1 - seat) + (R * 0.02 - this.sit * 0.46 * d.leg) + (ride ? ride.bob || 0 : 0) - (R > 0 ? R * J.L * 0.0 : 0), run * 0.02 + Lu * 0.06);
    H.rotation.set(o * d.pitch, (Math.cos(ph * TAU) * mix(0.13, 0.20, run)) * walk * g * dz, -bank * 0.9 - lean0 * 0.055 + Math.cos((ph - duty * 0.5) * TAU) * 0.055 * walk * g - this.carve * 0.5); H.updateMatrix(); const inv = M.copy(H.matrix).invert(), v = this.v || (this.v = new THREE.Vector3()), rise = sat(vy / 6), drops = sat(-vy / 7), knees = [];
    F.forEach((f, i) => {
      const n = i ? 'R' : 'L', th = b['thigh' + n], sh = b['shin' + n], ft = b['foot' + n], to = b['toe' + n], { L1, L2 } = this;
      v.set(f.x, f.y, f.z).applyMatrix4(inv); v.sub(th.position); let D = v.length(); const max = (L1 + L2) * 0.997; if (D > max) { v.multiplyScalar(max / D); D = max; }
      const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)))), k = Math.PI - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2))));
      let hx = Math.atan2(-v.z, -v.y) - a, hz = Math.asin(Math.max(-1, Math.min(1, v.x / D))), kx = k, fx = f.pitch - (hx + kx) - H.rotation.x;
      const ahx = (1 - o) * (i ? -0.42 - 0.85 * rise + 0.12 * drops : 0.02 + 0.42 * rise - 0.34 * drops) + o * (0.12 + 0.12 * Math.sin(t * 2.4 + i * 2)), akx = (1 - o) * (i ? 0.72 + 0.72 * rise - 0.30 * drops : 0.62 + 0.10 * rise - 0.22 * drops) + o * 0.28; hx = mix(hx, ahx, air); kx = mix(kx, akx, air); fx = mix(fx, 0.55 - 0.50 * drops * (1 - o), air); hz = mix(hz, f.s * 0.05, air);
      const S = this.sit; hx = mix(hx, -1.5, S); kx = mix(kx, 1.45 + 0.05 * Math.sin(t * 1.1 + i), S); fx = mix(fx, 0.05, S); hz = mix(hz, f.s * 0.10, S); if (R > 0.01) { hx = mix(hx, -0.98, R); kx = mix(kx, 1.12, R); hz = mix(hz, f.s * 0.62, R); fx = mix(fx, -0.12, R); }
      th.rotation.set(hx, 0, hz); sh.rotation.x = Math.max(0.02, kx); ft.rotation.x = fx; to.rotation.x = f.toe * g; th.rotation.y = f.s * 0.10 * idle + (R > 0 ? f.s * 0.25 * R : 0);
      th.updateMatrix(); sh.updateMatrix(); const kp = new THREE.Vector3(0, -L1, 0).applyMatrix4(th.matrix), ap = new THREE.Vector3(0, -L2 * 0.8, 0).applyMatrix4(sh.matrix).applyMatrix4(th.matrix); knees.push([kp, ap, th.position]);
    });

    // Trunk: leans into speed and acceleration, twists against the hips, breathes.
    let lean = (0.02 + 0.05 * walk + 0.17 * run + 0.10 * fast) * d.lean * g + Math.max(-0.24, Math.min(0.26, this.accel * 0.026)) * g + 0.020 * beat * walk * g + q0 * 0.32 + (1 - o) * air * 0.10 + this.fightW * 0.10, nod = 0, turnH = 0, twist = -Math.cos(ph * TAU - 0.12) * mix(0.24, 0.44, run) * walk * g * dz, side = 0;
    // Arms answer the opposite leg: they swing from the shoulder, further back than forward, and the elbow folds as the hand comes up.
    const sw2 = Math.cos(ph * TAU - 0.30), A = walk * mix(0.30 + 0.12 * sat(speed / 2.2), 0.80 + 0.12 * fast, run) * g * (1 - seat) * (d.armSwing ?? 1), arms = [-1, 1].map((s) => { const w = s * sw2, fwd = 0.5 + 0.5 * w, lazy = Math.sin(t * 0.8 + s * 1.3) * idle; return { x: -w * A + (0.04 + 0.22 * run) * g + 0.035 * lazy + air * (1 - o) * ((s < 0 ? -1.15 : 0.45) * rise - 0.22 * (1 - rise)), z: s * (0.09 + 0.05 * walk + 0.08 * run + 0.012 * breath + air * (1 - o) * (0.35 + 0.65 * (1 - rise)) + 0.10 * idle + (d.armOut || 0)), y: s * -(0.15 + 0.15 * walk * fwd + 0.38 * run), e: -(0.24 + 0.03 * lazy * s + walk * g * mix(0.06 + 0.30 * fwd, 1.10 + 0.45 * fwd, run) + air * (0.35 + 0.45 * rise)), h: -0.16 * walk * g * Math.cos(ph * TAU - 1.1) * s * (1 - 0.5 * run), f: 0.42 + 0.18 * walk + 0.50 * run }; });
    const [Lf, Rt] = arms, ease = (p) => 0.5 - 0.5 * Math.cos(p), w0 = 1 - walk;
    if (act === 'chip') { const p = ease((t * 2.6) % TAU) ** 1.6; for (const k of arms) { k.x = -2.3 + p * 1.5; k.e = -0.6 + 0.35 * p; k.z *= -0.4; k.f = 1.2; } lean += 0.05 + p * 0.3; }
    else if (act === 'gather') { const p = ease(t * 0.9); lean += 0.7 * p * w0; Rt.x = -1.1 * p; Lf.x = -0.5 * p; Rt.e = -0.35; nod = 0.25 * p; }
    else if (act === 'fish') { Rt.x = -0.9 + 0.04 * breath; Rt.e = -0.55; Rt.f = 1.2; Lf.x = -0.8; Lf.e = -0.9; Lf.z = 0.15; Lf.f = 1.1; nod = 0.15; }
    else if (act === 'watch') { const p = sat(Math.sin(t * 0.5) * 3 + 1.2); Lf.x = -1.75 * p; Lf.e = -1.95 * p - 0.1; Lf.z = -0.35; turnH = Math.sin(t * 0.32) * 0.5; nod = -0.12; }
    else if (act === 'lantern') { Rt.x = -0.75 + 0.05 * breath; Rt.e = -0.75; Rt.f = 1.2; }
    else if (act === 'stir') { Rt.x = -0.8 + 0.13 * Math.sin(t * 2.2); Rt.z = 0.05 + 0.16 * Math.cos(t * 2.2); Rt.e = -0.7; Rt.f = 1.2; Lf.x = -0.35; Lf.e = -0.9; nod = 0.2; }
    else if (act === 'pole') { Rt.x = -0.45; Rt.e = -1.15; Rt.z = 0.30; Rt.f = 1.35; Rt.h = 0; }
    else if (act === 'carry') { for (const k of arms) { k.x = -0.55 + 0.03 * stride2 * walk; k.e = -1.15; k.z *= 0.6; k.f = 0.9; } lean -= 0.05; }
    else if (act === 'weave') { const p = Math.sin(t * 2.1); Rt.x = -1.05; Rt.e = -0.75; Rt.z = 0.28 * p; Lf.x = -1.05; Lf.e = -0.75; Lf.z = 0.28 * p; nod = 0.28; turnH = p * 0.16; }
    else if (act === 'hammer') { const p = ease((t * 4.2) % TAU) ** 2; Rt.x = -1.9 + 1.2 * p; Rt.e = -1.1 + 0.6 * p; Rt.f = 1.4; Lf.x = -0.6; Lf.e = -0.8; lean += 0.14 + 0.1 * p; nod = 0.3; }
    else if (act === 'sweep') { const p = Math.sin(t * 2.4); Rt.x = -0.7 + 0.25 * p; Lf.x = -0.9 + 0.25 * p; Rt.e = -0.7; Lf.e = -0.9; Rt.f = Lf.f = 1.3; Rt.z = -0.1; lean += 0.18; twist += 0.2 * p; nod = 0.2; }
    else if (act === 'arms') { for (const k of arms) { k.x = -0.62; k.e = -1.75; k.z *= -2.6; k.f = 0.5; } }
    else if (act === 'wave') { Rt.x = -2.4; Rt.z = 0.35 + 0.35 * Math.sin(t * 7); Rt.e = -0.45; Rt.f = 0.1; }
    if (this.talk > 0.01 && act !== 'wave' && !fight) { const k = this.talk; Lf.x += (-0.55 + 0.22 * Math.sin(t * 2.3) - Lf.x) * k; Lf.e += (-1.05 + 0.3 * Math.sin(t * 3.1) - Lf.e) * k; Lf.z += (-0.10 - 0.12 * Math.sin(t * 1.9) - Lf.z) * k; Lf.f += (0.15 - Lf.f) * k; nod += 0.05 * Math.sin(t * 3.3) * k; }
    if (R > 0.01) for (const k of arms) { const s = Math.sign(k.z) || 1; k.x = mix(k.x, -0.62 + (ride?.rein || 0), R); k.e = mix(k.e, -0.95, R); k.z = mix(k.z, -s * 0.10 + s * 0.12, R); k.f = mix(k.f, 1.25, R); }
    if (R > 0.01) { lean += (ride?.lean || 0) * R; }
    // A drawn weapon is carried low and steady while its arm keeps half its swing.
    this.armW = damp(this.armW || 0, armed && !fight && !gliding ? 1 : 0, 8, dt); if (this.armW > 0.01) { const k = this.def.right ? Lf : Rt, a = this.armW; k.x = mix(k.x, k.x * 0.45 + 0.10, a); k.e = mix(k.e, k.e * 0.55, a); k.z *= 1 + 0.6 * a; k.f = mix(k.f, 1.45, a); k.h = mix(k.h, Math.min(1.3, 0.30 - k.x - k.e - lean * 0.6), a); }
    let snap = 20 + 16 * walk; const twist0 = twist;
    if (fight) { snap = 34; const { kind, t: T } = fight, up01 = (a, z) => sstep(a, z, T), G2 = { x: -0.55, z: 0.34, e: -1.10, h: 0.2, f: 1.45, y: 0 }; Object.assign(Rt, G2); Object.assign(Lf, { x: -0.30, z: -0.46, e: -1.05, f: 0.8, y: 0, h: 0 }); const off = (a, A, c, C) => { for (const n of ['x', 'z', 'e']) Lf[n] = mix(mix(Lf[n], A[n], a), C[n], c); }; twist += 0.18;
      const cut = (wind, hit, end, A0, A1) => { const a = up01(0, wind), c = up01(wind, hit), e = up01(end, 1); for (const n of ['x', 'z', 'e', 'h', 'y']) { const s = mix(mix(G2[n], A0[n] ?? G2[n], a), A1[n] ?? G2[n], c); Rt[n] = mix(s, G2[n], e); } return [a * (1 - c), c * (1 - e)]; };
      // The free arm balances the blade: out in front as it winds up, thrown back and wide as it lands.
      if (kind === 'light1') { const [a, c] = cut(0.24, 0.46, 0.68, { x: -1.30, z: 1.30, e: -1.25, y: 0.5 }, { x: -1.05, z: -0.70, e: -0.12, y: -0.6, h: 0.3 }); off(a, { x: -1.05, z: -0.25, e: -0.75 }, c, { x: 0.70, z: -0.70, e: -0.65 }); twist += -0.75 * a + 0.90 * c; lean += 0.05 * a + 0.22 * c; }
      else if (kind === 'light2') { const [a, c] = cut(0.24, 0.46, 0.68, { x: -1.20, z: -0.80, e: -1.35, y: -0.6 }, { x: -1.20, z: 1.10, e: -0.12, y: 0.5, h: 0.2 }); off(a, { x: 0.35, z: -0.55, e: -0.9 }, c, { x: -0.35, z: -1.15, e: -0.45 }); twist += 0.75 * a - 0.80 * c; lean += 0.05 * a + 0.18 * c; }
      else if (kind === 'heavy') { const [a, c] = cut(0.46, 0.60, 0.80, { x: -2.75, z: 0.25, e: -1.15 }, { x: -0.45, z: -0.1, e: -0.15, h: 0.5 }); Object.assign(Lf, { x: Rt.x * 0.95 + 0.05, e: Rt.e, z: -0.35 - 0.1 * a, f: 1.3 }); lean += -0.22 * a + 0.52 * c; }
      else if (kind === 'thrust') { const [a, c] = cut(0.40, 0.55, 0.75, { x: 0.55, z: 0.25, e: -1.9 }, { x: -1.45, z: 0.0, e: -0.08, h: -1.35 }); off(a, { x: -1.0, z: -0.3, e: -0.7 }, c, { x: 0.75, z: -0.55, e: -0.5 }); twist += -0.5 * a + 0.6 * c; lean += 0.28 * c; }
      else if (kind === 'block') { Object.assign(Rt, { x: -1.10, z: -0.05, e: -1.20, y: -0.75, h: 0.1 }); Object.assign(Lf, { x: 0.10, z: -0.62, e: -1.40, f: 1.1 }); lean += 0.08 + (fight.jolt || 0) * -0.25; nod = 0.12; }
      else if (kind === 'hurt') { const k = Math.sin(T * Math.PI); lean -= 0.38 * k; nod = 0.25 * k; Lf.x = -0.9 * k; Lf.z = -0.5 - 0.5 * k; Rt.z += 0.5 * k; twist -= 0.35 * k; }
      else if (kind === 'roar') { const k = Math.sin(T * Math.PI); lean -= 0.35 * k; nod = -0.5 * k; Rt.z = 1.0 * k + 0.2; Lf.z = -1.0 * k - 0.2; Rt.x = Lf.x = -0.3; Rt.e = Lf.e = -0.6; } }
    if (fight && this.def.right) { const a = { ...Lf }, c = { ...Rt }; Object.assign(Lf, c, { z: -c.z, y: -c.y }); Object.assign(Rt, a, { z: -a.z, y: -a.y }); twist = 2 * twist0 - twist; }
    this.roll = fight?.kind === 'dodge' ? fight.t : 0; if (this.roll) { const k = Math.sin(this.roll * Math.PI); lean += 0.9 * k; for (const a of arms) { a.x = -1.0; a.e = -1.6; } nod = 0.7 * k; }
    const K = (n, r, x, y, z) => { const q = b[n].rotation; q.x = damp(q.x, x, r, dt); q.y = damp(q.y, y, r, dt); q.z = damp(q.z, z, r, dt); };
    arms.forEach((k, i) => { const n = i ? 'R' : 'L', s = i ? 1 : -1, up2 = this.def.sail ? 1 : 0, gx = up2 ? -2.75 : -0.35, gz = up2 ? s * 0.30 : s * 1.5; K('uarm' + n, snap, mix(k.x, gx, o), k.y * (1 - o), mix(k.z, gz, o)); K('farm' + n, snap, mix(k.e, -0.12, o), 0, 0); K('hand' + n, snap, k.h, 0, s * -0.05); const f = -s * mix(k.f, 1.3, o); if (b['tips' + n]) { K('fing' + n, 16, 0, 0, f * 0.80); K('tips' + n, 16, 0, 0, f * 0.95); } else K('fing' + n, 16, 0, 0, f * 1.05); K('thumb' + n, 16, -Math.abs(f) * 0.25 + sstep(0.7, 1.1, Math.abs(f)) * (b['tips' + n] ? 0.75 : 0.3), 0, f * (b['tips' + n] ? 0.6 : 0.35)); });
    const sp = lean * (1 - this.sit * 0.6); K('spine', 13 + 13 * walk, sp * 0.45, twist * 0.4 + side, lean0 * 0.045 - (H.rotation.z + this.carve * 0.5) * 0.5 * g - this.carve * 0.35); K('chest', 13 + 13 * walk, sp * 0.55, twist * 0.6, lean0 * 0.035 - (H.rotation.z + this.carve * 0.5) * 0.4 * g - this.carve * 0.25); b.chest.scale.set(1 + 0.006 * breath, 1, 1 + 0.018 * breath);
    // Head: looks where it is going or at whoever it is minding; steady while the body moves.
    const want = gaze || (turnH + w0 * (1 - this.fightW) * Math.sin(t * 0.37) * Math.sin(t * 0.23) * 0.7 + Math.max(-0.5, Math.min(0.5, turn * 0.35))); this.look = damp(this.look, Math.max(-1.15, Math.min(1.15, want)), 5, dt); this.nod = damp(this.nod, nod - sp * 0.85 - o * d.pitch * 0.85 - up * 0.8, 8, dt);
    const hy = this.look - (b.spine.rotation.y + b.chest.rotation.y) * 0.8; b.neck.rotation.set(this.nod * 0.4, hy * 0.4, -b.chest.rotation.z * 0.5); b.head.rotation.set(this.nod * 0.6, hy * 0.6, Math.sin(t * 0.6) * 0.025 + this.look * 0.06);
    // Eyes: small jumps of attention, and blinks that fall between them.
    const E = this.eyes; E[2] -= dt; if (E[2] < 0) { E[2] = 0.6 + 2.2 * Math.abs(Math.sin(t * 5.7)); E[0] = Math.sin(t * 13.1) * 0.16 + Math.max(-0.25, Math.min(0.25, (gaze - this.look) * 0.8)); E[1] = Math.sin(t * 17.3) * 0.07; }
    this.blinkT -= dt; if (this.blinkT < -0.16) this.blinkT = 1.8 + 3.2 * Math.abs(Math.sin(t * 2.3)); const bl = this.def.closed ? 1 : this.blinkT < 0 ? Math.sin((-this.blinkT / 0.16) * Math.PI) : 0;
    for (const n of ['L', 'R']) { const e = b['eye' + n].rotation; e.y = damp(e.y, E[0], 30, dt); e.x = damp(e.x, E[1] + (up ? -up * 0.2 : 0), 30, dt); if (this.worn) { const q = this.worn.uniforms; { q.uBlink.value = Math.min(1, bl); q.uFlash.value = this.mat.uniforms.uFlash.value; q.uTalk.value = this.talk * Math.max(0, Math.sin(t * 11.3) * Math.sin(t * 7.1) + 0.25); } } else if (this.w.H?.f.drawn) b['lid' + n].scale.y = 1 - 0.94 * bl - 0.14 * this.fightW * (1 - bl); else b['lid' + n].rotation.x = e.x * 0.6 + (bl * 0.80 + this.fightW * 0.10) * (this.def.model?.blink ?? 1); }
    b.jaw.rotation.x = this.talk * Math.max(0, Math.sin(t * 11.3) * Math.sin(t * 7.1) + 0.25) * 0.17 + (fight?.kind === 'roar' ? 0.3 : 0) + run * 0.03;

    if (this.def.hang) this.held[this.def.hang].rotation.x = 0.06 * Math.sin(t * 2.3) * (0.4 + wind) - (b.uarmR.rotation.x + b.farmR.rotation.x + b.handR.rotation.x + b.chest.rotation.x + b.spine.rotation.x);
    // Hair and skirts.
    const wd = U.uWindDir.value, fwd = wd.x * sw + wd.y * cw, sd = wd.x * cw - wd.y * sw, dr = Math.min(1, speed / 9), flap = Math.sin(t * 6.3) * 0.05 * (wind + dr * 1.5), hs = this.def.hairSwing ?? 1, fall = sat(-vy / 8) * (1 - o);
    const hx = hs * (dr * 0.7 - fwd * wind * 0.22 + fall * 0.6 + flap - lean * 0.5 - b.head.rotation.x * 0.8 + Math.sin(ph * TAU * 2) * 0.10 * walk), hz = hs * (sd * wind * 0.22 + flap * 0.7 - Math.sin(ph * TAU) * 0.10 * walk); K('hair1', 5, hx, 0, hz); K('hair2', 4, hx * 1.2 + flap, 0, hz * 1.3);
    if (this.w.hasSkirt) this.skirt(dt, knees, H, { fwd, sd, wind, dr, flap, o, dx, dz, t, seat });

    if (this.wings) this.wings.forEach((n, i) => { const s = i ? 1 : -1, f = this.def.foldScale ?? 0.32; n.visible = o > 0.03 || !this.def.hideWings; n.scale.setScalar(f + (1 - f) * o); n.rotation.set(-0.9 * (1 - o) - o * 0.05, s * 1.25 * (1 - o), s * (0.12 + 0.05 * Math.sin(t * 7)) * o - s * 1.05 * (1 - o)); });
    if (this.sail) { const f = 1 - o; this.sail.visible = o > 0.03 || !this.def.hideWings; this.sail.position.set(0, (J.nk - J.L - 0.33 * d.torso) - 0.2 * f + 0.60 * o, -0.2 * f - 0.02); this.sail.rotation.set(-1.45 * f - o * 0.42 + 0.03 * Math.sin(t * 5) * o, 0, 0.9 * f + 0.03 * Math.sin(t * 3.1) * o); this.sail.scale.set(0.24 + 0.76 * o, 0.24 + 0.76 * o, 0.2 + 0.8 * o); }
    this.at.copy(pos); this.group.position.copy(pos); this.group.rotation.set(0, yaw, 0); if (ride) this.group.position.y -= (J.L + 0.02) * sc * R; if (this.roll) { const a = this.roll * TAU, c = 0.55 * sc; this.group.rotation.order = 'YXZ'; this.group.rotation.x = sstep(0.05, 0.85, this.roll) * TAU; this.group.position.y += c * (1 - Math.cos(this.group.rotation.x)) * 0.75; this.group.position.x -= Math.sin(yaw) * Math.sin(this.group.rotation.x) * c * 0.6; this.group.position.z -= Math.cos(yaw) * Math.sin(this.group.rotation.x) * c * 0.6; }
    if (this.fallen) { this.group.rotation.order = 'YXZ'; this.group.rotation.x = -1.48 * sstep(0, 1, this.fallen); this.group.position.y += 0.10 * sstep(0.5, 1, this.fallen); }
    this.group.updateMatrixWorld(true);
    for (const r of this.ribbons) r.update(dt, t, this.gust);
    for (const r of this.drapes) r.update(dt, b, this.gust, pos.y - (ride ? 2 : 0) + (this.drop || 0), vel);
  }

  // Each skirt bone swings out far enough to clear the knee and shin on its side, then answers wind and speed.
  skirt(dt, knees, H, e) {
    const lim = 0.5 + 0.5 * this.d.limb, R = this.w.skirtR, J = this.J, y1 = J.L + 0.02, y2 = J.L - 0.40 * this.d.leg, rAt = (y, k) => { let i = 0; while (i < R.length - 2 && R[i + 1][0] > y) i++; const a = R[i], b = R[i + 1], t = sat((a[0] - y) / (a[0] - b[0] || 1)); return mix(a[1][k], b[1][k], t); };
    for (let k = 0; k < SK; k++) {
      const a = (k / SK) * TAU, ox = Math.sin(a), oz = Math.cos(a), side = Math.abs(ox), m = oz > 0 ? 1 : 2, r1 = mix(rAt(y2, m), rAt(y2, 0), side), r2 = mix(rAt(y2 - 0.3, m), rAt(y2 - 0.3, 0), side); let up = 0, lo = 0;
      for (const [kp, ap, hp] of knees) {
        const push = (p, rad, r, top) => { const along = p.x * ox + p.z * oz, lat = Math.abs(p.x * oz - p.z * ox), edge = rad * 1.7 * lim; if (lat > edge) return 0; return Math.max(0, along + Math.sqrt(edge * edge - lat * lat) * 0.90 - r) / Math.max(0.12, top - (p.y + H.position.y)); };
        const mid = { x: mix(hp.x, kp.x, 0.6), y: mix(hp.y, kp.y, 0.6), z: mix(hp.z, kp.z, 0.6) }; const at = (q) => { const y = Math.min(y1 - 0.05, q.y + H.position.y); return mix(rAt(y, m), rAt(y, 0), side) - 0.028; }, hi = { x: mix(hp.x, kp.x, 0.4), y: mix(hp.y, kp.y, 0.4), z: mix(hp.z, kp.z, 0.4) }; up = Math.max(up, Math.atan(push(kp, 0.085, Math.min(r1, at(kp)), y1)), Math.atan(push(mid, 0.095, at(mid), y1)), Math.atan(push(hi, 0.110, at(hi), y1))); lo = Math.max(lo, Math.atan(push(ap, 0.075, r2, y1)));
      }
      const w = e.wind * (e.sd * ox + e.fwd * oz), tr = -(e.dx * ox + e.dz * oz) * e.dr, free = w * 0.13 + tr * 0.42 + Math.sin(e.t * 5 + k * 1.9) * 0.035 * (e.wind + e.dr * 2) + e.o * 0.25 * (0.5 + 0.5 * Math.sin(e.t * 6 + k)), s = this.swing[k], A = Math.max(up, -0.10 + Math.max(-0.02, free * 0.7) + 0.10), B = Math.max(lo - A, free * 0.6, -0.35 * A);
      s[0] = damp(s[0], A * 1.08, A > s[0] ? 60 : 9, dt); s[1] = damp(s[1], B, B > s[1] ? 45 : 7, dt); const o = this.b['sk' + k], l = this.b['sl' + k]; o.rotation.set(0, 0, 0); o.rotation.order = 'YXZ'; o.rotation.y = a; o.rotation.x = -s[0]; l.rotation.x = -s[1];
    }
  }
}
