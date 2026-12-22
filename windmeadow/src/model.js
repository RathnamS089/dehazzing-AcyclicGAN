// Sculpted characters made by other artists (credits in README.md), fitted to the game's own skeleton so every move works.
import * as THREE from 'three';
import { material } from './shared.js';
import { castsShadow } from './props.js';
import { outline } from './body.js';

const V = /* glsl */`
#include <skinning_pars_vertex>
attribute vec4 tangent; varying vec3 vW, vN; varying vec4 vT; varying vec2 vUv;
void main() {
  vec3 transformed = position, objectNormal = normal, objectTangent = tangent.xyz;
  #ifdef USE_SKINNING
  #include <skinbase_vertex>
  mat4 skinMatrix = skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW; skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
  objectNormal = mat3(skinMatrix) * objectNormal; objectTangent = mat3(skinMatrix) * objectTangent;
  #include <skinning_vertex>
  #endif
  vec4 w = modelMatrix * vec4(transformed, 1.); vW = w.xyz; vN = mat3(modelMatrix) * objectNormal; vT = vec4(mat3(modelMatrix) * objectTangent, tangent.w); vUv = uv;
  #ifdef INK
  float far = distance(w.xyz, cameraPosition); w.xyz += normalize(vN) * clamp(far * .0019, .0010, .03) * smoothstep(90., 40., far);
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const F = /* glsl */`
varying vec3 vW, vN; varying vec4 vT; varying vec2 vUv; uniform float uFlash;
#ifdef DEPTH
void main() { gl_FragColor = vec4(1.); }
#elif defined(INK) || defined(LINE)
uniform sampler2D tBase; uniform vec4 uKind; void main() { vec4 b = texture2D(tBase, vUv); if (uKind.y > 0. && b.a < uKind.y) discard; gl_FragColor = vec4(finish(haze(ink(b.rgb, vW), vW)), 1.); }
#else
uniform sampler2D tBase, tNormal, tRough; uniform vec3 uTint; uniform vec4 uKind; // skin, cut-out, normal strength, roughness scale
void main() {
  vec4 b = texture2D(tBase, vUv); if (uKind.y > 0. && b.a < uKind.y) discard;
  vec3 rm = texture2D(tRough, vUv).rgb, c = b.rgb * uTint, N = normalize(vN), T = normalize(vT.xyz - N * dot(N, vT.xyz)), V = normalize(cameraPosition - vW), L = uLightDir; c = mix(c, pow(c, vec3(.72)), rm.b); float ro = clamp(rm.g * uKind.w, .12, 1.), me = rm.b;
  vec3 t = texture2D(tNormal, vUv).xyz * 2. - 1.; t.xy *= uKind.z; if (!gl_FrontFacing) N = -N; vec3 n = normalize(T * t.x + cross(N, T) * vT.w * (gl_FrontFacing ? 1. : -1.) * t.y + N * t.z);
  // Small bright details shimmer at a distance; widen their gloss by how fast the surface turns under one pixel.
  vec3 dn = fwidth(n); ro = sqrt(min(1., ro * ro + min(dot(dn, dn) * .35, .35)));
  ro = mix(ro, ro * .55, uWet * .6 * sat(n.y + .4)); c *= 1. - .18 * uWet * (1. - me);
  // Painted flat: the sculptor's colours in two tones, metal as bands of sky and ground, glints as shapes.
  n = normalize(mix(N, n, uKind.x > 0. ? .25 : .55)); c = pastel(mix(c, pow(c, vec3(.80)), me));
  float cloud = cloudShade(vW), skin = step(.5, uKind.x), thrown = mix(1., shadowAt(vW + N * .045), smoothstep(.10, .42, dot(N, L))), nv = sat(dot(n, V)); thrown = mix(thrown, .46 + .54 * thrown, skin); float sh = smoothstep(.12, .80, thrown) * cloud; vec3 H = normalize(L + V), R = reflect(-V, n), sky = skyGrad(normalize(vec3(R.x, abs(R.y) + .02, R.z)));
  vec3 col = cel(c, uKind.x > 0. ? normalize(n + L * .55) : n, thrown, cloud, uKind.x > 0. ? .16 : .09, uKind.x > 0. ? vec3(1.22, .80, .70) : vec3(1.08, .97, .94), .0);
  col = mix(col, col * mix(.60, 1.40, smoothstep(-.14, .14, R.y + .25 * sin(R.x * 5.))) + mix(sky, vec3(dot(sky, vec3(.33))), .6) * c * .35, me * .85);
  col += uLightCol * sh * smoothstep(.50, .62, pow(sat(dot(n, H)), mix(90., 14., ro))) * mix(.05, .55, me) * (.3 + c);
  col += (uLightCol * sh * .55 + uAmbSky * .35) * smoothstep(.62, .74, 1. - nv) * smoothstep(-.1, .5, dot(-V, L) + .35) * (.10 + c * .55) * .5 + vec3(.55, .16, .07) * uFlash * (.35 + .9 * pow(1. - nv, 1.5));
  gl_FragColor = vec4(finish(haze(col, vW)), 1.);
}
#endif`;

