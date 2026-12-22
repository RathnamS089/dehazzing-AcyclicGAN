// A modelled head: skull and jaw from cross-sections, features pressed into it, separate eyes, lids, ears and brows,
// and layered locks of hair. Every face is this function with different proportions.
import { shade } from './body.js';

const lerp = (a, b, t) => a + (b - a) * t, sat = (x) => Math.min(1, Math.max(0, x)), ss = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }, G = (x, w) => Math.exp(-(x * x) / (w * w)), TAU = Math.PI * 2;
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// Rings from the collar to the crown: front height, back height, half width, front depth, back depth, squareness, rows to the next ring.
const REAL = [
  [-0.200, -0.185, 0.066, 0.036, 0.086, 2, 2], [-0.150, -0.125, 0.056, 0.030, 0.076, 2, 3], [-0.116, -0.072, 0.056, 0.050, 0.079, 2, 3], [-0.1135, -0.052, 0.061, 0.079, 0.084, 1.85, 3], [-0.098, -0.036, 0.0645, 0.0915, 0.089, 1.95, 9],
  [-0.064, -0.018, 0.0685, 0.0905, 0.096, 2.1, 9], [-0.036, 0.0, 0.0725, 0.0885, 0.100, 2.2, 7], [-0.010, 0.016, 0.0755, 0.0880, 0.103, 2.25, 8], [0.014, 0.030, 0.0765, 0.0880, 0.105, 2.25, 6], [0.036, 0.046, 0.0775, 0.0925, 0.106, 2.2, 5],
  [0.066, 0.066, 0.0765, 0.0895, 0.104, 2.1, 3], [0.092, 0.092, 0.0685, 0.0770, 0.094, 2, 3], [0.112, 0.112, 0.0520, 0.0580, 0.074, 2, 3], [0.1235, 0.1235, 0.0290, 0.0320, 0.043, 2, 2], [0.127, 0.127, 0, 0, 0, 2, 0],
];

