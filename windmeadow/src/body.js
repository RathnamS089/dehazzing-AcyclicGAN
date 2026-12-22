// Sculpting kit for people and beasts: smooth lofted shapes, skinned to bones, with one material that knows
// wool, linen, leather, mail, plate, skin, hair, eyes, fleece and wood.
import * as THREE from 'three';
import { material, U } from './shared.js';
import { castsShadow } from './props.js';

export const FAB = { wool: 0, linen: 1, leather: 2, mail: 3, plate: 4, skin: 5, hair: 6, eye: 7, fleece: 8, wood: 9, lamp: 10, horn: 11, brocade: 12, etched: 13, band: 14, gem: 15, stars: 16, drawneye: 17, stroke: 18 };

const V = /* glsl */`
#include <skinning_pars_vertex>
attribute vec3 aColor; attribute float aOcc; varying float vOcc; attribute vec2 aFab; // x fabric, y how freely the wind ripples it
varying vec3 vW, vN, vC; varying vec2 vUv; flat varying float vF; varying float vThin;
void main() {
  vec3 transformed = position, objectNormal = normal;
  #ifdef USE_SKINNING
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  #endif
  vec4 w = modelMatrix * vec4(transformed, 1.); vec3 n = normalize(mat3(modelMatrix) * objectNormal);
  float s = aFab.y; vThin = smoothstep(0., .3, s);
  if (s > 0.) { float g = (.25 + gustNear(w.xz)) * uWind; w.xyz += n * (sin(uTime * 6.1 + uv.x * 17. + uv.y * 9.) + .6 * sin(uTime * 9.7 - uv.x * 11. + uv.y * 21.)) * .011 * s * min(g, 1.6); }
  vW = w.xyz; vN = n; vC = aColor; vUv = uv; vF = aFab.x; vOcc = aOcc;
  #ifdef INK
  float far = distance(w.xyz, cameraPosition); w.xyz += vN * clamp(far * .0021, .0011, .03) * smoothstep(90., 40., far);
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
  #ifdef INK
  if (vF > 16.5 || abs(vF - 7.) < .5) gl_Position = vec4(2., 2., 2., 1.);
  #endif
}`;
const F = /* glsl */`
varying vec3 vW, vN, vC; varying vec2 vUv; flat varying float vF; varying float vThin; varying float vOcc; uniform float uFlash;
#ifdef DEPTH
void main() { gl_FragColor = vec4(1.); }
#elif defined(INK)
void main() { gl_FragColor = vec4(finish(haze(ink(vC, vW), vW)), 1.); }
#else
vec3 bump(vec3 n, float h, float k) { // normal from a height drawn in screen space
  vec3 dx = dFdx(vW), dy = dFdy(vW), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); det *= float(gl_FrontFacing) * 2. - 1.;
  return normalize(abs(det) * n - sign(det) * k * (dFdx(h) * r1 + dFdy(h) * r2));
}
float vn(vec2 p) { return textureLod(uNoise, p, 0.).a; }
void main() {
  int f = int(vF + .5); vec3 c = vC, n = normalize(vN), V = normalize(cameraPosition - vW), L = uLightDir; if (!gl_FrontFacing) n = -n;
  if (f == 17) { // a drawn eye: uv runs -1 to 1, outward positive; the right eye sits ten further along
    vec2 p = vUv; float sd = p.x > 5. ? 1. : -1.; if (sd > 0.) p.x -= 10.; float aa = fwidth(p.y) * .9, bx = fwidth(p.x);
    float yu = .44 + .13 * p.x - .70 * pow(abs(p.x + .04) / .92, 2.6), yl = -.70 + .10 * p.x + .62 * pow(abs(p.x) / .92, 2.4), th = mix(.05, .24, smoothstep(-.9, .75, p.x));
    float open = smoothstep(-aa, aa, yu - p.y) * smoothstep(-aa, aa, p.y - yl), side = smoothstep(.99, .93, abs(p.x));
    float lash = smoothstep(-aa, aa, p.y - yu + .05) * smoothstep(aa, -aa, p.y - yu - th) * side, low = smoothstep(.045 + aa, .045 - aa, abs(p.y - yl)) * smoothstep(-.1, .55, p.x) * side * .75, fold = smoothstep(.028 + aa, .028 - aa, abs(p.y - yu - th - .13)) * smoothstep(.72, .45, abs(p.x)) * .45;
    vec2 q = (p - vec2(-.05, -.02)) / vec2(.56, .76); float r = length(q), ir = smoothstep(1. + bx, 1. - bx, r), rimd = smoothstep(.76, .92, r), pu = smoothstep(.42, .36, length((q - vec2(0., .05)) * vec2(1., .82)));
    vec3 white = vec3(.86, .84, .86) * mix(.66, 1., smoothstep(yu - .10, yu - .34, p.y)), iris = mix(vC * .42, vC * 1.35 + .10, smoothstep(.45, -.75, q.y)); iris = mix(iris, vC * .22, max(rimd * .85, pu));
    vec3 e = mix(white, iris, ir); vec2 hp = vec2(-sd * .20 - .05, .20), hq = vec2(sd * .17 - .05, -.40); e = mix(e, vec3(1.25), smoothstep(.155, .125, length((p - hp) * vec2(1., .8)))); e = mix(e, vec3(.95), smoothstep(.085, .06, length(p - hq)) * .8);
    vec3 lc = vec3(.050, .030, .036); e = mix(e, lc, max(lash, low)); float a = max(max(open, lash), max(low, fold)); if (open < .5 && lash < .5) e = mix(vec3(.30, .13, .11), lc, low);
    if (a < .02) discard; float s0 = smoothstep(.3, .62, shadowAt(vW + n * .02)); gl_FragColor = vec4(finish(haze(e * (mix(uAmbGround, uAmbSky, .7) + uLightCol * cloudShade(vW) * mix(.18, .60, s0)), vW)), a); return; }
  if (f == 18) { float w = fwidth(vUv.y), k = (1. - vUv.x * vUv.x) * .92, a = smoothstep(k + w, k - w, abs(vUv.y)); if (a < .02) discard; gl_FragColor = vec4(finish(haze(vC * (uAmbSky + uLightCol * .38), vW)), a); return; }
  vec3 n0 = n; vec2 uv = vUv; float px = max(length(dFdx(uv)), length(dFdy(uv))), fine = smoothstep(.0035, .0012, px), mid = smoothstep(.02, .006, px);
  float big = vn(uv * .55) * .6 + vn(uv * 1.7 + .3) * .4, gl = 0., pw = 20., rim = .10, sss = 0., metal = 0.;
  if (f == 0) { float tw = sin((uv.x + uv.y) * 1250.) * .5 + .5, fz = vn(uv * 9.); c *= .82 + .25 * big + (.09 * (tw - .5) + .16 * (fz - .5)) * fine; n = bump(n, (tw * .00022 + fz * .0006) * fine + big * .0022 * mid, 1.); rim = .26; }
  else if (f == 1) { float wv = sin(uv.x * 1900.) * sin(uv.y * 1900.); c *= .70 + .18 * big + wv * .03 * fine; n = bump(n, wv * .00008 * fine + vn(uv * .8) * .0045 * mid, 1.); rim = .12; }
  else if (f == 2) { float gr = vn(uv * 6.), sc = vn(uv * vec2(1.3, 4.)); c *= .70 + .40 * big + .22 * (gr - .5) * fine; c = mix(c, c * 1.7 + .02, smoothstep(.62, .85, sc) * .35); n = bump(n, gr * .0006 * fine + big * .0018 * mid, 1.); gl = .22; pw = 26.; rim = .06; }
  else if (f == 3) { vec2 q = uv * 105.; q.x += step(1., mod(q.y, 2.)) * .5; vec2 e = fract(q) - .5; float r = length(e), ring = smoothstep(.12, .0, abs(r - .36)); c = mix(c * mix(1., .30, fine), c * 1.35, mix(.5, ring, fine)); n = bump(n, ring * .0022 * fine, 1.); gl = .55 * mix(.6, ring + .1, fine); pw = 34.; metal = .35; rim = .1; }
  else if (f == 4) { float s1 = vn(uv * vec2(.7, 9.)), dent = vn(uv * 1.4); c *= .72 + .35 * s1 + .1 * big; n = bump(n, dent * .006 * mid + s1 * .0005 * fine, 1.); gl = 1.1; pw = 70.; metal = .75; rim = .05; }
  else if (f == 5) { float po = vn(uv * 11.); c *= .96 + .06 * (po - .5) * fine + .05 * (big - .5); n = bump(n, po * .00006 * fine, 1.); gl = .07; pw = 13.; sss = 1.; rim = .13; }
  else if (f == 6) { float st = vn(vec2(uv.x * 7., uv.y * .35)), s2 = vn(vec2(uv.x * 23., uv.y * .6)); c *= .55 + .62 * st + .28 * (s2 - .4) * fine; n = bump(n, (st * .0035 + s2 * .001) * mid, 1.); rim = .16; }
  else if (f == 8) { float w1 = vn(uv * 2.1), w2 = vn(uv * 5.3 + .4); c *= .62 + .5 * w1 + .22 * (w2 - .5) * mid; n = bump(n, w1 * .014 + w2 * .005 * mid, 1.); rim = .42; }
  else if (f == 9) { float gr = vn(vec2(uv.x * 5., uv.y * .35)); c *= .66 + .6 * gr; n = bump(n, gr * .002 * fine, 1.); gl = .07; }
  else if (f == 12) { // brocade: pomegranates in an ogee lattice, worked in raised gold
    vec2 q = uv / vec2(.094, .132); q.x += .5 * mod(floor(q.y), 2.); vec2 e = (fract(q) - .5) * vec2(1., 1.25); float r = length(e), a = atan(e.x, e.y), pet = .20 + .055 * cos(a * 6.) + .03 * cos(a * 2.), fl = smoothstep(.030, .012, abs(r - pet)) + smoothstep(.075, .05, r) + smoothstep(.022, .008, abs(r - .115)); vec2 o = fract(q - vec2(0., .02)) - .5; float og = smoothstep(.045, .02, abs(abs(o.x) - .5 + .33 * cos(o.y * 3.1416) * .5 + .08)); float g = sat(fl + og * .8), tw = sin(uv.x * 2600.) * sin(uv.y * 2600.);
    c *= .74 + .30 * big + .05 * tw * fine; c = mix(c, vec3(.52, .34, .115) * (.8 + .3 * tw * fine), g * .66 * mix(.45, 1., mid)); n = bump(n, g * .0011 * mid + big * .002 * mid, 1.); gl = .10 + .55 * g; pw = 26.; metal = .45 * g; rim = .2; }
  else if (f == 16) { // night cloth: scattered stars, joined here and there
    vec2 q = uv / .046, id = floor(q); vec4 h = hash42(id + 3.); vec2 e = fract(q) - .25 - h.xy * .5; float a = atan(e.y, e.x), r = length(e), st = smoothstep(.02, .0, r - (.05 + .13 * h.z) * (.42 + .58 * pow(abs(cos(a * 2.)), 5.))) * step(.36, h.w), arc = smoothstep(.030, .012, abs(length(fract(uv / .23) - .5) - .36)) * .5; float g = sat(st + arc); c *= .72 + .4 * big; c = mix(c, vec3(.72, .62, .36), g * mix(.5, 1., mid)); n = bump(n, g * .0009 * mid + big * .002 * mid, 1.); gl = .12 + .6 * g; pw = 30.; metal = .4 * g; rim = .24; }
  else if (f == 13) { // etched plate: running foliage bitten into bright steel or brass
    vec2 q = uv * 34.; float w1 = vn(uv * 1.1 + 4.), v = sin(q.x * 6.283 * .5 + 1.9 * sin(q.y * 3.1)) * cos(q.y * 6.283 * .42 + 1.6 * sin(q.x * 2.7)), l = smoothstep(.13, .03, abs(v - .18)) + smoothstep(.10, .02, abs(v + .42)); l = sat(l) * smoothstep(.50, .60, w1); float s1 = .5; c *= .76 + .30 * s1 + .1 * big; c = mix(c, c * .52, l * mid); n = bump(n, (-l * .0005 + sin(uv.x * 41. + 2. * sin(uv.y * 23.)) * sin(uv.y * 37. + 1.3) * .0011) * mid, 1.); gl = 1.15; pw = 80.; metal = .72; rim = .06; }
  else if (f == 14) { // embroidered band: lozenges, pearls and corded edges
    vec2 q = vec2(uv.x / .030, uv.y / .030), e = fract(q) - .5; float dm = abs(e.x) + abs(e.y), lz = smoothstep(.06, .02, abs(dm - .40)), pl = smoothstep(.15, .11, length(e)), cr = smoothstep(.10, .06, length(abs(e) - .5)), cd = .5 + .5 * sin((uv.x + uv.y) * 1500.); vec3 alt = mod(floor(q.x) + floor(q.y), 2.) < .5 ? vec3(.32, .035, .05) : vec3(.03, .12, .20); vec3 gd = c * (.72 + .35 * cd * fine + .2 * big); vec3 inn = mix(gd * .55, alt, smoothstep(.36, .32, dm) * .8); c = mix(gd * .8, inn, mid * smoothstep(.44, .40, dm)); c = mix(c, vec3(.74, .69, .60), max(pl, cr) * mid); n = bump(n, (lz * .0010 + max(pl, cr) * .0018) * mid, 1.); gl = .55; pw = 34.; metal = .5 * (1. - max(pl, cr) * mid); rim = .12; }
  else if (f == 11) { c *= .7 + .5 * vn(vec2(uv.x * 1.2, uv.y * 7.)); gl = .3; pw = 40.; }
  { float pat = f == 3 || f >= 12 ? .80 : f == 6 ? .30 : .26; c = mix(vC * (f == 0 || f == 1 || f == 2 ? .97 : 1.), c, pat); n = normalize(mix(n0, n, f == 3 || f >= 12 ? .5 : .22)); }
  float lm = dot(c, vec3(.3, .6, .1)); if (false && f < 3 || f == 8) c = mix(vec3(lm) * vec3(1.05, 1., .9), c, .70) * mix(.92, .74, smoothstep(.1, .6, lm)); // plant dyes, not paint
  c = pastel(c);
  n = normalize(n); float thrown = mix(1., shadowAt(vW + n * .045), smoothstep(.15, .58, dot(n, L))), cloud = cloudShade(vW), sh = smoothstep(.30, .62, thrown) * cloud, nl = dot(n, L), nv = sat(dot(n, V)); vec3 H = normalize(L + V);
  if (f == 7) { // a wet eye: uv is the direction from its centre
    float r = length(uv), an = atan(uv.y, uv.x), ir = smoothstep(.62, .56, r), pu = smoothstep(.27, .22, r); vec3 white = vec3(.50, .47, .43) * (1. - .35 * smoothstep(.55, 1., abs(uv.x)));
    vec3 iris = vC * .62 * (.55 + .8 * vn(vec2(an * .7, r * .3))) * mix(1.35, .45, smoothstep(.25, .60, r)); c = mix(white, iris, ir); c = mix(c, vec3(.008), pu); c *= mix(.42, 1., smoothstep(.62, .10, uv.y)); // shadow of the lid
    float hl = smoothstep(.13, .07, length(uv - vec2(-.16, .20))); vec3 col = c * (uLightCol * sh * sat(nl * .55 + .45) + uAmbSky) + (uLightCol * sh * .5 + uAmbSky) * hl * .7; gl_FragColor = vec4(finish(haze(col, vW)), 1.); return;
  }
  c *= 1. - .22 * uWet * sat(n.y + .3); gl = max(gl, uWet * .22 * step(vF, 2.5)); float d = band(sat(nl)); vec3 dif = vec3(d);
  if (sss > 0.) { vec3 k = vec3(.34, .23, .18); dif = sat((vec3(nl) + k) / (1. + k)); }
  else if (f == 0 || f == 8) dif = vec3(sat(nl * .82 + .18)); else if (f == 6) dif = vec3(sat(nl * .7 + .3));
  // Highlights are shapes too: a glint on metal and leather, a ring of light round the hair.
  float gh = pow(sat(dot(n, H)), pw * .6), sp = smoothstep(.50, .62, gh) * gl * step(0., nl);
  if (f == 6) { vec3 up = normalize(vec3(0., 1., 0.) - n * n.y + 1e-4); float th = dot(up, H), wob = (vn(vec2(uv.x * 9., .3)) - .5) * .16; sp = smoothstep(.10, .05, abs(th - .02 + wob)) * smoothstep(.25, .55, dot(n, H)) * .8; }
  vec3 edge = f == 5 ? vec3(1.22, .80, .70) : vec3(1.10, .97, .92), amb = mix(uAmbGround, uAmbSky, n.y * .5 + .5), col = cel(c, f == 5 ? normalize(n + L * .42) : normalize(n + (vec3(vn(uv * .7), vn(uv * .7 + .37), vn(uv * .7 + .71)) - .5) * .16), thrown, cloud, f == 5 ? .16 : .11, edge, vOcc);
  vec3 R = reflect(-V, n), sky = skyGrad(normalize(vec3(R.x, abs(R.y) + .02, R.z)));
  col += uLightCol * sat(-nl) * .16 * vThin * c * cloud; col += (uLightCol * sh * .75 + uAmbSky * .25) * sp * (f == 6 ? c * .9 + .05 : mix(vec3(.45), c * 1.8, metal));
  if (metal > 0.) col = mix(col, col * mix(.62, 1.35, smoothstep(-.12, .12, R.y + .25 * sin(R.x * 5.))), metal);
  col += (uLightCol * sh * .55 + uAmbSky * .35) * smoothstep(.62, .74, 1. - nv) * smoothstep(-.1, .5, dot(-V, L) + .35) * (.10 + c * .55) * .55;
  if (f == 15) { float fac = pow(sat(dot(n, V)), 2.); col = vC * (.30 + 1.1 * fac + .9 * uNight) * (.92 + .08 * sin(uTime * 2.3 + vW.x * 5.)) + vC * uAmbSky * .8 + (uLightCol * sh * pow(sat(dot(n, H)), 60.) * 1.3 + sky * pow(1. - nv, 3.) * .5); }
  if (f == 10) col = vec3(1.5, .92, .38) * (.35 + uNight * 1.6) * (.92 + .08 * sin(uTime * 9.) * sin(uTime * 5.3));
  col += vec3(.55, .16, .07) * uFlash * (.35 + .9 * pow(1. - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.5));
  gl_FragColor = vec4(finish(haze(col, vW)), 1.);
}
#endif`;
// The drawn line: the same body a little fatter, inside out, in dark ink of its own colour.
const inkOf = (V, F, extra = {}) => material(V, F, { ...extra, defines: { INK: 1 }, side: THREE.BackSide }); let inkMat;
export function outline(m, mat = (inkMat ??= inkOf(V, F, { uniforms: { uFlash: { value: 0 } } }))) {
  const k = m.isSkinnedMesh ? new THREE.SkinnedMesh(m.geometry, mat) : new THREE.Mesh(m.geometry, mat); if (m.isSkinnedMesh) k.bind(m.skeleton, m.bindMatrix); k.frustumCulled = false; k.userData.ink = true; m.add(k); return m;
}
export function fabric() {
  const uniforms = { uFlash: { value: 0 } }, o = { uniforms, side: THREE.DoubleSide, alphaToCoverage: true }, m = material(V, F, o);
  m.userData.depth = material(V, F, { ...o, alphaToCoverage: false, defines: { DEPTH: 1 }, colorWrite: false }); return m;
}
let shared; export const plainFabric = () => (shared ??= fabric());

