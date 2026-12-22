// Procedural island, about three kilometres across: height, normals, roads and ground cover, baked once into textures.
import * as THREE from 'three';

export const N = 2048;
export const TEXEL = 1.6;
export const SIZE = N * TEXEL;
const HALF = SIZE / 2;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Value noise with quintic fade over a hashed lattice.
const LUT = new Float32Array(65536);
{ const r = rng(90210); for (let i = 0; i < 65536; i++) LUT[i] = r() * 2 - 1; }
const lat = (x, y) => LUT[(Math.imul(x, 374761) ^ Math.imul(y, 668265)) >>> 3 & 65535];
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = lat(xi, yi), b = lat(xi + 1, yi), c = lat(xi, yi + 1), d = lat(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, o) { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); const nx = 1.6 * x - 1.2 * y + 7.3; y = 1.2 * x + 1.6 * y - 3.1; x = nx; a *= 0.5; } return s; }

export const riverX = (z) => 60 * Math.sin(z / 170) + 34 * Math.sin(z / 71 + 1) + 40;
const bell = (d, w) => Math.exp(-((d / w) ** 2));
const riverW = (z) => 7.5 + 66 * bell(z - 150, 66) + 85 * bell(z + 1075, 85) + 26 * bell(z - 1150, 120);
const FORD_Z = -70;

/* Places. R is the radius kept clear of wild trees; lines on the map use the names. */
export const PLACES = {
  tarrow: { name: 'Tarrow', kind: 'town', x: -700, z: -110, R: 135, note: 'weavers of the chalk terraces' },
  overwend: { name: 'Overwend', kind: 'town', x: riverX(-560), z: -560, R: 120, note: 'mills and a street across the water' },
  sedgeholt: { name: 'Sedgeholt', kind: 'town', x: 820, z: 330, R: 125, note: 'reed-cutters, eelers and lamplight' },
  tollen: { name: 'Tollen', kind: 'town', x: 470, z: -840, R: 125, note: 'bell-founders under the broken aqueduct' },
  harrow: { name: 'Harrowmarch', kind: 'town', x: -720, z: -715, R: 112, note: 'where the road-guild keeps its fire' },
  light: { name: 'Lastlight', kind: 'town', x: 1284, z: -272, R: 92, note: 'the lamp before the sea' },
  minster: { name: 'The Quiet Minster', kind: 'ruin', x: -735, z: 735, R: 85, note: 'where nobody rings anything' },
  toll: { name: 'Crookgate', kind: 'ruin', x: 602, z: -372, R: 34, note: 'a fallen gatehouse' },
  stair: { name: 'Lanternless Tower', kind: 'ruin', x: -1130, z: 190, R: 34, note: 'its keeper left in the night' },
  ring: { name: 'The Nine Askers', kind: 'ruin', x: 470, z: 640, R: 34, note: 'stones that lean to listen' },
  thorn: { name: 'Thornwatch', kind: 'ruin', x: -528, z: 830, R: 44, note: 'the fort that changed sides' },
  king: { name: 'The Kneeling King', kind: 'ruin', x: 1040, z: 670, R: 38, note: 'he has not got up yet' },
  barrow: { name: 'Barrow of Nine Doors', kind: 'ruin', x: 390, z: 1155, R: 34, note: 'eight of them are lies' },
  steps: { name: 'The Giant’s Stair', kind: 'ruin', x: -1020, z: -462, R: 30, note: 'it goes up; that is all it does' },
  abbey: { name: 'Sallow Abbey', kind: 'ruin', x: 800, z: -738, R: 38, note: 'the choir left, the song did not' },
  keep: { name: 'The Sea Keep', kind: 'ruin', x: 1531, z: -325, R: 62, note: 'one window, one lamp' },
  averley: { name: 'Sunken Averley', kind: 'ruin', x: riverX(150), z: 150, R: 62, note: 'the lake keeps its bells' },
  carry: { name: 'The Long Carry', kind: 'ruin', x: 40, z: 427, R: 34, note: 'it took a lake across the valley' },
  whorl: { name: 'Whorl Hill', kind: 'ruin', x: 392, z: 268, R: 26, note: 'cut fresh every spring, nobody says why' },
  brow: { name: 'Morrow Brow', kind: 'ruin', x: -141, z: 60, R: 17, note: 'first to see the sun' },
  green: { name: 'Fallow Green', kind: 'camp', x: -58, z: 44, R: 24, note: 'where the walk begins' },
};
export const LAVENDER = [[-86, 128, 24, 17, 0.5], [-262, 74, 26, 20, -0.4], [104, 74, 26, 18, 0.9], [-520, -62, 30, 24, 0.2]]; // centre, half width, half depth, turn
export const GLADE = { x: -392, z: -846, R: 15 }; // on no map
const P = PLACES, TERRACE = 5.4;

