// Everyone's face. The head is sculpted and painted by another artist (credits in README.md); here it is reshaped,
// recoloured and lit for each person, and rides on their head bone. Blinking and speaking nudge the paint itself.
import * as THREE from 'three';
import { material } from './shared.js';
import { castsShadow } from './props.js';
import { outline } from './body.js';

const V = /* glsl */`
attribute float kind, occ; varying vec3 vW, vN, vO; varying vec2 vUv; varying float vOcc; flat varying float vK;
uniform float uBlink, uTalk; uniform vec4 uBuild, uEyes; // jaw, length, nose, fullness; eye size, tilt, openness, spacing
void main() {
  vec3 p = position; float s = p.x < 0. ? -1. : 1., face = smoothstep(-.03, .01, p.z), low = smoothstep(-.030, -.090, p.y); vec2 c = vec2(.0345, -.001), e = vec2(abs(p.x), p.y) - c;
  if (kind < .5 || kind > 1.5) {
    float lid = smoothstep(-.010, .003, e.y) * smoothstep(.030, .012, e.y) * smoothstep(.034, .016, abs(e.x)) * step(0., p.z) * step(kind, .5); float shut = mix(-uEyes.z, 1., uBlink);
    p.y -= lid * shut * .0150; p.z += lid * max(shut, 0.) * .0025;
    float near = smoothstep(.034, .013, length(e * vec2(1., 1.15))) * step(-.005, p.z); vec2 g = vec2(abs(p.x), p.y) - c; g = mix(g, vec2(g.x, g.y + g.x * uEyes.y) * (1. + uEyes.x), near); p.x = s * (c.x + g.x + uEyes.w * near * .004); p.y = c.y + g.y;
    p.x *= 1. + uBuild.x * .16 * low + uBuild.w * .07 * face * smoothstep(-.015, -.055, position.y); p.y += min(p.y + .02, 0.) * uBuild.y;
    p.z += uBuild.z * .0050 * face * smoothstep(.014, .004, abs(position.x)) * smoothstep(-.052, -.044, position.y) * smoothstep(.002, -.030, position.y);
    if (kind < .5) p.y -= uTalk * .0055 * smoothstep(-.0685, -.0725, position.y) * smoothstep(-.150, -.095, position.y) * face;
  }
  vO = position; vec4 w = modelMatrix * vec4(p, 1.); vN = normalize(mat3(modelMatrix) * normal); vW = w.xyz; vUv = uv; vK = kind; vOcc = occ;
  #ifdef INK
  float far = distance(w.xyz, cameraPosition); w.xyz += vN * clamp(far * .0017, .0007, .03) * smoothstep(90., 40., far);
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
  #ifdef INK
  if (kind > 1.5) gl_Position = vec4(2., 2., 2., 1.);
  #endif
}`;
const F = /* glsl */`
varying vec3 vW, vN, vO; varying vec2 vUv; flat varying float vK; varying float vOcc; uniform float uFlash; uniform vec3 uSkin, uHair, uIris, uBrow; uniform vec4 uMarks; /* man, freckles, stubble, age */ uniform mat4 modelMatrix; uniform sampler2D tPaint;
#ifdef DEPTH
void main() { gl_FragColor = vec4(1.); }
#elif defined(INK)
void main() { gl_FragColor = vec4(finish(haze(ink(vK > .5 ? uHair * .8 : uSkin * vec3(.6, .3, .25), vW), vW)), 1.); }
#else
float spot(vec2 p, vec2 c, vec2 r) { return smoothstep(1.2, .75, length((p - c) / r)); }
void main() {
  vec3 t = texture(tPaint, vUv).rgb, c = t, n = normalize(vN); float l = dot(t, vec3(.3, .6, .1)); if (!gl_FrontFacing) n = -n; int k = int(vK + .5); vec2 q = vec2(abs(vO.x), vO.y); float front = step(0., vO.z);
  if (k == 1) c = uHair * mix(.30, 1.30, smoothstep(.12, .85, pow(l, .55)));
  else if (k == 0) { // the artist's own brushwork, carried over to another skin
    const vec3 ref = vec3(.80, .50, .29); vec3 r = t / ref; float m = dot(r, vec3(.3, .6, .1));
    float eye = spot(q, vec2(.0355, .001), vec2(.0300, .0175)) * front, brow = spot(q, vec2(.036, .0265), vec2(.034, .0125)) * front, lips = spot(q, vec2(0., -.069), vec2(.0300, .0150)) * front, red = smoothstep(.62, .46, t.g / max(t.r, .001));
    float shape = mix(1., clamp(m, 0., 1.25), .78); shape = mix(shape, max(shape, .93), smoothstep(-.080, -.086, vO.y) * smoothstep(.055, .03, q.x) * front); c = uSkin * mix(vec3(shape), vec3(shape) * clamp(r / max(m, .05), .6, 1.5), .35);
    float dark = smoothstep(.17, .035, l); c = mix(c, vec3(.030, .017, .020), dark * eye); c = mix(c, uBrow, smoothstep(.26, .06, l) * brow * (1. - eye * dark)); // lashes and brows
    c = mix(c, uSkin * vec3(.80, .52, .47) * mix(.72, 1.15, smoothstep(.10, .45, l)), lips * red * mix(.85, .32, uMarks.x)); c = mix(c, uSkin * vec3(.24, .09, .09), lips * smoothstep(.13, .03, l));
    c = mix(c, uSkin * vec3(1.05, .72, .68), (.55 - .3 * uMarks.x) * front * smoothstep(1., .1, length((q - vec2(.047, -.030)) / vec2(.022, .014))));
    if (uMarks.y > 0.) { vec2 g = vO.xy * 210., i = floor(g); vec4 h = hash42(i + 7.); c = mix(c, uSkin * vec3(.72, .48, .38), uMarks.y * .65 * step(.62, h.z) * smoothstep(.26, .16, length(fract(g) - .3 - .4 * h.xy)) * front * smoothstep(1., .5, length((q - vec2(.028, -.029)) / vec2(.034, .015)))); }
    c = mix(c, uBrow * .6 + c * .45, uMarks.z * .42 * front * smoothstep(-.050, -.072, vO.y + q.x * .22) * (1. - lips * red));
    float crease = smoothstep(.0016, .0004, abs(q.x - .021 + (vO.y + .045) * .38)) * smoothstep(-.074, -.062, vO.y) * smoothstep(-.042, -.050, vO.y) + smoothstep(.0011, .0003, abs(vO.y - .058 - .002 * cos(q.x * 90.))) * smoothstep(.036, .015, q.x); c = mix(c, uSkin * vec3(.60, .36, .32), crease * uMarks.w * .75 * front);
  } else if (k == 2) { // irises: a dark ring, a pupil, light pooling below and a glint above
    vec2 p = vec2(q.x - .0338, vO.y + .0022); float r = length(p * vec2(1., .90)), w = fwidth(r); vec3 iris = uIris * mix(.42, 1.50, smoothstep(.005, -.011, p.y)); iris = mix(iris, uIris * .16, smoothstep(.0088, .0112, r)); iris = mix(iris, vec3(.012, .012, .018), smoothstep(.0050 + w, .0050 - w, r));
    c = mix(vec3(.66, .63, .64), iris, smoothstep(.0122 + w, .0122 - w, r)); c *= mix(.42, 1., smoothstep(.0085, .0018, vO.y)); vec2 g = vec2(vO.x - sign(vO.x) * .0338, vO.y); c = mix(c, vec3(1.5), smoothstep(.0027 + w, .0027 - w, length(g - vec2(-.0036, .0024)))); c = mix(c, vec3(1.), .7 * smoothstep(.0014 + w, .0014 - w, length(g - vec2(.0042, -.0072)))); }
  else c = t * uSkin * 1.3;
  mat3 M = mat3(modelMatrix); vec3 egg = normalize(M * normalize(vec3(vO.x / .085, (vO.y - .01) / .16, (vO.z + .07) / .105))); n = normalize(mix(n, egg, k == 1 ? .45 : .80));
  float cloud = cloudShade(vW), thrown = mix(1., shadowAt(vW + egg * .05), smoothstep(.15, .55, dot(n, uLightDir))); c = k == 2 ? c : pastel(c);
  vec3 col = cel(c, normalize(n + uLightDir * (k == 1 ? .1 : .45)), thrown, cloud, k == 1 ? .16 : .24, k == 1 ? vec3(1.06, .97, .94) : vec3(1.20, .82, .74), k == 2 ? 0. : vOcc);
  if (k == 2) col = c * (mix(uAmbGround, uAmbSky, .7) + uLightCol * cloud * mix(.20, .40, smoothstep(.2, .8, thrown)));
  if (k == 1) { vec3 H = normalize(uLightDir + normalize(cameraPosition - vW)), up = normalize(M * vec3(0., 1., 0.)); float band = dot(normalize(up - egg * dot(up, egg) + 1e-4), H); col += uLightCol * cloud * smoothstep(.2, .8, thrown) * c * .55 * smoothstep(.13, .06, abs(band - .02 + (l - .3) * .25)) * smoothstep(.2, .5, dot(egg, H)); }
  gl_FragColor = vec4(finish(haze(col + vec3(.55, .16, .07) * uFlash, vW)), 1.);
}
#endif`;