const depth = material(V, F, { defines: { DEPTH: 1 }, side: THREE.DoubleSide, colorWrite: false }), blobs = new THREE.ImageBitmapLoader(); blobs.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
export const picture = async (url, srgb) => { const t = new THREE.Texture(await blobs.loadAsync(url)); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };

const ready = {}, kept = {};
export const model = (id) => ready[id];
// Everything a character needs, fetched once. kinds: per material { skin, cut, bump, rough, tint, line }; a line is ink the sculptor drew as a shell.
export const loadModel = (id, kinds = {}) => (kept[id] ??= (async () => {
  const dir = new URL(`../models/${id}/`, import.meta.url).href, [rig, bin] = await Promise.all([fetch(dir + 'rig.json').then((r) => r.json()), fetch(dir + 'mesh.bin').then((r) => { if (!r.ok) throw new Error('missing model ' + id); return r.arrayBuffer(); })]), uFlash = { value: 0 }, mats = {};
  await Promise.all([...new Set(rig.parts.map((p) => p.mat))].map(async (m) => { const k = kinds[m] || {}, [b, n, r] = await Promise.all([picture(`${dir}${m}_b.webp`, true), picture(`${dir}${m}_n.webp`), picture(`${dir}${m}_r.webp`)]); mats[m] = material(V, F, { side: k.line ? THREE.FrontSide : THREE.DoubleSide, defines: k.line ? { LINE: 1 } : {}, uniforms: { uFlash, tBase: { value: b }, tNormal: { value: n }, tRough: { value: r }, uTint: { value: new THREE.Color(k.tint || '#fff') }, uKind: { value: new THREE.Vector4(k.skin ? 1 : 0, k.cut || 0, k.bump ?? 1, k.rough ?? 1) } } }); mats[m].userData.depth = depth; mats[m].userData.line = !!k.line; mats[m].userData.ink = material(V, F, { side: THREE.BackSide, defines: { INK: 1 }, uniforms: mats[m].uniforms }); }));
  const parts = rig.parts.map((p) => { const g = new THREE.BufferGeometry(), at = (T, [o, n]) => new T(bin, o, n), a = (name, arr, size, norm) => g.setAttribute(name, new THREE.BufferAttribute(arr, size, norm)); a('position', at(Float32Array, p.pos), 3); a('normal', at(Int8Array, p.nor), 4, true); a('tangent', at(Int8Array, p.tan), 4, true); a('uv', at(Float32Array, p.uv), 2); if (!p.prop) { a('skinIndex', at(Uint8Array, p.si), 4); a('skinWeight', at(Uint8Array, p.sw), 4, true); } g.setIndex(new THREE.BufferAttribute(at(p.wide ? Uint32Array : Uint16Array, p.idx), 1)); return { g, mat: mats[p.mat], prop: p.prop }; });
  return (ready[id] = { rig, parts, mat: mats[rig.parts[0].mat] });
})().catch((e) => { delete kept[id]; throw e; }));

// Dress a skeleton in the model. Returns the loose props by name.
export function wearModel({ rig, parts }, bones, group) {
  const sk = new THREE.Skeleton(rig.bones.map((b) => bones[b]), rig.bind.map((m) => new THREE.Matrix4().fromArray(m))), props = {};
  for (const p of parts) { if (p.prop) { (props[p.prop] ??= []).push(p); continue; } const m = new THREE.SkinnedMesh(p.g, p.mat); m.frustumCulled = false; m.bind(sk, new THREE.Matrix4()); if (p.mat.userData.line) { group.add(m); continue; } group.add(castsShadow(m)); outline(m, p.mat.userData.ink); }
  return props;
}
export const looseProp = (list) => { const o = new THREE.Group(); for (const p of list) { const m = outline(castsShadow(new THREE.Mesh(p.g, p.mat)), p.mat.userData.ink); m.frustumCulled = false; o.add(m); } return o; };