function rawHeight(x, z) {
  let h = 25 + fbm(x / 250, z / 250, 3) * 34 + fbm(x / 70 + 9, z / 70, 3) * 6.5;
  // Long parallel folds, like combed hills.
  h += 6 * Math.sin((x * 0.55 + z * 0.8) / 62 + 2.2 * fbm(x / 210, z / 210, 2));
  h += 38 * Math.exp(-((x + 335) ** 2 + (z + 170) ** 2) / 15500);
  h += 20 * Math.exp(-((x - 330) ** 2 + (z - 60) ** 2) / 21000);
  const r = Math.hypot(x, z), out = smooth(560, 900, r);
  // Beyond the home downs: bigger, slower country, with a range across the north and a moor in the south-west.
  if (out > 0) {
    h += out * (14 + 40 * fbm(x / 520 + 5, z / 520 - 3, 2));
    const north = smooth(-880, -1290, z + 90 * Math.sin(x / 260)); if (north > 0) { const q = 1 - Math.abs(vnoise(x / 230 + 2, z / 300)) * 1.5, k = 1 - Math.abs(vnoise(x / 92, z / 105 + 7)) * 1.6; h += north * (58 + 105 * Math.max(0, q) + 34 * Math.max(0, k) + 34 * fbm(x / 58, z / 58 + 20, 4)); }
    const moor = bell(Math.hypot(x + 800, z - 790), 390); h += moor * (34 + 26 * Math.max(0, vnoise(x / 60, z / 60)) ** 2);
    h += 46 * bell(Math.hypot(x + 1010, z + 160), 260) + 30 * bell(Math.hypot(x - 900, z + 480), 240);
  }
  h += 76 * Math.exp(-((x - 392) ** 2 + (z - 268) ** 2) / 9800); // Whorl Hill
  h += 21 * Math.exp(-((x + 158) ** 2 + (z - 60) ** 2) / 3400); // Morrow Brow
  // Inland chalk scarp facing the valley.
  const line = -150 + 46 * Math.sin(z / 128 + 0.6) + 34 * fbm(z / 55, 4.2, 3);
  const along = smooth(-330, -230, z) * (1 - smooth(190, 300, z));
  h += along * mix(16, 33, smooth(-0.4, 0.4, vnoise(z / 95, 8))) * smooth(-5, 5.5, line - x) * (1 - 0.55 * smooth(60, 260, line - x));
  // The fen: a wide basin barely above the water, broken into pools.
  const fen = smooth(410, 225, Math.hypot((x - 850) * 0.92, z - 340) + 60 * vnoise(x / 130, z / 130));
  if (fen > 0) h = mix(h, 0.75 + 1.5 * vnoise(x / 21, z / 21) + 1.0 * vnoise(x / 60 + 4, z / 60), fen);
  // River valley, kept at sea level so one water surface serves river, lakes, fen and sea.
  if (z > -1220) {
    const d = Math.abs(x - riverX(z)) + fbm(x / 26, z / 26, 2) * 5 + 200 * smooth(-1130, -1220, z), w = riverW(z);
    h = mix(2.2, h, smooth(w + 12, w + 165, d));
    let bed = -3.4; bed = mix(bed, -0.28, bell(z - FORD_Z, 9));
    h = mix(bed, h, smooth(w - 5, w + 9, d));
  }
  // Coast: chalk cliffs on some stretches, long beaches on others.
  const ax = x / (r + 1e-3), az = z / (r + 1e-3);
  const e = 1420 + 170 * fbm(ax * 1.7 + 3, az * 1.7, 3) + 14 * vnoise(x / 34, z / 34) - r;
  if (e < 260) {
    const cliff = smooth(-0.12, 0.16, vnoise(ax * 2.3 + 11, az * 2.3 + 5) - az * 0.25 + (x < -900 ? 0.4 : 0));
    const beach = smooth(-10, 230, e) * h + Math.min(2, e * 0.06), bluff = mix(-9, h + 5, smooth(-3, 8, e));
    h = mix(beach, bluff, cliff);
  }
  h = town(x, z, h);
  return e < 0 ? Math.max(-14, Math.min(h, h - smooth(0, 90, -e) * 12)) : h;
}
// Ground shaped by the people who live on it.
function town(x, z, h) {
  let q = Math.hypot(x - P.tarrow.x, z - P.tarrow.z); if (q < 210) { // terraces facing east, with a ramped street down the middle
    const u = (P.tarrow.x + 95 - x) * 0.205 + 1.6 * Math.sin(z / 37), f = u / TERRACE - Math.floor(u / TERRACE), step = TERRACE * (Math.floor(u / TERRACE) + smooth(0.80, 0.97, f)), ramp = TERRACE * (u / TERRACE - 0.02), street = smooth(9, 5.5, Math.abs(z - P.tarrow.z)); h = mix(34 + mix(step, ramp, street), h, smooth(112, 200, q)); }
  q = Math.hypot(x - P.overwend.x, (z - P.overwend.z) * 0.85); if (q < 200) { const d = Math.abs(x - riverX(z)); h = mix(mix(-2.6, 4.2, smooth(12.5, 14.5, d)), h, smooth(105, 190, q)); }
  q = Math.hypot(x - P.sedgeholt.x, z - P.sedgeholt.z); if (q < 175) h = mix(-0.75 + 1.9 * smooth(0.18, 0.55, vnoise(x / 24 + 9, z / 24)), h, smooth(95, 170, q));
  for (const [k, y, a, b] of [['tollen', 38, 105, 210], ['minster', 62, 62, 125], ['toll', 30, 22, 60], ['stair', 58, 18, 60], ['ring', 44, 46, 150], ['harrow', 46, 78, 165], ['light', 10, 52, 118], ['thorn', 67, 36, 80], ['king', 42.5, 30, 70], ['barrow', 28, 34, 80], ['steps', 80, 22, 55], ['abbey', 30.5, 36, 85]]) { q = Math.hypot(x - P[k].x, z - P[k].z); if (q < b) h = mix(y + 0.5 * vnoise(x / 19, z / 19), h, smooth(a, b, q)); }
  q = Math.hypot(x - P.barrow.x, z - P.barrow.z); if (q < 30) h += 8 * smooth(19.5, 2, q); // the mound
  return h;
}