const lerp = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2;
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const colour = new Map(), rgb = (c) => { if (Array.isArray(c)) return c; let v = colour.get(c); if (!v) { const k = new THREE.Color(c); colour.set(c, (v = [k.r, k.g, k.b])); } return v; };
export const shade = (c, k, tint) => { const a = rgb(c); return tint ? a.map((v, i) => lerp(v, rgb(tint)[i], k)) : a.map((v) => v * k); };

export class Sculpt {
  constructor(bones) { this.bones = bones; this.p = []; this.n = []; this.c = []; this.u = []; this.f = []; this.si = []; this.sw = []; this.i = []; }
  weights(w) {
    let e = typeof w === 'string' ? [[w, 1]] : Object.entries(w).filter((q) => q[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = e.reduce((a, q) => a + q[1], 0) || 1;
    for (let k = 0; k < 4; k++) { const id = e[k] ? this.bones[e[k][0]] : 0; if (id === undefined) throw new Error('no bone ' + e[k][0]); this.si.push(id); this.sw.push(e[k] ? e[k][1] / s : 0); }
  }
  // A grid of points, wrapped sideways if closed. at(i, j) gives { p, c, w, u, s }.
  grid(cols, rows, at, { fab = 'wool', closed = true, flip = false } = {}) {
    const base = this.p.length / 3, P = [], id = FAB[fab];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const q = at(i, j); P.push(q.p); this.p.push(...q.p); this.c.push(...rgb(q.c)); this.u.push(q.u[0], q.u[1]); this.f.push(q.f !== undefined ? FAB[q.f] : id, q.s || 0); this.weights(q.w); }
    const W = cols + 1, get = (i, j) => P[Math.max(0, Math.min(rows, j)) * W + (closed ? ((i % cols) + cols) % cols : Math.max(0, Math.min(cols, i)))];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      let a = get(i - 1, j), b = get(i + 1, j); const c = get(i, j - 1), d = get(i, j + 1); let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]; const vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      if (Math.abs(ux) + Math.abs(uy) + Math.abs(uz) < 1e-6) { const o = get(i, j === 0 ? 1 : j - 1), k = j === 0 ? -1 : 1, e = get(i + (cols >> 1), j === 0 ? 1 : j - 1), y = [(P[j * W + i][0] - (o[0] + e[0]) / 2), (P[j * W + i][1] - (o[1] + e[1]) / 2), (P[j * W + i][2] - (o[2] + e[2]) / 2)]; const l = Math.hypot(...y) || 1; this.n.push(y[0] / l, y[1] / l, y[2] / l); continue; }
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (Math.hypot(nx, ny, nz) || 1) * (flip ? -1 : 1); this.n.push(nx / l, ny / l, nz / l);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = base + j * W + i, b = a + 1, c = a + W, d = c + 1; if (flip) this.i.push(a, c, b, b, c, d); else this.i.push(a, b, c, b, d, c); }
    return this;
  }
  /* A tube through rings { p: [x, y, z], r: [halfWidth, front, back] or number, w: bones, n: squareness }.
     Rings may run any way; ax gives the sideways axis and the third axis follows. Ends close if cap is set. */
  loft(rings, { seg = 16, sub = 4, fab = 'wool', color = '#888', fold = 0, folds = 9, foldAt = 1, sway = 0, cap = [0, 0], disp, paint, ax = [1, 0, 0], weight, gap = 0, rough = 0, turn = 0, paintFab } = {}) {
    const R = rings.map((q) => ({ ...q, r: typeof q.r === 'number' ? [q.r, q.r, q.r] : q.r.length === 2 ? [q.r[0], q.r[1], q.r[1]] : q.r, n: q.n ?? 2 }));
    if (cap[0]) R.unshift({ ...R[0], p: R[0].p.map((v, i) => v - (R[1].p[i] - R[0].p[i]) / (Math.hypot(...R[1].p.map((a, k) => a - R[0].p[k])) || 1) * R[0].r[1] * cap[0]), r: [0, 0, 0] });
    if (cap[1]) { const a = R.at(-1), b = R.at(-2); R.push({ ...a, p: a.p.map((v, i) => v + (v - b.p[i]) / (Math.hypot(...a.p.map((q, k) => q - b.p[k])) || 1) * a.r[1] * cap[1]), r: [0, 0, 0] }); }
    const rows = (R.length - 1) * sub, S = []; let len = 0;
    for (let j = 0; j <= rows; j++) {
      const k = Math.min(R.length - 2, Math.floor(j / sub)), t = j / sub - k, a = R[Math.max(0, k - 1)], b = R[k], c = R[k + 1], d = R[Math.min(R.length - 1, k + 2)], q = {};
      q.p = [0, 1, 2].map((i) => cr(a.p[i], b.p[i], c.p[i], d.p[i], t)); const capT = b.r[0] === 0 ? Math.sqrt(1 - (1 - t) ** 2) : c.r[0] === 0 ? 1 - Math.sqrt(1 - t * t) : null;
      q.r = [0, 1, 2].map((i) => (capT !== null ? lerp(b.r[i], c.r[i], capT) : Math.max(0, cr(a.r[i], b.r[i], c.r[i], d.r[i], t)))); q.n = lerp(b.n, c.n, t); q.c = b.c && c.c ? shade(b.c, t, c.c) : b.c || c.c; q.sag = lerp(b.sag || 0, c.sag || 0, t);
      if (!weight) { q.w = {}; for (const [s, k2] of [[b.w, 1 - t], [c.w, t]]) for (const [n, v] of typeof s === 'string' ? [[s, 1]] : Object.entries(s)) q.w[n] = (q.w[n] || 0) + v * k2; }
      if (j) len += Math.hypot(...q.p.map((v, i) => v - S[j - 1].p[i])); q.l = len; q.t = j / rows; S.push(q);
    }
    const mean = Math.max(...S.map((q) => q.r[0])), dn = S.at(-1).p[1] + S.at(-1).p[0] * 0.001 < S[0].p[1] + S[0].p[0] * 0.001, up = dn ? -1 : 1;
    return this.grid(seg, rows, (i, j) => {
      const q = S[j], a = gap + (i / seg) * (TAU - gap * 2) + turn, sn = Math.sin(a), cs = Math.cos(a), e = 2 / q.n; let x = Math.sign(sn) * Math.abs(sn) ** e * q.r[0], z = Math.sign(cs) * Math.abs(cs) ** e * (cs > 0 ? q.r[1] : q.r[2]);
      const A = S[Math.max(0, j - 1)].p, B = S[Math.min(rows, j + 1)].p; let ty = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]; const l = Math.hypot(...ty) || 1; ty = ty.map((v) => v / l);
      const dot = ax[0] * ty[0] + ax[1] * ty[1] + ax[2] * ty[2]; let X = ax.map((v, k) => v - ty[k] * dot); const lx = Math.hypot(...X) || 1; X = X.map((v) => v / lx); const Z = [(X[1] * ty[2] - X[2] * ty[1]) * up, (X[2] * ty[0] - X[0] * ty[2]) * up, (X[0] * ty[1] - X[1] * ty[0]) * up];
      let o = 0; if (fold) o += fold * (foldAt > 0 ? q.t ** foldAt : (1 - q.t) ** -foldAt) * (Math.sin(a * folds + Math.sin(a * 3 + 1) * 1.3 + q.l * 2) + 0.4 * Math.sin(a * folds * 2.3 + 2)); if (rough) o += rough * (Math.sin(a * 3 + q.l * 71) * Math.sin(q.l * 47 + a * 2) + 0.6 * Math.sin(a * 7 - q.l * 90)); if (disp) o += disp(a, q);
      const rr = Math.hypot(x, z) || 1; x += (x / rr) * o; z += (z / rr) * o;
      const p = [0, 1, 2].map((k) => q.p[k] + X[k] * x + Z[k] * z); p[1] -= q.sag * (1 - cs) * 0.5;
      return { p, c: paint ? paint(a, q, p) : q.c || color, w: weight ? weight(a, q, p) : q.w, u: [a * mean, q.l], s: typeof sway === 'function' ? sway(q, a) : sway, f: paintFab ? paintFab(a, q, p) : undefined };
    }, { fab, closed: !gap, flip: dn });
  }
  // Ellipsoid, for buckles, buns and noses.
  blob(p, r, w, { fab = 'wool', color = '#888', seg = 12, rot, sway = 0, paint } = {}) {
    const R = typeof r === 'number' ? [r, r, r] : r, m = rot && new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)), v = new THREE.Vector3(), rows = Math.max(6, (seg * 0.7) | 0);
    return this.grid(seg, rows, (i, j) => { const a = (i / seg) * TAU, b = (j / rows) * Math.PI, d = [Math.sin(b) * Math.sin(a), -Math.cos(b), Math.sin(b) * Math.cos(a)]; v.set(d[0] * R[0], d[1] * R[1], d[2] * R[2]); if (m) v.applyMatrix4(m); return { p: [p[0] + v.x, p[1] + v.y, p[2] + v.z], c: paint ? paint(d) : color, w, u: fab === 'eye' ? [d[0], d[1]] : [a * R[0], b * R[1]], s: sway }; }, { fab });
  }
  // Rounded bar between two points.
  bar(a, b, r, w, o = {}) { const r2 = o.r2 ?? r, e = Math.abs(b[1] - a[1]) > Math.hypot(b[0] - a[0], b[2] - a[2]) * 0.5 ? [1, 0, 0] : [0, 1, 0]; return this.loft([{ p: a, r, w: o.w1 || w }, { p: b, r: r2, w: o.w2 || w }], { seg: 8, sub: 2, ax: e, cap: [0.6, 0.6], ...o }); }
  // Curved bar through several points.
  cord(pts, r, w, o = {}) { return this.loft(pts.map((p, i) => ({ p, r: Array.isArray(r) ? r[i] : r, w: Array.isArray(w) ? w[i] : w })), { seg: 7, sub: 3, cap: [0.6, 0.6], ax: o.ax || [0.3, 0, 1], ...o }); }
  plank(m, w, h, d, bone, o = {}) { // box with softened look: six small grids
    const M = m.isMatrix4 ? m : new THREE.Matrix4().makeTranslation(...m), v = new THREE.Vector3();
    for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) this.grid(1, 1, (i, j) => { const q = [0, 0, 0], A = (ax + 1) % 3, B = (ax + 2) % 3, S3 = [w / 2, h / 2, d / 2]; q[ax] = s * S3[ax]; q[A] = (i ? 1 : -1) * S3[A]; q[B] = (j ? 1 : -1) * S3[B]; v.set(...q).applyMatrix4(M); return { p: [v.x, v.y, v.z], c: o.color || '#888', w: bone, u: [q[A], q[B]], s: 0 }; }, { closed: false, fab: o.fab || 'wood', flip: s < 0 });
    return this;
  }
  /* A tapered lock of hair along points; width across, thin through. */
  lock(pts, width, w, { color = '#333', fab = 'hair', sway = 0, curl = 0.35, tip = 0.12, out = [0, 0, 1], seg = 3, sub = 3 } = {}) {
    const n = (pts.length - 1) * sub, S = []; let len = 0; for (let j = 0; j <= n; j++) { const k = Math.min(pts.length - 2, Math.floor(j / sub)), t = j / sub - k, g = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))], p = [0, 1, 2].map((i) => cr(g(k - 1)[i], g(k)[i], g(k + 1)[i], g(k + 2)[i], t)); if (j) len += Math.hypot(...p.map((v, i) => v - S[j - 1].p[i])); S.push({ p, l: len }); }
    const O = new THREE.Vector3(...out), T = new THREE.Vector3(), X = new THREE.Vector3(), N = new THREE.Vector3();
    const hair = fab === 'hair', n0 = this.n.length, Nn = new THREE.Vector3(); this.grid(hair ? 6 : seg, n, (i, j) => {
      const t = j / n, A = S[Math.max(0, j - 1)].p, B = S[Math.min(n, j + 1)].p; T.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize(); X.crossVectors(T, O).normalize(); N.crossVectors(X, T);
      const th = (i / 6) * Math.PI * 2, e = hair ? Math.cos(th) : (i / seg) * 2 - 1, k = width * (hair ? (0.80 + 0.9 * t * (1 - t)) * (1 - t ** 2.6 * (1 - tip * 0.3)) : (0.55 + 1.2 * t * (1 - t) + 0.45 * (1 - t)) * (1 - t ** 4 * (1 - tip))), h = -(e * e) * k * curl + (hair ? Math.sin(th) * k * 0.42 : 0), c = typeof color === 'function' ? color(t) : shade(color, 0.82 + 0.4 * t * (1 - Math.abs(e) * 0.4));
      return { p: [S[j].p[0] + X.x * e * k + N.x * h, S[j].p[1] + X.y * e * k + N.y * h, S[j].p[2] + X.z * e * k + N.z * h], c, w: typeof w === 'function' ? w(t) : w, u: [e * k + width * 3 * (pts[0][0] + 1), S[j].l], s: sway * t };
    }, { fab, closed: hair, flip: hair });
    if (hair) for (let q = n0; q < this.n.length; q += 3) { Nn.set(this.n[q], this.n[q + 1], this.n[q + 2]); if (Nn.dot(O) > -0.2) Nn.multiplyScalar(0.45).addScaledVector(O, 0.55 / O.length()).normalize(); this.n[q] = Nn.x; this.n[q + 1] = Nn.y; this.n[q + 2] = Nn.z; }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('aColor', f(this.c, 3)); g.setAttribute('aFab', f(this.f, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', f(this.sw, 4)); g.setIndex(this.i.length > 0 && this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); return g;
  }
}

