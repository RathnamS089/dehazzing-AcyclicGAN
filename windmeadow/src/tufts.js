// Tufts: crossed, curved cards cut out of a sheet of six wild things, drawn here at the start. They give the sward its ragged
// outline: sky shows between the blades, dead straw stands among the green, and light comes through the tips.
import * as THREE from 'three';
import { material } from './shared.js';
import { rng } from './world.js';

const CELL = 512, COLS = 3, ROWS = 2;
// The sheet. red: tone, green: how dead, blue: how much light passes through, alpha: the cut.
function sheet() {
  const c = document.createElement('canvas'); c.width = CELL * COLS; c.height = CELL * ROWS; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(4242), px = (v) => Math.round(255 * Math.min(1, Math.max(0, v)));
  // One blade from the foot (x, 0) to height h, leaning over by lean, w wide at its widest.
  const blade = (ox, oy, x, h, lean, w, tone, dead, { snap = 0, droop = 0 } = {}) => {
    const n = 14, L = [], R = [], at = (t) => [x + lean * t * t, h * (t - droop * t * t * t)]; for (let k = 0; k <= n; k++) { const t = k / n, [a, b] = at(t), [p, q] = at(Math.min(1, t + 0.02)), [s, u] = at(Math.max(0, t - 0.02)), l = Math.hypot(p - s, q - u) || 1, nx = -(q - u) / l, ny = (p - s) / l, half = w * 0.5 * (snap && t > snap ? 0.35 : Math.min(1, 0.55 + t * 2.4) * (1 - t ** 2.6)) + 0.35; L.push([a + nx * half, b + ny * half]); R.push([a - nx * half, b - ny * half]); }
    const X = (v) => ox + CELL / 2 + v, Y = (v) => oy + CELL - 3 - v, [tx, ty] = at(1), G = g.createLinearGradient(X(x), Y(0), X(tx), Y(ty)); for (const [t, k, s] of [[0, 0.36, 0.02], [0.35, 0.66, 0.20], [0.75, 0.92, 0.66], [1, 1.06, 1]]) G.addColorStop(t, `rgb(${px(tone * k)},${px(dead + t * t * 0.22)},${px(s)})`);
    g.fillStyle = G; g.beginPath(); L.forEach(([a, b], k) => (k ? g.lineTo(X(a), Y(b)) : g.moveTo(X(a), Y(b)))); R.reverse().forEach(([a, b]) => g.lineTo(X(a), Y(b))); g.closePath(); g.fill();
    if (w > 5) { g.strokeStyle = `rgba(${px(tone * 0.52)},${px(dead)},20,.55)`; g.lineWidth = Math.max(1, w * 0.13); g.beginPath(); for (let k = 0; k <= n; k++) { const [a, b] = at(k / n * 0.92); k ? g.lineTo(X(a), Y(b)) : g.moveTo(X(a), Y(b)); } g.stroke(); }
    return at;
  };
  const cell = (i, draw) => { const ox = (i % COLS) * CELL, oy = Math.floor(i / COLS) * CELL; g.save(); g.beginPath(); g.rect(ox + 3, oy + 3, CELL - 6, CELL - 4); g.clip(); draw(ox, oy); g.restore(); }, spread = (w) => (r() + r() - 1) * w;
  // 0: tall thin blades. 1: a thick clump. 2: broad weeds. 3: dead stalks. 4: feathered plumes. 5: green and straw together.
  cell(0, (x, y) => { for (let k = 0; k < 46; k++) { const s = spread(150); blade(x, y, s, 200 + r() * 285, s * 0.35 + spread(120), 6 + r() * 6, 0.55 + r() * 0.45, r() < 0.2 ? 0.7 : r() * 0.15, { droop: r() * 0.22 }); } });
  cell(1, (x, y) => { for (let k = 0; k < 96; k++) { const s = spread(195); blade(x, y, s, 110 + r() * 250, s * 0.6 + spread(130), 8 + r() * 9, 0.45 + r() * 0.5, r() < 0.14 ? 0.75 : r() * 0.12, { droop: 0.1 + r() * 0.34 }); } });
  cell(2, (x, y) => { for (let k = 0; k < 26; k++) { const s = spread(130); blade(x, y, s, 120 + r() * 200, s * 0.9 + spread(150), 8 + r() * 8, 0.5 + r() * 0.4, r() * 0.2, { droop: 0.25 }); }
    for (let k = 0; k < 13; k++) { const e = k % 2 ? 1 : -1, h = 90 + r() * 260, l = 70 + r() * 90, a = e * (0.5 + r() * 0.8), X0 = x + CELL / 2 + spread(70), Y0 = y + CELL - 3 - h * 0.35; g.save(); g.translate(X0, Y0); g.rotate(a); const G = g.createLinearGradient(0, 0, 0, -l * 1.5); G.addColorStop(0, `rgb(${px(0.4)},${px(0.05)},40)`); G.addColorStop(1, `rgb(${px(0.8 + r() * 0.2)},${px(0.1 + r() * 0.3)},190)`); g.fillStyle = G; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-l * 0.38, -l * 0.4, -l * 0.30, -l * 1.1, 0, -l * 1.5); g.bezierCurveTo(l * 0.30, -l * 1.1, l * 0.38, -l * 0.4, 0, 0); g.fill(); g.strokeStyle = 'rgba(80,10,20,.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -l * 1.4); g.stroke(); g.restore(); } });
  cell(3, (x, y) => { for (let k = 0; k < 34; k++) { const s = spread(130), h = 170 + r() * 320, bend = spread(170); const at = blade(x, y, s, h, s * 0.3 + bend, 4 + r() * 3.5, 0.6 + r() * 0.4, 0.92, { droop: r() * 0.12 }); if (r() < 0.55) for (let q = 0; q < 5; q++) { const [a, b] = at(0.55 + q * 0.09); blade(x, y - b, a, 26 + r() * 34, spread(60), 4, 0.8, 0.95); } } });
  cell(4, (x, y) => { for (let k = 0; k < 22; k++) { const s = spread(150); blade(x, y, s, 120 + r() * 170, s * 0.6 + spread(110), 7 + r() * 5, 0.5 + r() * 0.4, r() * 0.35, { droop: 0.2 }); } for (let k = 0; k < 9; k++) { const s = spread(110), h = 310 + r() * 165, at = blade(x, y, s, h, s * 0.4 + spread(110), 4, 0.8, 0.7); for (let q = 0; q < 30; q++) { const t = 0.68 + 0.32 * q / 30, [a, b] = at(t), e = q % 2 ? 1 : -1; blade(x, y - b, a, 20 + r() * 20, e * (12 + 20 * (1 - t)) * (0.6 + r()), 4.5, 0.95, 0.86); } } });
  cell(5, (x, y) => { for (let k = 0; k < 78; k++) { const s = spread(180), dead = r() < 0.42; blade(x, y, s, 130 + r() * (dead ? 330 : 250), s * 0.5 + spread(140), dead ? 4 + r() * 4 : 7 + r() * 7, 0.5 + r() * 0.5, dead ? 0.9 : r() * 0.15, { droop: r() * 0.25 }); } });
  // Behind the cut the sheet keeps its cell's own average, so that far, small versions have no dark edges.
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data; for (let q = 0; q < COLS * ROWS; q++) { const ox = (q % COLS) * CELL, oy = Math.floor(q / COLS) * CELL, m = [0, 0, 0]; let n = 0; for (const fill of [false, true]) for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) { const k = ((oy + j) * c.width + ox + i) * 4; if (!fill) { if (d[k + 3] > 200) { m[0] += d[k]; m[1] += d[k + 1]; m[2] += d[k + 2]; n++; } } else if (d[k + 3] < 90) for (let e = 0; e < 3; e++) d[k + e] = m[e] / n; } }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), c.width, c.height); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const vert = (BEND) => /* glsl */`
attribute vec2 aPos, aRnd, aTile; attribute vec4 aCard; /* across, up, which plane, planes */ uniform vec2 uReach;
varying vec2 vUv; varying vec3 vC, vD, vSun, vAmb, vN, vV; varying vec4 vHz; varying vec2 vK;
${BEND}
void main() {
  vUv = vK = vec2(0.); vC = vD = vSun = vAmb = vN = vV = vec3(0.); vHz = vec4(0.); float t = aCard.y;
  vec4 h = hash42(aTile * .73 + aRnd.y * vec2(713.7, 371.3)), h2 = hash42(aTile * .37 + aRnd.y * vec2(171.9, 917.1) + 3.);
  vec2 xz = aTile + aPos + (h.xy - .5) * 1.1, uv = worldUV(xz); vec4 M = textureLod(uMask, uv, 0.), H = textureLod(uHeight, uv, 0.), md = meadowAt(xz);
  vec3 root = vec3(xz.x, H.x - .05, xz.y); float dist = distance(root, cameraPosition);
  // They stand in drifts, thick here and thin there, with open lawn between.
  float n1 = textureLod(uNoise, xz / 47. + .13, 0.).r, n2 = textureLod(uNoise, xz / 9.7 + .31, 0.).a, want = M.r * md.a * mix(.26, 1., smoothstep(.33, .56, n1 * .5 + n2 * .5 + M.a * .14 - .03));
  float keep = want * min(1., pow(uReach.x / dist, 1.25)), alive = smoothstep(0., .22, (keep - aRnd.x) / max(keep, .001)) * smoothstep(uReach.y, uReach.y * .72, dist) * smoothstep(.7, 2.0, dist);
  if (alive <= .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float dry = sat(md.r * 2.4 - md.g * .75 - .50), k = h2.x, kind = k < .44 - dry * .20 ? 1. : k < .66 - dry * .10 ? 0. : k < .76 - dry * .16 ? 2. : k < .79 + dry * .02 ? 3. : k < .82 + dry * .05 ? 4. : 5.;
  float tall = mix(.34, .98, M.a) * (.70 + .55 * n2) * (kind < .5 ? 1.25 : kind < 1.5 ? .92 : kind < 2.5 ? .74 : kind < 3.5 ? 1.24 : kind < 4.5 ? 1.42 : 1.12) * (.78 + .5 * h.z) * alive, wide = tall * (.62 + .22 * h2.y) * mix(1., 1.35, smoothstep(30., 110., dist));
  float ang = (aCard.z + h.w) * 3.14159 / aCard.w + (h2.z - .5) * .5; vec2 S = vec2(cos(ang), sin(ang)), Fw = vec2(-S.y, S.x); float e = h2.w < .5 ? -1. : 1.;
  vec2 a = Fw * e * (.10 + .20 * h.x) * (aCard.z - .8), b = Fw * e * .22; float gust; windOn(xz, mix(.62, .95, h.y) * (kind > 2.5 && kind < 3.5 ? .7 : 1.), h.x, a, b, gust); float L = tall, down = dist < 90. ? lie(trampleAt(xz), h.y, a, b, L) : 0.;
  vec3 T, P = root + stemAt(a, b, L, t, T); float u = aCard.x; vec3 side = normalize(vec3(S.x, 0., S.y) - T * dot(vec3(S.x, 0., S.y), T));
  P += side * u * wide * .5 * (1. + .12 * t); P.xz += Fw * e * (u * u - .4) * wide * .22; // each card is a shallow scoop
  P.y += dot(P.xz - root.xz, vec2(-H.y, -H.w * 0. - H.z)) / max(sqrt(max(0., 1. - dot(H.yz, H.yz))), .4) * (1. - t); // feet follow the slope
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
  vec3 V = normalize(cameraPosition - P), gn = vec3(H.y, sqrt(max(0., 1. - dot(H.yz, H.yz))), H.z), n = cross(side, T); n *= dot(n, V) < 0. ? -1. : 1.; vN = normalize(mix(n + side * u * .5, gn, .58)); vV = V;
  vec3 tip = duskTone(md.rgb * md.rgb); vC = tip * mix(.86, 1.16, h.z) * mix(vec3(.94, 1., .94), vec3(1.10, 1., .84), h2.y); vD = duskTone(mix(vec3(.300, .215, .110), vec3(.470, .375, .195), h2.z)); vD = mix(mix(tip * 1.75, vD, .42), vD, sat(dry * 1.6 + h.x * .25));
  float g = smoothstep(.34, 1., gust); vC = mix(vC, duskTone(vec3(.350, .315, .175)), g * t * .42);
  float below = max(0., tall * .8 - (P.y - root.y)) * (1. - .75 * down) * mix(1., .3, smoothstep(12., 60., dist)); vSun = uLightCol * (shadowAt(P + vec3(0., .08, 0.)) * airAt(root).x * swardLight(below)); vAmb = mix(uAmbGround * .7, uAmbSky, .25 + .75 * t) * H.a;
  vUv = (vec2(mod(kind, 3.), floor(kind / 3.)) + vec2((h.z < .5 ? u : -u) * .5 + .5, 1. - t) * vec2(.988, .992) + .006) / vec2(3., 2.); vK = vec2(t, smoothstep(14., 70., dist)); vHz = airOf(P);
}`;
const frag = /* glsl */`
uniform sampler2D tSheet; varying vec2 vUv; varying vec3 vC, vD, vSun, vAmb, vN, vV; varying vec4 vHz; varying vec2 vK;
void main() {
  vec4 s = texture2D(tSheet, vUv); vec2 q = fwidth(vUv * vec2(${CELL * COLS}., ${CELL * ROWS}.)); float lod = max(0., log2(max(q.x, q.y))); if (s.a * (1. + .30 * lod) < .46) discard;
  float t = vK.x, root = mix(mix(.20, .52, vK.y), 1., smoothstep(-.02, .46, t)); // where the tuft meets the earth it is dark
  vec3 c = mix(vC, vD, smoothstep(.30, .80, s.g)) * (.42 + .82 * s.r) * root, n = normalize(vN), V = normalize(vV);
  float nl = dot(n, uLightDir), face = dot(-V, uLightDir), thru = s.b * (.16 + 1.9 * pow(sat(face * .56 + .44), 5.)); // against the sun, tips and edges light up gold
  vec3 lit = c * (vSun * sat(nl * .62 + .38) * .84 + vAmb * mix(.62, 1., t)) + vSun * thru * mix(c * vec3(1.5, 1.15, .45), vec3(.42, .28, .075), .34) * (.35 + .65 * t);
  gl_FragColor = vec4(finish(mix(lit, vHz.rgb, vHz.a)), 1.);
}`;