// Chalk whorls cut into the turf: centre, radius, spacing of the line, direction of turn.
export const WHORLS = [[352, 250, 40, 11, 1], [338, 318, 17, 7, -1], [372, 190, 19, 7, -1]];
const whorl = (x, z) => { let m = 0; for (const [a, b, R, p, s] of WHORLS) { const dx = x - a, dz = (z - b), d = Math.hypot(dx, dz); if (d > R + 3) continue; const q = d / p - s * Math.atan2(dz, dx) / (2 * Math.PI), e = Math.abs(q - Math.floor(q) - 0.5) * p; m = Math.max(m, smooth(p * 0.27, p * 0.17, e) * smooth(R + 2, R - 1, d)); } return m; };
export const HARPS = [
  { x: -330, z: -172, s: 1.75, yaw: 0.9 }, { x: -108, z: 142, s: 1.0, yaw: -0.5 }, { x: 128, z: -36, s: 1.15, yaw: 0.35 },
  { x: 322, z: 66, s: 1.35, yaw: 1.5 }, { x: 60, z: 385, s: 1.0, yaw: 2.4 }, { x: -210, z: 18, s: 0.9, yaw: 0.1 },
  { x: -470, z: 330, s: 1.3, yaw: 1.1 }, { x: 905, z: -470, s: 1.9, yaw: -0.7 }, { x: -330, z: -900, s: 1.5, yaw: 0.2 },
];
const ov = P.overwend, ford = [riverX(FORD_Z), FORD_Z];
export const ROADS = [
  [[-590, -112], [-470, -196], [-400, -150], [-330, -158], [-262, -150], [-236, -262], [-150, -345], [-72, -250], [-46, -130], ford, [96, -48], [128, -24], [176, 20], [238, 78], [312, 78], [292, 158], [206, 220], [170, 310], [72, 372]],
  [[-150, -345], [-120, -450], [ov.x - 60, ov.z], [ov.x - 14, ov.z], [ov.x + 14, ov.z], [ov.x + 60, ov.z], [190, -620], [300, -745], [380, -828], [470, -840]],
  [[312, 78], [420, 112], [560, 190], [660, 262], [716, 330]],
  [[470, -840], [566, -752], [628, -560], [602, -372], [560, -230], [470, -60], [420, 112]],
  [[-700, -110], [-790, -110], [-838, -20], [-842, 160], [-800, 330], [-770, 520], [-735, 665]],
  [[-735, 665], [-610, 560], [-470, 372], [-300, 330], [-190, 250], [-96, 176], [-58, 60], [-46, -130]],
  [[72, 372], [230, 520], [400, 628], [470, 616], [600, 560], [700, 450], [760, 410]],
  [[-842, 160], [-960, 176], [-1108, 190]],
  [[-700, -110], [-590, -112]],
  [[-700, -110], [-752, -230], [-790, -400], [-756, -560], [-722, -640], [-720, -700]],
  [[-720, -700], [-600, -716], [-430, -690], [-260, -640], [-90, -590], [ov.x - 60, ov.z]],
  [[602, -372], [730, -408], [885, -418], [1040, -352], [1170, -292], [1284, -272]],
  [[470, -840], [600, -800], [700, -752], [768, -742]],
  [[-735, 665], [-660, 760], [-580, 822]],
  [[760, 410], [880, 520], [980, 640]],
  [[-166, 74], [-176, 90], [-196, 130], [-206, 190], [-190, 250]],
];

