// Terrain, water and sky.
import * as THREE from 'three';
import { material, U } from './shared.js';
import { N, TEXEL, SIZE, heights, WHORLS } from './world.js';

const CELLS = 64, CHUNKS = N / CELLS, CH = CELLS * TEXEL;

function chunkGeometry(step) {
  const n = CELLS / step, pos = [], idx = [], W = n + 3; // one extra ring forms a skirt
  for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) {
    const s = i < 0 || j < 0 || i > n || j > n;
    pos.push(Math.min(n, Math.max(0, i)) * step, s ? 1 : 0, Math.min(n, Math.max(0, j)) * step);
  }
  for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.setAttribute('aChunk', new THREE.InstancedBufferAttribute(new Float32Array(CHUNKS * CHUNKS * 2), 2).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}

const vert = /* glsl */`
attribute vec2 aChunk; varying vec3 vW;
void main() {
  vec2 ij = aChunk + position.xz; vec2 xz = (ij + .5) * ${TEXEL} - WORLD * .5;
  float h = texelFetch(uHeight, ivec2(clamp(ij, 0., ${N - 1}.)), 0).r;
  vW = vec3(xz.x, h - position.y * 6., xz.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;
const frag = /* glsl */`
varying vec3 vW;
void main() {
  vec2 p = vW.xz; vec4 H = texture(uHeight, worldUV(p)), M = texture(uMask, worldUV(p));
  vec3 n = vec3(H.y, sqrt(max(0., 1. - dot(H.yz, H.yz))), H.z);
  float dist = distance(vW, cameraPosition), near = exp(-dist / 70.);
  vec4 fine = texture(uNoise, p / 9.), mid = texture(uNoise, p / 41.);
  vec3 L = uLightDir, V = normalize(cameraPosition - vW);

  vec4 md = texture(uMeadow, worldUV(p)); vec3 tip = duskTone(md.rgb * md.rgb), root = tip * GRASS_ROOT;
  float gust = gustNear(p) * min(uWind, 1.6), cover = md.a;
  vec3 grass = mix(root, tip, .58 + (fine.a - .5) * .25) * (.72 + .56 * texture(uNoise, p / 24.).a);
  grass = mix(grass, duskTone(vec3(.330, .300, .165)), sat(gust * .50));
  // Close by, the floor under the blades: thatch, moss and crumbs of soil, darkest where the sward is thick.
  float t1 = texture(uNoise, vec2(p.x + p.y * .6, p.y - p.x * .5) / vec2(1.7, .55)).a, t2 = texture(uNoise, vec2(p.x - p.y * .8, p.y + p.x * .7) / vec2(.5, 1.5)).a, crumb = texture(uNoise, p / .83).a, th = max(t1, t2);
  vec3 litter = mix(vec3(.040, .031, .019), vec3(.150, .118, .066), smoothstep(.35, .9, th * .7 + crumb * .35)); litter = mix(litter, vec3(.045, .070, .020) * (.5 + crumb), smoothstep(.45, .7, fine.r) * .7);
  litter = mix(duskTone(litter) * mix(1.25, .80, cover * M.r), mix(root, tip, .25 + .5 * th) * (.62 + .5 * crumb), sat(cover * 1.15) * M.r * .82); // turf shows between the blades, not bare earth
  grass = mix(grass * mix(.75, 1., cover), litter, smoothstep(62., 7., dist) * mix(1., .92, cover));
  // Chalk: horizontal beds, dark flint seams, weathered streaks.
  float y = vW.y + mid.r * 3.;
  float bed = texture(uNoise, vec2(y / 21., (p.x + p.y) / 900.)).r, seam = smoothstep(.62, .7, texture(uNoise, vec2((p.x - p.y) / 50., y / 5.3)).a) * smoothstep(.55, .75, sin(y * 1.35) * .5 + .5);
  float streak = texture(uNoise, vec2((p.x + p.y * .7) / 11., vW.y / 46.)).a;
  vec3 chalk = mix(vec3(.44, .41, .33), vec3(.66, .63, .54), bed) * (.66 + .44 * streak); chalk = mix(chalk, vec3(.20, .22, .23), seam * .6);
  // Older, darker rock under the moor and the northern range: broken faces with moss on the ledges.
  vec4 ld = texture(uLand, worldUV(p)); float old = sat(ld.b * 1.4 + smoothstep(48., 80., vW.y + mid.r * 14.) * step(p.y, 100.) ), f1 = texture(uNoise, vec2((p.x + p.y) / 23., vW.y / 9.)).a, f2 = texture(uNoise, vec2((p.x - p.y) / 7., vW.y / 4.)).a, joint = smoothstep(.09, .0, abs(f1 - .5)) * .6 + smoothstep(.06, .0, abs(f2 - .52)) * .4;
  vec3 stone = mix(vec3(.150, .148, .140), vec3(.330, .322, .295), f1 * .6 + f2 * .4) * (1. - .5 * joint); stone = mix(stone, vec3(.085, .110, .045), smoothstep(.42, .62, n.y + f2 * .3 - .15) * .8); chalk = mix(chalk, stone, old);
  float cut = 0.; ${WHORLS.map(([a, b, R, q, s]) => `{ vec2 o = p - vec2(${a}., ${b}.); float d = length(o); if (d < ${R + 3}.) { float e = abs(fract(d / ${q}. - ${s}. * atan(o.y, o.x) / 6.2831853) - .5) * ${q}.; cut = max(cut, smoothstep(${(q * 0.25).toFixed(2)}, ${(q * 0.19).toFixed(2)}, e + (fine.a - .5) * .5) * smoothstep(${R + 1}., ${R - 1}., d)); } }`).join(' ')}
  vec3 soil = mix(vec3(.205, .162, .105), vec3(.375, .315, .215), fine.a * .7 + mid.r * .3) * (.82 + .3 * crumb);
  vec3 sand = mix(vec3(.36, .31, .21), vec3(.52, .46, .33), mid.a);

  float steep = smoothstep(.76, .64, n.y + (mid.a - .5) * .12), shore = smoothstep(1.7, .8, vW.y + (mid.r - .5) * 1.2);
  vec3 c = mix(grass, soil, M.g); c = mix(c, sand * (vW.y < .15 ? .6 : 1.), shore); c = mix(c, chalk, steep); c *= 1. - .42 * uWet * (1. - .4 * steep);
  c = mix(c, vec3(.74, .72, .64) * (.82 + .3 * fine.a), cut);
  float veg = (1. - cut) * (1. - steep) * (1. - shore) * (1. - M.g);

  n = normalize(n + vec3(fine.a - .5, 0., fine.r - .5) * mix(.35, .15, veg) * (.3 + near));
  float sh = shadowAt(vW + n * .12) * cloudShade(vW), ndl = dot(n, L);
  float dif = mix(band(sat(ndl)), band(sat(ndl * .85 + .15)), veg);
  // Broad strokes of colour laid along the slope.
  vec2 along = normalize(vec2(-n.z, n.x) + 1e-4); float st = texture(uNoise, vec2(dot(p, along) / 90., dot(p, vec2(-along.y, along.x)) / 15.)).a, st2 = texture(uNoise, p / 260.).r; c *= mix(vec3(.80, .93, 1.04), vec3(1.18, 1.07, .84), smoothstep(.3, .7, st * .55 + st2 * .45));
  // Distant turf glows against the light just as the blades do.
  float back = pow(sat(dot(-V, L)), 3.) * veg, under = mix(1., mix(1., swardLight(.8) + .12, M.r * cover), veg * near);
  vec3 amb = mix(uAmbGround, uAmbSky, n.y * .5 + .5) * H.a;
  vec3 col = c * (uLightCol * sh * under * (dif + back * vec3(1.1, 1.0, .5) * (1. - near)) + amb * mix(1., .55, near * veg));
  gl_FragColor = vec4(finish(haze(col, vW)), 1.);
}`;

export function createTerrain() {
  const mat = material(vert, frag), group = new THREE.Group();
  const lods = [1, 2, 4, 8].map((s) => { const m = new THREE.Mesh(chunkGeometry(s), mat); m.frustumCulled = false; m.renderOrder = 1; group.add(m); return m; });
  const caster = new THREE.Mesh(chunkGeometry(2), material(vert, 'void main() { gl_FragColor = vec4(1.); }', { colorWrite: false }));
  caster.frustumCulled = false; caster.layers.set(1); group.add(caster);
  const boxes = [];
  for (let cj = 0; cj < CHUNKS; cj++) for (let ci = 0; ci < CHUNKS; ci++) {
    let lo = 1e9, hi = -1e9;
    for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) { const h = heights[Math.min(N - 1, cj * CELLS + j) * N + Math.min(N - 1, ci * CELLS + i)]; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    const x = (ci * CELLS + 0.5) * TEXEL - SIZE / 2, z = (cj * CELLS + 0.5) * TEXEL - SIZE / 2;
    if (hi > -12) boxes.push({ i: ci * CELLS, j: cj * CELLS, box: new THREE.Box3(new THREE.Vector3(x, lo - 6, z), new THREE.Vector3(x + CH, hi, z + CH)) });
  }
  const put = (m, b, k) => m.geometry.attributes.aChunk.setXY(k, b.i, b.j);
  const update = (cam, frustum, focus) => {
    const count = [0, 0, 0, 0]; let c = 0;
    for (const b of boxes) {
      if (b.box.distanceToPoint(focus) < 110) put(caster, b, c++);
      if (!frustum.intersectsBox(b.box)) continue;
      const d = b.box.distanceToPoint(cam), l = d < 290 ? 0 : d < 520 ? 1 : d < 700 ? 2 : 3;
      put(lods[l], b, count[l]++);
    }
    lods.forEach((m, l) => { m.geometry.instanceCount = count[l]; m.visible = count[l] > 0; m.geometry.attributes.aChunk.needsUpdate = true; });
    caster.geometry.instanceCount = c; caster.geometry.attributes.aChunk.needsUpdate = true;
  };
  return { group, update };
}

export function createWater() {
  const g = new THREE.PlaneGeometry(24000, 24000, 1, 1).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, material(/* glsl */`
varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, /* glsl */`
varying vec3 vW;
void main() {
  vec2 p = vW.xz, uv = worldUV(p); vec2 inside = step(abs(uv - .5), vec2(.498));
  float depth = mix(14., -texture(uHeight, uv).r, inside.x * inside.y);
  if (depth < -.05) discard;
  float dist = distance(vW, cameraPosition), calm = 1. / (1. + dist * .012);
  vec2 w = uWindDir * uWindPhase;
  vec2 a = texture(uNoise, (p - w * .16) / 13.).ra, b = texture(uNoise, (p + w.yx * vec2(.07, -.07)) / 5.1).ar, big = texture(uNoise, (p - w * .3) / 61.).rg;
  float g = gustNear(p) * uWind;
  vec2 slope = ((a - .5) * .5 + (b - .5) * .28) * (.25 + .55 * g) * calm + (big - .5) * .1;
  vec3 n = normalize(vec3(slope.x, 1., slope.y)), V = normalize(cameraPosition - vW), R = reflect(-V, n); R.y = abs(R.y);
  float fres = .03 + .97 * pow(1. - sat(dot(n, V)), 5.);
  float sh = shadowAt(vW) * cloudShade(vW);
  vec3 body = mix(vec3(.085, .25, .225), vec3(.012, .080, .115), 1. - exp(-depth * .42));
  vec3 col = body * (uLightCol * sh * sat(uLightDir.y * .8 + .2) * .8 + uAmbSky);
  col = mix(col, skyGrad(R), fres * .85);
  float spec = pow(sat(dot(R, uLightDir)), mix(90., 420., calm)); col += uLightCol * spec * sh * 2.2;
  // Lapping foam line, broken by noise.
  float lap = sin(depth * 9. - uTime * 1.3 + big.x * 9.) * .5 + .5;
  float foam = smoothstep(.55, .0, depth + (b.x - .5) * .5) * smoothstep(.35, .8, lap * .6 + a.y * .6);
  col = mix(col, (uLightCol * sh * .6 + uAmbSky) * .85, foam * .75);
  float alpha = mix(smoothstep(-.05, 1.5, depth) * .75 + .22, 1., sat(fres + dist / 300.));
  gl_FragColor = vec4(finish(haze(col, vW)), max(alpha * smoothstep(-.05, .1, depth), foam * .8));
}`, { transparent: true, depthWrite: false }));
  mesh.renderOrder = 5; mesh.frustumCulled = false;
  return mesh;
}