const kept = {}, ready = {};
export const face = (id) => ready[id];
export const loadFace = (id) => (kept[id] ??= (async () => {
  const dir = new URL(`../models/${id}/`, import.meta.url).href, blobs = new THREE.ImageBitmapLoader(); blobs.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const [{ n, i, split }, bin, img] = await Promise.all([fetch(dir + 'head.json').then((r) => r.json()), fetch(dir + 'head.bin').then((r) => { if (!r.ok) throw new Error('missing head ' + id); return r.arrayBuffer(); }), blobs.loadAsync(dir + 'paint.webp')]);
  const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const a = {}; let o = 0; for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['kind', 1], ['occ', 1], ['bare', 1]]) { a[name] = new THREE.BufferAttribute(new Float32Array(bin, o, n * size), size); o += n * size * 4; }
  const make = (count, occ) => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'kind']) g.setAttribute(k, a[k]); g.setAttribute('occ', occ); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, o, count), 1)); return g; };
  return (ready[id] = { g: make(i, a.occ), bare: make(split, a.bare), t });
})().catch((e) => { delete kept[id]; throw e; }));

export function wearFace(id, bone, at, scale, f, { skin, hair }) {
  const { g, bare, t } = ready[id], c = (v, k = 1) => ({ value: new THREE.Color(v).multiplyScalar(k) }), v = (...a) => ({ value: new THREE.Vector4(...a) }), man = f.female ? 0 : 1;
  const uniforms = { uFlash: { value: 0 }, uBlink: { value: 0 }, uTalk: { value: 0 }, tPaint: { value: t }, uSkin: c(skin), uHair: c(hair), uBrow: c(f.browColor || hair, 0.34), uIris: c(f.iris),
    uBuild: v((f.jaw - 0.95) * 2.2 + man * 0.55, (f.length - 1) * 1.2 + man * 0.05, (f.nose - 1) * 1.6 + man * 0.7, f.full + (f.cheek - 1) * 0.6), uEyes: v((f.eye - 1) * 0.8 + (man ? -0.02 : 0.16), f.tilt * 0.35, (f.calm ? 0.10 : 0.26) - 0.10 * f.age, (f.space - 1) * 6), uMarks: v(man, f.freckles, f.stubble, f.age) };
  const make = (defines, extra) => material(V, F, { uniforms, defines, ...extra }), mat = make({}, { side: THREE.DoubleSide }); mat.userData.depth = make({ DEPTH: 1 }, { side: THREE.DoubleSide, colorWrite: false });
  const m = outline(castsShadow(new THREE.Mesh(f.ownHair ? g : bare, mat)), make({ INK: 1 }, { side: THREE.BackSide })); m.frustumCulled = false; m.position.set(...at); m.scale.setScalar(scale); bone.add(m); return m;
}
await loadFace('mishu').catch((e) => console.warn('Drawn faces instead:', e.message)); // everyone needs it, so it comes first