export const heights = new Float32Array(N * N);
const mask = new Uint8Array(N * N * 4);
const packed = new Float32Array(N * N * 4);
const land = new Uint8Array(N * N * 4); // R exposure to wind (0 hollow, 0.5 level, 1 ridge), G dryness
const at = (i, j) => heights[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];

export const TILE = 8;
export const TILES = Math.floor(SIZE / TILE);
export const tileGrass = new Uint8Array(TILES * TILES);
export const tileY = new Float32Array(TILES * TILES);

const near = (list, x, z, d) => { for (const p of list) if (Math.abs(p.x - x) < d && Math.abs(p.z - z) < d) return true; return false; };
export const woodAt = (x, z) => { // 0..1 how wooded, and which kind: 0 windswept, 1 round broadleaf, 2 conifer, 3 birch and willow
  const n = vnoise(x / 95 + 31, z / 95) * 0.30 + vnoise(x / 31, z / 31 + 9) * 0.14, c = Math.max(bell(Math.hypot(x + 450, z + 700), 235), 0.95 * bell(Math.hypot(x - 180, z + 1010), 160), smooth(-930, -1100, z) * 0.75, bell(Math.hypot(x - 760, z + 620), 150)), b = Math.max(bell(Math.hypot(x - 190, z - 760), 215), bell(Math.hypot(x + 430, z - 600), 150), bell(Math.hypot(x - 330, z + 270), 95), 0.9 * bell(Math.hypot(x + 560, z - 120), 100), bell(Math.hypot(x + 40, z - 520), 105), bell(Math.hypot(x - 262, z - 560), 88), 0.95 * bell(Math.hypot(x - 262, z + 40), 62), bell(Math.hypot(x - 520, z - 180), 80), 0.95 * bell(Math.hypot(x + 60, z + 190), 58)), w = bell(Math.hypot(x - 850, z - 340), 330) * 0.42;
  const m = Math.max(c, b, w); return [smooth(0.40, 0.66, m + n), m < 0.3 ? 0 : m === c ? 2 : m === b ? 1 : 3];
};
export const moorAt = (x, z) => sat1(1.25 * bell(Math.hypot(x + 800, z - 790), 400) + 0.55 * smooth(-1050, -1250, z) + 0.5 * vnoise(x / 80, z / 80) - 0.28);
export const fenAt = (x, z) => smooth(430, 260, Math.hypot((x - 850) * 0.92, z - 340));
const sat1 = (v) => Math.min(1, Math.max(0, v));
export let roadPoints = [];