// The same rows for a drawn face: a round crown, soft cheeks and a small pointed chin.
const DRAWN = [
  [-0.200, -0.185, 0.058, 0.034, 0.080, 2, 2], [-0.150, -0.125, 0.043, 0.026, 0.060, 2, 3], [-0.119, -0.070, 0.044, 0.046, 0.066, 2, 3], [-0.1175, -0.046, 0.043, 0.0745, 0.080, 1.75, 3], [-0.103, -0.030, 0.0515, 0.0835, 0.090, 1.80, 9],
  [-0.066, -0.014, 0.0685, 0.0865, 0.099, 1.95, 9], [-0.036, 0.0, 0.0775, 0.0865, 0.103, 2.05, 7], [-0.010, 0.016, 0.0800, 0.0855, 0.105, 2.1, 8], [0.014, 0.030, 0.0810, 0.0855, 0.107, 2.1, 6], [0.036, 0.046, 0.0810, 0.0875, 0.107, 2.1, 5],
  [0.066, 0.066, 0.0785, 0.0870, 0.105, 2.05, 3], [0.092, 0.092, 0.0700, 0.0770, 0.095, 2, 3], [0.112, 0.112, 0.0530, 0.0585, 0.075, 2, 3], [0.1235, 0.1235, 0.0295, 0.0325, 0.043, 2, 2], [0.127, 0.127, 0, 0, 0, 2, 0],
];
export function sculptHead(S, o, face) {
  const f = { width: 1, jaw: 1, chin: 0, length: 1, nose: 1, noseW: 1, bridge: 0, tip: 0, lips: 1, mouthW: 1, smile: 0.35, eye: 1, space: 1, tilt: 0, brow: 1, browTilt: 0, cheek: 1, age: 0, stubble: 0, freckles: 0, neck: face.female ? 0.90 : 1, skin: '#b98262', lip: null, iris: '#5a3b22', hair: '#3a2a22', full: 0, female: 0, drawn: true, ...face }, k = o.s, [ox, oy, oz] = o.at;
  const P = (x, y, z) => [ox + x * k, oy + (y < 0 ? y * 0.90 : y) * k * f.length, oz + z * k], lip = f.lip || shade(f.skin, 0.42, '#8a2f2a'), ex = (f.drawn ? 0.0350 : 0.0315) * f.space, ey = f.drawn ? -0.006 : 0.014, er = 0.0140 * f.eye;
  // Skin of the face at a direction and height, used by the head itself and by anything that sits on it.
  const ring = (j) => { let r = 0; const RINGS = f.drawn ? DRAWN : REAL; while (r < RINGS.length - 2 && j >= RINGS[r][6]) { j -= RINGS[r][6]; r++; } const t = RINGS[r][6] ? j / RINGS[r][6] : 0, g = (i) => RINGS[Math.max(0, Math.min(RINGS.length - 1, i))], c = (m) => { const a = g(r - 1)[m], b = g(r)[m], d = g(r + 1)[m], e = g(r + 2)[m]; return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); }; return { yF: c(0), yB: c(1), w: Math.max(0, c(2)), f: Math.max(0, c(3)), b: Math.max(0, c(4)), n: c(5) }; };
  const rows = REAL.reduce((a, r) => a + r[6], 0), cols = o.cols || 84;
  const skinAt = (a, j) => {
    const q = ring(j), sn = Math.sin(a), cs = Math.cos(a), e = 2 / q.n, low = ss(-0.03, -0.10, q.yF) * ss(-0.18, -0.12, q.yF), neck = ss(-0.112, -0.135, q.yF);
    let w = q.w * f.width * lerp(1, f.jaw, low) * lerp(1, f.neck, neck) * (1 + f.full * 0.06 * ss(0.02, -0.05, q.yF)), x = Math.sign(sn) * Math.abs(sn) ** e * w, z = Math.sign(cs) * Math.abs(cs) ** e * (cs > 0 ? q.f * lerp(1, f.neck, neck) : q.b), y = lerp(q.yB, q.yF, ((cs + 1) / 2) ** (f.drawn ? lerp(0.8, f.female ? 2.1 : 1.35, low) : 0.8));
    const fr = ss(0.0, 0.045, z) * (1 - neck), ax = Math.abs(x); let dz = 0, dn = 0, dy = 0;
    if (f.drawn) { // hardly a nose, a hint of brow and cheek; eyes and mouth are drawn on
      const man = f.female ? 0 : 1; dz += (0.0085 + 0.0045 * man) * f.nose * G(x, 0.0050 + 0.0016 * man) * G(y + 0.036, 0.0085) + 0.0030 * (1 + man) * G(x, 0.006) * G(y + 0.016, 0.018); dz -= 0.0028 * G(ax - ex, 0.020) * G(y - ey, 0.014); dn += 0.0022 * G(ax - 0.050, 0.02) * G(y + 0.038, 0.018) * (1 + f.full); dn += 0.0035 * man * f.jaw * G(ax - 0.045, 0.018) * G(y + 0.078, 0.014); dz += 0.0022 * G(x, 0.014) * G(y + 0.100, 0.010);
      z += dz * fr; const l = Math.hypot(x, z) || 1; x += (x / l) * dn * fr; z += (z / l) * dn * fr; let c = shade(f.skin, 1); c = shade(c, 0.30 * fr * G(ax - 0.046, 0.013) * G(y + 0.034, 0.010) * (man ? 0.5 : 1), '#d8604e'); if (f.stubble) c = shade(c, f.stubble * 0.28 * ss(-0.045, -0.062, y + ax * 0.2) * (1 - neck) * fr, f.hair); return { p: [x, y, z], c, neck };
    }
    // Nose: bridge, tip, wings, then a clean step under it.
    const ny = sat((0.022 - y) / 0.056), prof = (0.0025 + f.bridge * 0.003 * G(ny - 0.45, 0.22) + 0.0215 * ny ** 1.25 * f.nose) * ss(0.040, 0.012, y) * ss(-0.0445, -0.0375, y);
    dz += prof * G(x, (0.0072 + 0.0052 * ny ** 2) * f.noseW) + 0.0045 * f.nose * G(x, 0.0085 * f.noseW) * G(y + 0.031 - f.tip * 0.004, 0.0065); dz += 0.0062 * G(ax - 0.0115 * f.noseW, 0.0048) * G(y + 0.0355, 0.0055); dz -= 0.0045 * G(ax - 0.0062 * f.noseW, 0.0026) * G(y + 0.0415, 0.0024); dz -= 0.0022 * G(ax - 0.020, 0.005) * G(y + 0.037, 0.010);
    // Sockets, brow, cheekbones, temples.
    dz -= 0.0135 * G(ax - ex, 0.0168) * G(y - ey + 0.0005, 0.0108); dz -= 0.0045 * G(ax - 0.0125, 0.006) * G(y - ey - 0.001, 0.010); dz += 0.0042 * f.brow * G(ax - 0.026, 0.021) * G(y - 0.0345, 0.0075); dz -= 0.002 * G(x, 0.010) * G(y - 0.034, 0.008);
    dn += 0.0042 * f.cheek * G(ax - 0.050, 0.017) * G(y + 0.012, 0.014); dn -= 0.0045 * (f.cheek - 0.35 - f.full) * G(ax - 0.050, 0.018) * G(y + 0.054, 0.018); dn += 0.006 * f.full * G(ax - 0.042, 0.022) * G(y + 0.046, 0.022); dn -= 0.0025 * G(ax - 0.068, 0.014) * G(y - 0.045, 0.02);
    // Mouth: two lips meeting in a fine line that lifts at the corners.
    const my = -0.0635 + f.smile * 9 * x * x, mw = 0.0245 * f.mouthW, ml = sat(1 - (ax / mw) ** 2.2), cup = 0.0016 * G(ax - 0.006, 0.004) - 0.0012 * G(x, 0.003), up = my + 0.0052 * f.lips * ml, dnl = my - 0.0064 * f.lips * ml;
    dz += 0.0035 * G(y - my, 0.017) * G(x, 0.030); dz += 0.0043 * f.lips * ml * G(y - (my + 0.0034), 0.0036) + 0.0052 * f.lips * ml * G(y - (my - 0.0046), 0.0044); dz -= 0.0050 * G(y - my, 0.0012) * ss(1.12, 0.9, ax / mw); dz -= 0.0022 * G(ax - mw - 0.002, 0.004) * G(y - my, 0.006);
    dz -= 0.0014 * G(x, 0.0034) * ss(-0.056, -0.050, y) * ss(-0.040, -0.046, y); dz -= 0.0030 * G(x, 0.018) * G(y + 0.0785, 0.0055); dz += (0.0045 + f.chin * 0.004) * G(x, 0.0165) * G(y + 0.097, 0.010);
    if (f.age) { dz -= 0.0016 * f.age * G(ax - (0.021 + 0.30 * sat(-0.034 - y)), 0.0026) * ss(-0.062, -0.050, y) * ss(-0.032, -0.040, y); dz -= 0.0009 * f.age * (G(y - 0.058, 0.0014) + G(y - 0.068, 0.0014)) * ss(0.046, 0.02, ax); dz -= 0.0016 * f.age * G(ax - ex, 0.013) * G(y + 0.0055, 0.0028); }
    z += dz * fr; const l = Math.hypot(x, z) || 1; x += (x / l) * dn * fr; z += (z / l) * dn * fr; if (!f.female && neck > 0) z += 0.007 * G(x, 0.009) * G(y + 0.137, 0.010) * (1 - ss(0, -0.01, z));
    // Colour: flushed cheeks, nose and ears, cooler sockets, lips, stubble, freckles.
    let c = shade(f.skin, 1); const flush = 0.20 * fr * (G(ax - 0.044, 0.018) * G(y + 0.024, 0.016) + 0.8 * G(x, 0.012) * G(y + 0.030, 0.010)); c = shade(c, flush, '#c2452f'); c = shade(c, 0.26 * fr * G(ax - ex, 0.018) * G(y - ey, 0.012), '#5a3038');
    if (f.stubble) c = shade(c, f.stubble * 0.55 * ss(0.03, -0.005, z < 0.01 ? 0.03 : 0) * ss(-0.028, -0.050, y + ax * 0.25) * ss(-0.150, -0.118, y) * (0.75 + 0.5 * hash(Math.round(x * 900), Math.round(y * 900))), f.hair);
    if (f.freckles && fr > 0.5 && y < 0.02 && y > -0.045 && hash(Math.round(x * 420), Math.round(y * 420)) > 0.80) c = shade(c, f.freckles * 0.4, '#7a3a1c');
    const inLip = fr * ss(0, 0.12, ml) * (y > my ? ss(up + cup + 0.0007, up + cup - 0.0007, y) : ss(dnl - 0.0007, dnl + 0.0007, y)); c = shade(c, 0.85 * inLip, lip); c = shade(c, 0.8 * fr * G(y - my, 0.0011) * ss(1.06, 0.92, ax / mw), '#2a100e'); c = shade(c, 0.75 * fr * G(ax - 0.0062 * f.noseW, 0.0026) * G(y + 0.0415, 0.0022), '#2a100e');
    return { p: [x, y, z], c, neck };
  };
  const warp = (u) => u * TAU - 0.56 * Math.sin(u * TAU);
  const n0 = S.n.length, p0 = S.p.length;
  S.grid(cols, f.worn ? 5 : rows, (i, j) => { const u = i / cols, q = skinAt(warp(u), j), y = q.p[1], n = ss(-0.10, -0.165, y); const jw = f.drawn ? 0.55 * ss(-0.060, -0.090, y) * ss(-0.005, 0.03, q.p[2]) * (1 - n) * ss(-0.135, -0.11, y) : ss(-0.0632, -0.0675, y) * ss(-0.005, 0.03, q.p[2]) * (1 - n) * ss(-0.135, -0.11, y); return { p: P(...q.p), c: q.c, w: { head: (1 - n) * (1 - jw), jaw: jw, neck: n * (1 - ss(-0.16, -0.2, y) * 0.6), chest: n * ss(-0.16, -0.2, y) * 0.6 }, u: [u * 0.5, y] }; }, { fab: 'skin' });
  if (f.drawn) for (let q = n0, i = p0; q < S.n.length; q += 3, i += 3) { // light falls on a face as on a smooth egg, so no feature throws a stray shadow
    const x = (S.p[i] - ox) / k, y = (S.p[i + 1] - oy) / k, z = (S.p[i + 2] - oz) / k, m = 0.86 * ss(-0.125, -0.095, y) * ss(-0.02, 0.03, z); if (!m) continue; const d = [x / 0.082, (y + 0.01) / 0.20, (z + 0.02) / 0.100], l = Math.hypot(...d) || 1, v = d.map((e, c) => lerp(S.n[q + c], e / l, m)), L = Math.hypot(...v) || 1; for (let c = 0; c < 3; c++) S.n[q + c] = v[c] / L;
  }
  // Nearest surface point in front for things placed on the face.
  const onFace = (x, y, lift = 0) => { let best = null, bd = 9; for (let j = 14; j < rows; j++) { let lo = 0, hi = Math.PI * 0.5; for (let n = 0; n < 9; n++) { const m = (lo + hi) / 2; if (skinAt(m, j).p[0] < Math.abs(x)) lo = m; else hi = m; } const q = skinAt(lo, j).p, d = Math.abs(q[1] - y); if (d < bd) { bd = d; best = q; } } return [Math.sign(x || 1) * best[0], best[1], best[2] + lift]; };

  if (f.worn) { for (const n of ['L', 'R']) o.eyes[n] = P(n === 'L' ? -ex : ex, ey, 0.07); }
  else if (f.drawn) {
    const old = f.age || 0, hw = 0.0242 * f.eye ** 0.5, hh = (f.female ? 0.0262 : 0.0178) * f.eye * (1 - 0.28 * old), lift = 0.0016, dark = shade(f.browColor || f.hair, 0.55, '#3a2222'), flat = (cx, cy, w, h, n, m, bow, s) => { const g = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1, v = (j / m) * 2 - 1, x = cx + u * w, y = cy + v * h + bow(u); g.push([s * x, y, onFace(Math.abs(x), y)[2] + lift]); } return g; };
    const patch = (g, n, m, fab, color, w, s, u0 = 0) => S.grid(n, m, (i, j) => ({ p: P(...g[j * (n + 1) + i]), c: color, w, u: [(i / n) * 2 - 1 + u0, (j / m) * 2 - 1] }), { closed: false, fab, flip: s < 0 });
    for (const s of [-1, 1]) {
      const side = s < 0 ? 'L' : 'R', at = onFace(ex, ey - hh * 0.45, 0); o.eyes[side] = P(s * ex, ey - hh * 0.45, at[2]);
      patch(flat(ex, ey, hw, hh, 8, 6, (u) => f.tilt * 0.004 * u, s), 8, 6, 'drawneye', f.iris, 'lid' + side, s, s > 0 ? 10 : 0);
      const by = ey + hh + (f.female ? 0.0105 : 0.0090); patch(flat(ex + 0.001, by, 0.0185, (f.female ? 0.0017 : 0.0030) * f.brow ** 0.5, 8, 2, (u) => 0.0030 * (1 - u * u) + (0.0006 + f.browTilt * 0.004) * u, s), 8, 2, 'stroke', dark, 'head', s);
      if (old) patch(flat(0.030, -0.052, 0.012, 0.0011, 6, 2, (u) => -0.010 * u, s), 6, 2, 'stroke', shade(f.skin, 0.45, '#7a4238'), 'head', s);
    }
    const lineC = shade(f.skin, 0.88, '#4a1a1e'); patch(flat(0, -0.0735, 0.0135 * f.mouthW, 0.0015, 8, 2, (u) => (0.0024 * f.smile - 0.0004) * u * u, 1), 8, 2, 'stroke', lineC, 'jaw', 1); patch(flat(0, -0.0815, 0.0050, 0.0008, 4, 2, () => 0, 1), 4, 2, 'stroke', shade(f.skin, 0.30, '#a04a40'), 'jaw', 1); patch(flat(0.0015, -0.0445, 0.0036, 0.0009, 4, 2, (u) => 0.0008 * u * u, 1), 4, 2, 'stroke', shade(f.skin, 0.62, '#8a3a34'), 'head', 1);
    if (f.freckles) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) patch(flat(0.036 + 0.0055 * i, -0.033 - 0.004 * (i % 2), 0.0011, 0.0010, 2, 2, () => 0, s), 2, 2, 'stroke', shade(f.skin, 0.35, '#a0522e'), 'head', s);
  }
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R', cx = s * ex, base = 0.0720 + 0.0010 * f.brow - er * 0.30, C = [cx, ey, base]; if (!f.drawn) o.eyes[side] = P(...C);
    if (!f.drawn) {
    S.blob(P(...C), er * k, 'eye' + side, { fab: 'eye', color: f.iris, seg: 18 });
    // Lids are shells around the eyeball; the upper pair is hinged for blinking.
    const lid = (from, to, bone, r, fat) => S.grid(16, 7, (i, j) => { const u = (i / 16) * 2 - 1, az = u * 1.40, t = j / 7, edge = t > 0.86, shape = 1 - 0.80 * Math.abs(u) ** 2.6 + 0.10 * u * s * -1, el = lerp(from, lerp(0.02 + f.tilt * 0.12 * u * s, to, shape), t), rr = r * (1 + (1 - t) * 0.10 + (edge ? fat : 0)), y = Math.sin(el) * rr, h = Math.cos(el) * rr; return { p: P(cx + Math.sin(az) * h * 1.06, ey + y, C[2] + Math.cos(az) * h), c: t > 0.99 && from > 0 ? '#1c1210' : shade(f.skin, from > 0 ? 0.86 : 0.93, null), w: bone, u: [u * 0.01, t * 0.01], f: 'skin' }; }, { closed: false, flip: from > 0 });
    lid(1.45, f.female ? 0.27 : 0.17, 'lid' + side, er * 1.075, 0.055); lid(-1.35, -0.30, 'head', er * 1.05, 0.04);
    if (f.female) S.lock([[cx + s * er * 0.55, ey + er * 0.62, C[2] + er * 0.86], [cx + s * er * 1.0, ey + er * 0.55, C[2] + er * 0.66], [cx + s * er * 1.34, ey + er * 0.62, C[2] + er * 0.52]].map((q) => P(...q)), 0.0011 * k, 'lid' + side, { color: '#1c1210', out: [0, 1, 0.2] });
    // Brows: short hairs laid along the ridge.
    for (let n = 0; n < 13; n++) { const t = n / 12, x = lerp(0.0115, 0.0475, t) * f.space, y = 0.0325 + 0.0045 * Math.sin(t * 2.5) - f.browTilt * 0.008 * (0.5 - t) - 0.004 * t * t + (n % 3) * 0.0008, a = onFace(s * x, y, 0.0012), b = onFace(s * (x + 0.0085), y + 0.0016 * (1 - 2 * t), 0.0016); S.lock([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.0012, (a[2] + b[2]) / 2 + 0.0012], b].map((q) => P(...q)), 0.0024 * f.brow ** 0.6 * (1 - 0.45 * t) * k, 'head', { color: f.browColor || f.hair, seg: 2, sub: 2, curl: 0.2 }); }
    }
    if (f.ears === false || f.worn) continue;
    // Ear: a rim, a bowl and a lobe.
    const E = (u, v, d) => P(s * (0.0735 * f.width + d * 0.75 + (u < 0 ? -u * 0.35 : 0)), 0.002 + v, -0.012 + u);
    S.grid(12, 5, (i, j) => { const a = (i / 12) * TAU, t = j / 5, R = [0, 0.45, 0.75, 0.95, 1.04, 0.92][j], D = [0.0015, 0.0015, 0.006, 0.0125, 0.0105, -0.002][j], u = Math.sin(a) * 0.0165 * R * (1 + 0.15 * Math.cos(a)), v = Math.cos(a) * 0.031 * R; return { p: E(u - v * 0.18, v, D + 0.004 * (u < 0 ? 1 : 0.2) * R), c: shade(f.skin, t < 0.35 ? 0.34 : 0.13, t < 0.35 ? '#5a2820' : '#b8402c'), w: 'head', u: [a * 0.01, t * 0.02] }; }, { fab: 'skin', flip: s > 0 });
  }
  return { f, P, skinAt, onFace, rows, k, ring, scalp: (a, h, lift = 0) => { /* a: turn from the front, h: 0 nape..1 crown */ const top = rows, j = lerp(17, top, h); const q = skinAt(a, Math.min(top - 0.01, j)).p, l = Math.hypot(q[0], q[1] - 0.01, q[2]) || 1; return [q[0] + (q[0] / l) * lift, q[1] + ((q[1] - 0.01) / l) * lift, q[2] + (q[2] / l) * lift]; } };
}