// Bones from a table of [name, parent, x, y, z] in model space.
export function skeleton(table) {
  const at = {}, bones = {}, list = [], index = {};
  for (const [name, parent, x, y, z, ry = 0] of table) { const b = new THREE.Bone(); at[name] = [x, y, z]; const q = parent ? at[parent] : [0, 0, 0]; b.position.set(x - q[0], y - q[1], z - q[2]); b.rotation.y = ry; if (parent) bones[parent].add(b); b.userData.rest = b.position.clone(); index[name] = list.length; list.push(b); bones[name] = b; }
  return { bones, list, index, at };
}
// How closed-in each point is: 0 in the open, towards 1 under a cape or in the crook of an arm. Found once, by feeling
// outward from the surface through a coarse grid of everything the person wears.
export function occlude(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, C = 0.024, n = P.length / 3, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
  const D = lo.map((v, k) => Math.ceil((hi[k] - v) / C) + 3), grid = new Uint8Array(D[0] * D[1] * D[2]), at = (x, y, z) => { const a = ((x - lo[0]) / C + 1) | 0, b = ((y - lo[1]) / C + 1) | 0, c = ((z - lo[2]) / C + 1) | 0; return a < 0 || b < 0 || c < 0 || a >= D[0] || b >= D[1] || c >= D[2] ? -1 : (a * D[1] + b) * D[2] + c; };
  for (let i = 0; i < P.length; i += 3) grid[at(P[i], P[i + 1], P[i + 2])] = 1; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; grid[at((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3)] = 1; }
  const dirs = Array.from({ length: 26 }, (_, i) => { const y = 1 - (i + 0.5) / 13, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; }), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * 3, nx = N[p], ny = N[p + 1], nz = N[p + 2]; let sum = 0, hit = 0; for (const d of dirs) { const w = d[0] * nx + d[1] * ny + d[2] * nz; if (w < 0.25) continue; sum += w; for (const r of [0.055, 0.08, 0.11, 0.15]) if (grid[at(P[p] + d[0] * r + nx * 0.02, P[p + 1] + d[1] * r + ny * 0.02, P[p + 2] + d[2] * r + nz * 0.02)] === 1) { hit += w * (1.15 - r * 4); break; } } out[i] = sum ? hit / sum : 0; }
  g.setAttribute('aOcc', new THREE.BufferAttribute(out, 1)); return g;
}
export function skinned(sculpt, sk, mat = plainFabric()) {
  const m = new THREE.SkinnedMesh(occlude(sculpt.geometry()), mat); m.add(sk.list[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(sk.list), m.matrixWorld.clone()); m.frustumCulled = false; return outline(castsShadow(m));
}

/* Cloth on a grid of points, pinned along the top, pushed by wind and kept outside the body.
   pins(u) gives the top edge in its bone's space; spheres are [bone, x, y, z, radius]. */
export class Drape {
  constructor(scene, { cols = 9, rows = 9, len = 1, pins, width, color, fab = 'wool', trim, body = [], weight = 7, stiff = 0.9, lining }) {
    Object.assign(this, { cols, rows, body, pins, weight, stiff }); this.sx = []; this.sy = len / rows; this.fresh = true; const n = (cols + 1) * (rows + 1); this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.width = width;
    const col = [], uv = [], fa = [], idx = []; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const c = rgb(trim && (j === rows || i === 0 || i === cols) ? trim : typeof color === 'function' ? color(i / cols, j / rows) : color); col.push(...c); uv.push((i / cols) * width(1), (j / rows) * len); fa.push(FAB[fab], 0.35); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i; idx.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2); }
    const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', f(uv, 2)); g.setAttribute('aColor', f(col, 3)); g.setAttribute('aFab', f(fa, 2)); g.setIndex(idx);
    this.mesh = castsShadow(new THREE.Mesh(g, plainFabric())); this.mesh.frustumCulled = false; scene.add(this.mesh); this.v = new THREE.Vector3();
  }
  update(dt, bones, gust, floor, vel) {
    const { cols, rows, p, q, v } = this, W = cols + 1, w = U.uWindDir.value, k = U.uWind.value * (0.2 + gust), t = U.uTime.value, h = Math.min(dt, 0.033); if (h <= 0) return;
    for (let i = 0; i <= cols; i++) { const [b, x, y, z] = this.pins(i / cols); v.set(x, y, z).applyMatrix4(bones[b].matrixWorld); if (i === 0 && !this.fresh && Math.hypot(v.x - p[0], v.y - p[1], v.z - p[2]) > 2) this.fresh = true; q[i * 3] = p[i * 3] = v.x; q[i * 3 + 1] = p[i * 3 + 1] = v.y; q[i * 3 + 2] = p[i * 3 + 2] = v.z; }
    if (this.fresh) { this.fresh = false; for (let j = 1; j <= rows; j++) for (let i = 0; i <= cols; i++) { const a = (j * W + i) * 3; p[a] = q[a] = p[i * 3]; p[a + 1] = q[a + 1] = p[i * 3 + 1] - j * this.sy; p[a + 2] = q[a + 2] = p[i * 3 + 2]; } }
    const drag = Math.exp(-h * 2.6);
    for (let j = 1; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const a = (j * W + i) * 3, ph = t * 5.5 - j * 0.55 + i * 0.5, fl = (Math.sin(ph) + 0.5 * Math.sin(ph * 1.7 + i)) * 2.3 * Math.min(k + (vel ? Math.hypot(vel.x, vel.z) * 0.06 : 0), 1.8);
      const fx = w.x * k * 5.5 - w.y * fl - (vel ? vel.x * 0.55 : 0), fz = w.y * k * 5.5 + w.x * fl - (vel ? vel.z * 0.55 : 0), x = p[a], y = p[a + 1], z = p[a + 2];
      p[a] += (x - q[a]) * drag + fx * h * h; p[a + 1] += (y - q[a + 1]) * drag - this.weight * h * h; p[a + 2] += (z - q[a + 2]) * drag + fz * h * h; q[a] = x; q[a + 1] = y; q[a + 2] = z;
    }
    const S = this.body.map(([b, x, y, z, r]) => { v.set(x, y, z).applyMatrix4(bones[b].matrixWorld); return [v.x, v.y, v.z, r]; });
    const pull = (a, b, d, ka) => { const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.hypot(x, y, z) || 1e-5, m = ((l - d) / l) * 0.5, A = a < W * 3 ? 0 : 1, B = b < W * 3 ? 0 : 1, s = A + B; if (!s) return; const f = (m * 2 * ka) / s; p[a] += x * f * A; p[a + 1] += y * f * A; p[a + 2] += z * f * A; p[b] -= x * f * B; p[b + 1] -= y * f * B; p[b + 2] -= z * f * B; };
    for (let n = 0; n < 5; n++) {
      for (let j = 0; j <= rows; j++) { const sx = this.width(j / rows) / cols; for (let i = 0; i <= cols; i++) { const a = (j * W + i) * 3; if (j < rows) pull(a, a + W * 3, this.sy, 1); if (i < cols && j) pull(a, a + 3, sx, this.stiff); if (j < rows - 1) { const b = a + W * 6, l = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]); if (l < this.sy * 1.7) pull(a, b, this.sy * 1.7, 0.25); } } }
      for (let a = W * 3; a < p.length; a += 3) { for (const [x, y, z, r] of S) { const dx = p[a] - x, dy = p[a + 1] - y, dz = p[a + 2] - z, l = dx * dx + dy * dy + dz * dz; if (l < r * r) { const m = r / (Math.sqrt(l) || 1e-5); p[a] = x + dx * m; p[a + 1] = y + dy * m; p[a + 2] = z + dz * m; } } if (p[a + 1] < floor + 0.03) p[a + 1] = floor + 0.03; }
    }
    const P = this.mesh.geometry.attributes.position, N = this.mesh.geometry.attributes.normal; P.array.set(p);
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const a = (j * W + i) * 3, l = i ? a - 3 : a, r = i < cols ? a + 3 : a, u = j ? a - W * 3 : a, d = j < rows ? a + W * 3 : a, ux = p[r] - p[l], uy = p[r + 1] - p[l + 1], uz = p[r + 2] - p[l + 2], vx = p[d] - p[u], vy = p[d + 1] - p[u + 1], vz = p[d + 2] - p[u + 2]; let x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux; const m = Math.hypot(x, y, z) || 1; N.array[a] = x / m; N.array[a + 1] = y / m; N.array[a + 2] = z / m; }
    P.needsUpdate = N.needsUpdate = true;
  }
}