export function build() {
  for (let j = 0; j < N; j++) { const z = (j + 0.5) * TEXEL - HALF; for (let i = 0; i < N; i++) { const x = (i + 0.5) * TEXEL - HALF; heights[j * N + i] = x * x + z * z > 2650000 ? -14 : rawHeight(x, z); } }
  // One light blur removes saw-teeth where steep ground crosses the grid diagonally.
  const src = heights.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (src[k] <= -14) continue; heights[k] = src[k] * 0.25 + (src[k - 1] + src[k + 1] + src[k - N] + src[k + N]) * 0.125 + (src[k - N - 1] + src[k - N + 1] + src[k + N - 1] + src[k + N + 1]) * 0.0625; }
  // Level a shoulder of ground under each harp.
  for (const p of HARPS) {
    const y = rawHeight(p.x, p.z), R = 8 * p.s, ci = (p.x + HALF) / TEXEL, cj = (p.z + HALF) / TEXEL, w = Math.ceil(R * 3 / TEXEL);
    for (let j = Math.floor(cj - w); j <= cj + w; j++) for (let i = Math.floor(ci - w); i <= ci + w; i++) { const k = j * N + i, d = Math.hypot(i + 0.5 - ci, j + 0.5 - cj) * TEXEL; heights[k] = mix(y, heights[k], smooth(R, R * 2.8, d)); }
  }

  // Roads: follow the ground averaged over sixty metres, then cut or bank the land to meet them.
  const track = new Float32Array(N * N).fill(99), grade = new Float32Array(N * N); roadPoints = [];
  ROADS.forEach((line, id) => {
    const curve = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), pts = curve.getSpacedPoints(Math.ceil(curve.getLength() / 0.8)), y = pts.map((p) => heightAt(p.x, p.z)), W = 38, avg = y.map((v, i) => { if (v < 0.6) return v; let s = 0, n = 0; for (let k = -W; k <= W; k++) { const q = y[Math.max(0, Math.min(y.length - 1, i + k))]; if (q < 0.6) continue; const w = 1 - Math.abs(k) / (W + 1); s += q * w; n += w; } return Math.max(1.1, mix(v, s / n, smooth(0, 14, Math.min(i, y.length - 1 - i)))); });
    roadPoints.push(pts.filter((_, i) => i % 8 === 0).map((p) => [p.x, p.z]));
    pts.forEach((p, q) => {
      const ci = Math.floor((p.x + HALF) / TEXEL), cj = Math.floor((p.z + HALF) / TEXEL);
      for (let j = cj - 6; j <= cj + 6; j++) for (let i = ci - 6; i <= ci + 6; i++) { const d = Math.hypot((i + 0.5) * TEXEL - HALF - p.x, (j + 0.5) * TEXEL - HALF - p.z), k = j * N + i; if (d < track[k]) { track[k] = d; grade[k] = avg[q]; } }
    });
  });
  for (let k = 0; k < N * N; k++) if (track[k] < 9 && heights[k] > 0.5) { const x = (k % N + 0.5) * TEXEL - HALF, z = (Math.floor(k / N) + 0.5) * TEXEL - HALF; if (Math.hypot(x - ov.x, z - ov.z) < 40 || Math.hypot(x - P.tarrow.x, z - P.tarrow.z) < 115) continue; heights[k] = mix(grade[k], heights[k], smooth(2.6, 9, track[k])); }

  const towns = Object.values(PLACES), T0 = P.tarrow, O0 = P.overwend, L0 = P.tollen, squares = [[T0.x + 35, T0.z, 11], [T0.x + 35, T0.z - 26, 9], [O0.x - 58, O0.z + 3, 27], [O0.x + 48, O0.z, 17], [L0.x, L0.z + 18, 34], [L0.x - 20, L0.z + 14, 20], [P.harrow.x, P.harrow.z, 30], [P.light.x, P.light.z, 24]]; let lawn = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = (i + 0.5) * TEXEL - HALF, z = (j + 0.5) * TEXEL - HALF, h = heights[k];
    if (h < -5) { packed[k * 4] = h; packed[k * 4 + 3] = 1; continue; }
    const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * TEXEL), dz = (at(i, j + 1) - at(i, j - 1)) / (2 * TEXEL);
    const l = 1 / Math.hypot(dx, 1, dz);
    // Local concavity gives hollows a little ambient shade.
    const conc = (at(i + 7, j) + at(i - 7, j) + at(i, j + 7) + at(i, j - 7)) / 4 - h;
    packed[k * 4] = h; packed[k * 4 + 1] = -dx * l; packed[k * 4 + 2] = -dz * l; packed[k * 4 + 3] = 1 - Math.min(0.45, Math.max(0, conc * 0.11));
    const wobble = fbm(x / 7, z / 7, 2);
    let path = 1 - smooth(0.6, 2.4, track[k] + wobble * 1.3), wear = 0; lawn = 0;
    for (const p of towns) { const d = Math.hypot(p.x - x, p.z - z); if (d < p.R) { if (p.kind === 'town' && p !== P.sedgeholt) { lawn = smooth(p.R, p.R * 0.6, d + wobble * 20); for (const [a, b, q] of squares) wear = Math.max(wear, 0.95 * smooth(q * 1.35, q * 0.7, Math.hypot(a - x, b - z) + wobble * 9)); } else if (p.kind === 'ruin' && p !== P.brow && p !== P.whorl) wear = Math.max(wear, 0.45 * smooth(p.R, p.R * 0.3, d + wobble * 20)); } }
    path = Math.max(path, wear * smooth(-0.35, 0.25, wobble + wear * 0.35 - 0.1));
    const high = smooth(125, 190, h + wobble * 30), [wood] = woodAt(x, z);
    const lush = bell(Math.hypot(x + 141, z - 60), 40); let grass = smooth(0.69 - 0.16 * lush, 0.78, l + wobble * 0.05) * smooth(0.7, 1.7, h + wobble) * (1 - path * 0.97) * (1 - 0.72 * wear) * (1 - high * 0.85) * (1 - 0.55 * wood); if (x > 300 && x < 420 && z > 150 && z < 350) grass *= 1 - whorl(x, z);
    const brow = bell(Math.hypot(x + 141, z - 60), 30);
    if (near(HARPS, x, z, 18)) for (const p of HARPS) { const d = Math.hypot(p.x - x, p.z - z) / p.s; if (d < 9) grass *= smooth(5.3, 6.6, d); }
    const patch = fbm(x / 58 + 40, z / 58, 3), tall = Math.max(smooth(-0.35, 0.4, fbm(x / 88 + 3, z / 88 + 60, 3)), 0.95 * fenAt(x, z));
    const flower = Math.max(brow, smooth(0.06, 0.34, patch)) * smooth(0.86, 0.95, l) * (1 - wood * 0.8);
    const q = k * 4; mask[q] = grass * 255; mask[q + 1] = path * 255; mask[q + 2] = flower * 255; mask[q + 3] = tall * (1 - 0.5 * smooth(5, 2, track[k])) * (1 - 0.6 * wear) * (1 - 0.8 * lawn) * (1 - 0.45 * brow) * 255; land[q + 2] = 255 * moorAt(x, z); land[q + 3] = 255 * wood;
    const ti = Math.floor((x + HALF) / TILE), tj = Math.floor((z + HALF) / TILE);
    if (ti < TILES && tj < TILES) { const t = tj * TILES + ti; if (grass > 0.04) tileGrass[t] = 1; tileY[t] = Math.max(tileY[t], h); }
  }
}