/* Hair. A cap follows the scalp above a hairline, then locks are laid over it.
   line(a) is the height of the hairline at angle a from the front; flow(p, a, h) gives the direction hair falls from a point. */
export function hairCap(S, H, color, line, thick = 0.006) {
  const { P, skinAt, rows } = H, cols = 48;
  S.grid(cols, 26, (i, j) => { const a = (i / cols) * TAU, y0 = line(a), t = j / 26; let lo = 8, hi = rows; for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if (skinAt(a, m).p[1] < y0) lo = m; else hi = m; } const q = skinAt(a, lerp(lo, rows, t)).p, l = Math.hypot(q[0], q[1] - 0.02, q[2]) || 1, r = j === 0 ? -0.001 : thick * (0.8 + 0.35 * Math.sin(a * 13 + t * 4) * (1 - t)) * ss(0, 0.16, t); return { p: P(q[0] + (q[0] / l) * r, q[1] + ((q[1] - 0.02) / l) * r, q[2] + (q[2] / l) * r), c: shade(color, 0.7 + 0.25 * t), w: 'head', u: [a * 0.09, t * 0.2] }; }, { fab: 'hair' });
}
export function locks(S, H, opts) { return laid(S, H, H.f.drawn ? { ...opts, n: Math.max(5, Math.round((opts.n || 40) * 0.44)), width: Math.min((opts.width || 0.016) * 1.95, (opts.len || 0.1) * 0.24), lift: (opts.lift ?? 0.008) + 0.002 } : opts); }
function laid(S, H, { color, n = 40, from = [-Math.PI, Math.PI], h = [0.2, 0.9], len = 0.1, width = 0.016, flow, lift = 0.008, jitter = 0.4, bones, sway = 0, steps = 4, curl = 0.35, vary = 0.3, wave = 0, seed = 1, colors, root }) {
  const least = root || ((a) => { const c = Math.cos(a); return c > 0 ? lerp(0.006, 0.076, c ** 1.3) : lerp(0.006, -0.045, (-c) ** 1.2); });
  for (let i = 0; i < n; i++) {
    const r = (m) => hash(i * 1.37 + seed, m), a = lerp(from[0], from[1], (i + 0.5 + (r(1) - 0.5) * jitter) / n), h0 = lerp(h[0], h[1], r(2)); let hh = h0, p = H.scalp(a, hh, lift); while (hh < 1 && p[1] < least(a)) { hh += 0.02; p = H.scalp(a, hh, lift); } const pts = [[...p]], L = len * (1 - vary * r(3)), st = L / steps; let q = [...p];
    for (let m = 1; m <= steps; m++) { const d = flow(q, a, hh, m / steps, r(4), r(5)), l = Math.hypot(...d) || 1; q = q.map((v, c) => v + (d[c] / l) * st); if (wave) { q[0] += Math.cos(a) * wave * Math.sin(m * 2.1 + r(6) * 6); q[2] -= Math.sin(a) * wave * Math.sin(m * 2.1 + r(6) * 6); }
      // keep it outside the skull
      const c = [0, 0.012, -0.008], e = [q[0] / 0.083, (q[1] - c[1]) / 0.120, (q[2] - c[2]) / 0.104], s = Math.hypot(...e); if (s < 1) { q[0] /= s; q[1] = c[1] + (q[1] - c[1]) / s; q[2] = c[2] + (q[2] - c[2]) / s; } pts.push([...q]); }
    const col = colors ? colors[Math.floor(r(7) * colors.length)] : color;
    S.lock(pts.map((v) => H.P(...v)), width * (0.8 + 0.5 * r(8)) * H.k, bones || 'head', { color: shade(col, H.f.drawn ? 0.93 + 0.14 * r(9) : 0.82 + 0.36 * r(9)), out: [Math.sin(a), 0.5, Math.cos(a)], sway, curl, sub: 2 });
  }
}
export { hash, lerp, ss, sat, G };