const TILE = 8, spot = (i) => [((0.5 + i * 0.7548776662466927) % 1) * TILE, ((0.5 + i * 0.5698402909980532) % 1) * TILE];
export const PER_TILE = 190;
// planes crossed cards, each with cols by rows faces.
function cards(count, planes, cols, rows, max) {
  const pos = [], rnd = [], card = [], idx = [], r = rng(77); let v = 0; for (let i = 0; i < count; i++) { const p = spot(i), s = r(); for (let k = 0; k < planes; k++) { const b = v; for (let j = 0; j <= rows; j++) for (let c = 0; c <= cols; c++) { pos.push(p[0], p[1]); rnd.push(i / PER_TILE, s); card.push(c / cols * 2 - 1, j / rows, k, planes); v++; } for (let j = 0; j < rows; j++) for (let c = 0; c < cols; c++) { const q = b + j * (cols + 1) + c; idx.push(q, q + 1, q + cols + 2, q, q + cols + 2, q + cols + 1); } } }
  const g = new THREE.InstancedBufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); f('position', pos.flatMap((x, i) => (i & 1 ? [x, 0] : [x])), 3); f('aPos', pos, 2); f('aRnd', rnd, 2); f('aCard', card, 4); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); g.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; g.userData = { each: planes * cols * rows * 6, count }; return g;
}
export function createTufts(BEND) {
  const reach = [15, 165], mat = material(vert(BEND), frag, { side: THREE.DoubleSide, uniforms: { tSheet: { value: sheet() }, uReach: { value: new THREE.Vector2(...reach) } } }), part = (d) => Math.min(1, (reach[0] / Math.max(d, 0.1)) ** 1.25 + 0.02);
  return [[0, 26, 60, 3, 2, 3], [26, 70, 190, 3, 1, 2], [70, reach[1], 620, 2, 1, 1]].map(([from, to, cap, planes, cols, rows]) => { const m = new THREE.Mesh(cards(Math.ceil(PER_TILE * part(from)), planes, cols, rows, cap), mat); m.frustumCulled = false; return { m, cap, from, to, n: 0, bit: 1 << 15 }; });
}