// Height relative to the surrounding 45 m: ridges catch the wind, hollows shelter from it.
export function bakeLand() {
  const R = Math.round(45 / TEXEL), blur = (src, dx, dy) => { const out = new Float32Array(N * N), w = 2 * R + 1; for (let a = 0; a < N; a++) { let s = 0; const g = (b) => src[dx ? a * N + Math.min(N - 1, Math.max(0, b)) : Math.min(N - 1, Math.max(0, b)) * N + a]; for (let b = -R; b <= R; b++) s += g(b); for (let b = 0; b < N; b++) { out[dx ? a * N + b : b * N + a] = s / w; s += g(b + R + 1) - g(b - R); } } return out; };
  const sea = heights.map((h) => Math.max(h, 0)); let m = blur(sea, 1, 0); m = blur(m, 0, 1); m = blur(m, 1, 0); m = blur(m, 0, 1);
  for (let k = 0; k < N * N; k++) { const e = (sea[k] - m[k]) / 11, x = (k % N) * TEXEL, z = Math.floor(k / N) * TEXEL; land[k * 4] = 255 * Math.min(1, Math.max(0, 0.5 + 0.5 * e / (1 + Math.abs(e)) * 1.6)); land[k * 4 + 1] = 255 * Math.min(1, Math.max(0, 0.45 + e * 0.28 + (x * x ? vnoise(x / 120, z / 120) * 0.42 : 0))); }
}
export function landAt(x, z, c) { const u = (x + HALF) / TEXEL - 0.5, v = (z + HALF) / TEXEL - 0.5, i = Math.max(0, Math.min(N - 2, Math.floor(u))), j = Math.max(0, Math.min(N - 2, Math.floor(v))), f = Math.min(1, Math.max(0, u - i)), g = Math.min(1, Math.max(0, v - j)), q = (a, b) => land[(b * N + a) * 4 + c]; return mix(mix(q(i, j), q(i + 1, j), f), mix(q(i, j + 1), q(i + 1, j + 1), f), g) / 255; }