export function createSky() {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material(/* glsl */`
varying vec3 vD; void main() { vD = position; vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = c.xyww; }`, /* glsl */`
varying vec3 vD;
void main() {
  vec3 d = normalize(vD); vec3 c = skyGrad(d);
  // Stars on a cube-ish grid, thinned by hash.
  if (uNight > .01 && d.y > 0.) {
    vec2 q = d.xz / (1. + d.y) * 130.; vec4 h = hash42(floor(q) + 40.);
    float s = smoothstep(mix(.05, .13, h.w * h.w), .0, length(fract(q) - .25 - h.xy * .5)) * step(.86, h.z);
    c += s * uNight * (.35 + .65 * h.w) * (.75 + .25 * sin(uTime * 2. + h.w * 40.)) * smoothstep(.02, .3, d.y) * vec3(.8, .9, 1.) * .8;
    float m = dot(d, uMoonDir); c += uNight * (smoothstep(.99935, .99955, m) * vec3(1.1, 1.1, .95) + pow(sat(m), 220.) * .10);
  }
  float s = dot(d, uSunDir); c += uGlow * smoothstep(.99955, .99975, s) * 14. * smoothstep(-.03, .02, d.y);
  float az = atan(d.z, d.x) / 6.2831853, el = d.y; vec3 warm = uGlow * pow(sat(s), 7.);
  // High, combed ice cloud.
  if (el > .03) { vec2 q = d.xz / (el + .12) * .55 + uWindDir * -uCloudPhase * .0004; q += (textureLod(uNoise, q * .23, 0.).rg - .5) * .5; vec2 r = vec2(dot(q, uWindDir), dot(q, vec2(-uWindDir.y, uWindDir.x)));
    float ci = textureLod(uNoise, vec2(r.x * .16, r.y * .75), 0.).b * .6 + textureLod(uNoise, vec2(r.x * .5, r.y * 2.6) + .3, 0.).a * .4; ci = smoothstep(.46, .82, ci) * smoothstep(.03, .22, el) * (1. - uStorm * .7); c = mix(c, uCloudLit * 1.12 + warm * .5, ci * .55); }
  // Heaped banks along the horizon, one behind another.
  for (int i = 0; i < 3; i++) { float fi = float(i), u = az + fi * .31 + uCloudPhase * (.0000022 + .0000018 * fi);
    float big = textureLod(uNoise, vec2(u * 3., .13 + fi * .27), 0.).b, heap = textureLod(uNoise, vec2(u * 9., .41 + fi * .19), 0.).r, puff = textureLod(uNoise, vec2(u * 15., el * 2.3 + fi * .3), 0.).b, curl = textureLod(uNoise, vec2(u * 41., el * 6.4 + fi * .7), 0.).b;
    float top = (.30 - .085 * fi) * smoothstep(.30, .80, big * .75 + uCover * .25) * (.45 + .75 * heap) + .012, e = top - el + (puff - .5) * .10 + (curl - .5) * .028, k = smoothstep(.0, .030, e) * smoothstep(-.01, .02, el);
    if (k > .002) { float up2 = textureLod(uNoise, vec2(u * 15. + .014 * sign(uLightDir.x * -d.z + uLightDir.z * d.x), (el + .030) * 2.3 + fi * .3), 0.).b, lit = sat(.52 + (puff - up2) * 3.0 + (curl - .5) * .55 - e * 2.6); lit = band(lit);
      vec3 cc = mix(uCloudDark, uCloudLit * 1.12, lit) + warm * (.10 + .75 * exp(-max(e, 0.) * 46.)); cc = mix(cc, skyGrad(vec3(d.x, .03, d.z)), (.62 - .20 * fi) * exp(-max(el, 0.) * (9. + 5. * fi)) + .06); c = mix(c, cc, k * (.92 - uFog * .5)); } }
  if (el > .012) { // the drifting field that also casts the shadows on the land
    vec2 p = cameraPosition.xz + d.xz / el * (520. - cameraPosition.y), w = uWindDir * uCloudPhase; float len = length(p - cameraPosition.xz);
    vec2 tw = (textureLod(uNoise, (p - w) / 410., 0.).rg - .5) * 90.; float rag = textureLod(uNoise, (p + tw - w * 1.15) / 170., 0.).b, k0 = cloudAt(p + tw * .7), k = smoothstep(.06, .95, k0 + (rag - .55) * .75 * (1. - k0 * .5)) * smoothstep(7000., 2600., len);
    if (k > .003) { vec2 l = uLightDir.xz / max(length(uLightDir.xz), .01); float thick = cloudAt(p + tw * .7 + l * 110.) * .6 + cloudAt(p + l * 260.) * .4, lit = band(sat(1. - thick * .95 + (rag - .5) * .8));
      vec3 cc = mix(uCloudDark * mix(1., .72, uStorm * k), uCloudLit * 1.1, lit * (1. - .45 * uStorm)) + warm * (1. - k * .75) * 1.1; cc = mix(cc, skyGrad(vec3(d.x, max(el * .5, .02), d.z)), smoothstep(1500., 6500., len) * .8); c = mix(c, cc, k * .96 * smoothstep(.012, .10, el)); } }
  c = mix(c * mix(1., beams(d, 1500.), smoothstep(.20, .0, el) * .6), skyGrad(vec3(d.x, .02, d.z)), uFog * .62 * smoothstep(.22, .0, el)); c += uBolt * vec3(.55, .6, .75) * (.5 + .5 * el);
  gl_FragColor = vec4(finish(c), 0.); // alpha 0 marks open sky for the sun shafts
}`, { side: THREE.BackSide, depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  return mesh;
}

// Hour, zenith, horizon, direct light, light strength, sky fill, ground fill, glow, mist, exposure
const K = [
  [0, '#0a1a3a', '#1c3557', '#8fb4e8', 0.55, '#2c5078', '#152a33', '#000000', 0.45, 1.25],
  [4.6, '#14305a', '#46607f', '#8fb4e8', 0.45, '#335a7c', '#1b2e36', '#000000', 0.9, 1.25],
  [5.8, '#2f6a9e', '#eeb088', '#ff9450', 1.4, '#5690ae', '#3a4a48', '#ff7a3c', 1.0, 1.05],
  [7.2, '#2f78b8', '#eccdaa', '#ffbd78', 3.2, '#5f98c2', '#46584e', '#ff9e58', 0.80, 0.86],
  [10, '#2373bb', '#b4dbe2', '#ffe9bf', 3.7, '#6ba3c4', '#4e6444', '#ffdc9c', 0.30, 0.72],
  [14, '#2070b8', '#aedae2', '#ffecc6', 3.7, '#6ba3c6', '#4e6444', '#ffe0a8', 0.22, 0.71],
  [17, '#2f74b0', '#f2d49a', '#ffc678', 3.7, '#6a97b6', '#565a42', '#ffb860', 0.30, 0.80],
  [18.4, '#33689b', '#f7ae6c', '#ff9c4e', 3.2, '#5f97b8', '#48524e', '#ff7830', 0.55, 1.08],
  [19.4, '#1f4a74', '#dc9a68', '#f58c50', 1.1, '#4a82a2', '#30423f', '#e0502c', 0.70, 1.22],
  [20.6, '#12285a', '#42557d', '#8fb4e8', 0.4, '#335a7c', '#1b2d38', '#000000', 0.5, 1.25],
  [24, '#0a1a3a', '#1c3557', '#8fb4e8', 0.55, '#2c5078', '#152a33', '#000000', 0.45, 1.25],
].map((r) => r.map((v) => (typeof v === 'string' ? new THREE.Color(v) : v)));
const tmp = new THREE.Color();
const setC = (u, a, b, t, k = 1) => { tmp.copy(a).lerp(b, t).multiplyScalar(k); u.value.set(tmp.r, tmp.g, tmp.b); };

const G1 = new THREE.Vector3(), grey = (u, k, m) => { const v = u.value, l = v.x * 0.3 + v.y * 0.6 + v.z * 0.1; v.lerp(G1.set(l * 0.93, l, l * 1.08), k).multiplyScalar(m); };
export function setTimeOfDay(h) {
  h = ((h % 24) + 24) % 24;
  let i = 0; while (K[i + 1][0] < h) i++;
  const a = K[i], b = K[i + 1]; let t = (h - a[0]) / (b[0] - a[0]); t = t * t * (3 - 2 * t);
  const ang = (h - 6) / 13 * Math.PI, num = (n) => a[n] + (b[n] - a[n]) * t;
  U.uSunDir.value.set(Math.cos(ang) * 0.9, Math.sin(ang) * 0.60, 0.42).normalize();
  const m = ((h + 24 - 19.5) % 24) / 10 * Math.PI;
  U.uMoonDir.value.set(Math.cos(m) * 0.7, Math.sin(m) * 0.75, -0.55).normalize();
  const day = h > 5.35 && h < 19.75, edge = day ? Math.min(h - 5.35, 19.75 - h) : Math.min(Math.abs(h - 5.35), Math.abs(h - 19.75));
  U.uLightDir.value.copy(day ? U.uSunDir.value : U.uMoonDir.value);
  U.uLightDir.value.y = Math.max(U.uLightDir.value.y, 0.13); U.uLightDir.value.normalize();
  const strength = num(4) * Math.min(1, edge / 0.55);
  setC(U.uZenith, a[1], b[1], t); setC(U.uHorizon, a[2], b[2], t); setC(U.uLightCol, a[3], b[3], t, strength);
  setC(U.uAmbSky, a[5], b[5], t, 1.35); setC(U.uAmbGround, a[6], b[6], t, 1.25); setC(U.uGlow, a[7], b[7], t);
  U.uMist.value = num(8); U.uExposure.value = num(9) * (1 + 0.75 * U.uStorm.value * (1 - 0.6 * U.uNight.value));
  U.uNight.value = day ? Math.max(0, 1 - edge / 0.7) * 0.4 : Math.min(1, 0.4 + edge / 1.2);
  // Overcast: colour drains away, direct light fails, and what is left comes from the whole sky.
  const st = U.uStorm.value, fg = U.uFog.value; if (st > 0.001 || fg > 0.001) { grey(U.uZenith, 0.80 * st, 1 - 0.55 * st); grey(U.uHorizon, 0.62 * st + 0.2 * fg, 1 - 0.40 * st); grey(U.uLightCol, 0.45 * st, 1 - 0.80 * st); grey(U.uAmbSky, 0.6 * st, 1 - 0.18 * st); grey(U.uAmbGround, 0.4 * st, 1 - 0.25 * st); U.uGlow.value.multiplyScalar(1 - 0.85 * st); }
  if (U.uBolt.value > 0.01) U.uAmbSky.value.addScalar(U.uBolt.value * 0.8);
  U.uFar.value.copy(U.uZenith.value).multiplyScalar(0.62).addScaledVector(U.uHorizon.value, 0.20).addScaledVector(U.uAmbSky.value, 0.10);
  const lit = U.uCloudLit.value, L = U.uLightCol.value, S = U.uAmbSky.value;
  lit.copy(L).multiplyScalar(0.26).addScaledVector(S, 0.44);
  U.uCloudDark.value.copy(L).multiplyScalar(0.045).addScaledVector(S, 0.51).lerp(U.uHorizon.value, 0.16);
}