export function heightAt(x, z) {
  const u = (x + HALF) / TEXEL - 0.5, v = (z + HALF) / TEXEL - 0.5, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
  return mix(mix(at(i, j), at(i + 1, j), fx), mix(at(i, j + 1), at(i + 1, j + 1), fx), fy);
}
export function slopeAt(x, z, out) { const e = 1.2; out.x = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e); out.y = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e); return out; }
export function maskAt(x, z, c) { const i = Math.floor((x + HALF) / TEXEL), j = Math.floor((z + HALF) / TEXEL); return i < 0 || j < 0 || i >= N || j >= N ? 0 : mask[(j * N + i) * 4 + c] / 255; }

let noisePx; const wrap = (i) => i & 255;
// CPU twin of a noise-texture lookup, with the same wrapping and filtering.
export function noiseAt(u, v, c) {
  if (!noisePx) return 0.5; const x = u * 256 - 0.5, y = v * 256 - 0.5, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, p = (a, b) => noisePx[(wrap(b) * 256 + wrap(a)) * 4 + c];
  return mix(mix(p(i, j), p(i + 1, j), f), mix(p(i, j + 1), p(i + 1, j + 1), f), g) / 255;
}

export function textures(floatLinear) {
  const h = floatLinear
    ? new THREE.DataTexture(packed, N, N, THREE.RGBAFormat, THREE.FloatType)
    : new THREE.DataTexture(Uint16Array.from(packed, (v) => THREE.DataUtils.toHalfFloat(v)), N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  const m = new THREE.DataTexture(mask, N, N, THREE.RGBAFormat);
  const l = new THREE.DataTexture(land, N, N, THREE.RGBAFormat);
  for (const t of [h, m, l]) { t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }

  // Tileable noise: R broad, G gust fronts, B clouds, A fine grain.
  const S = 256, px = new Uint8Array(S * S * 4), r = rng(77);
  const layer = (cells, oct, gain) => {
    const out = new Float32Array(S * S); let amp = 1;
    for (let o = 0; o < oct; o++, amp *= gain) {
      const c = cells << o, g = Float32Array.from({ length: c * c }, r);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const X = x / S * c, Y = y / S * c, i = Math.floor(X), j = Math.floor(Y); let f = X - i, q = Y - j; f = f * f * f * (f * (f * 6 - 15) + 10); q = q * q * q * (q * (q * 6 - 15) + 10);
        const i1 = (i + 1) % c, j1 = (j + 1) % c;
        out[y * S + x] += amp * mix(mix(g[j * c + i], g[j * c + i1], f), mix(g[j1 * c + i], g[j1 * c + i1], f), q);
      }
    }
    let lo = 1e9, hi = -1e9; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return out.map((v) => (v - lo) / (hi - lo));
  };
  const L = [layer(4, 4, 0.5), layer(3, 4, 0.45), layer(4, 6, 0.55), layer(32, 3, 0.7)];
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 4; c++) px[i * 4 + c] = L[c][i] * 255;
  noisePx = px;
  const n = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  n.wrapS = n.wrapT = THREE.RepeatWrapping; n.magFilter = THREE.LinearFilter; n.minFilter = THREE.LinearMipmapLinearFilter; n.generateMipmaps = true; n.anisotropy = 4; n.needsUpdate = true;
  return { height: h, mask: m, land: l, noise: n };
}
