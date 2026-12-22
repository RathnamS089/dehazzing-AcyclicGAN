// Sculpted characters made by other artists (credits in README.md), fitted to the game's own skeleton so every move works.
import * as THREE from 'three';
import { material } from './shared.js';
import { castsShadow } from './props.js';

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
  vec4 w = modelMatrix * vec4(transformed, 1.); vW = w.xyz; vN = mat3(modelMatrix) * objectNormal; vT = vec4(mat3(modelMatrix) * objectTangent, tangent.w); vUv = uv; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const F = /* glsl */`
varying vec3 vW, vN; varying vec4 vT; varying vec2 vUv; uniform float uFlash;
#ifdef DEPTH
void main() { gl_FragColor = vec4(1.); }
#else
uniform sampler2D tBase, tNormal, tRough; uniform vec3 uTint; uniform vec4 uKind; // skin, cut-out, normal strength, roughness scale
void main() {
  vec4 b = texture2D(tBase, vUv); if (uKind.y > 0. && b.a < uKind.y) discard;
  vec3 rm = texture2D(tRough, vUv).rgb, c = b.rgb * uTint, N = normalize(vN), T = normalize(vT.xyz - N * dot(N, vT.xyz)), V = normalize(cameraPosition - vW), L = uLightDir; c = mix(c, pow(c, vec3(.72)), rm.b); float ro = clamp(rm.g * uKind.w, .12, 1.), me = rm.b;
  vec3 t = texture2D(tNormal, vUv).xyz * 2. - 1.; t.xy *= uKind.z; if (!gl_FrontFacing) N = -N; vec3 n = normalize(T * t.x + cross(N, T) * vT.w * (gl_FrontFacing ? 1. : -1.) * t.y + N * t.z);
  // Small bright details shimmer at a distance; widen their gloss by how fast the surface turns under one pixel.
  vec3 dn = fwidth(n); ro = sqrt(min(1., ro * ro + min(dot(dn, dn) * .35, .35)));
  ro = mix(ro, ro * .55, uWet * .6 * sat(n.y + .4)); c *= 1. - .18 * uWet * (1. - me);
  float sh = shadowAt(vW + N * .02) * cloudShade(vW), nl = sat(dot(n, L)), nv = sat(dot(n, V)) + 1e-4; vec3 H = normalize(L + V); float nh = sat(dot(n, H)), vh = sat(dot(V, H));
  float a = ro * ro, a2 = a * a, q = nh * nh * (a2 - 1.) + 1., D = a2 / (3.1416 * q * q), k = (ro + 1.) * (ro + 1.) / 8., G = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k) * 4.);
  vec3 f0 = mix(vec3(.04), c, me), Fr = f0 + (1. - f0) * pow(1. - vh, 5.), sun = uLightCol * sh;
  vec3 dif = vec3(mix(nl, band(nl), .5)); if (uKind.x > 0.) { vec3 w = vec3(.32, .20, .15); dif = sat((vec3(dot(n, L)) + w) / (1. + w)); }
  vec3 amb = mix(uAmbGround, uAmbSky, n.y * .5 + .5) * mix(.72, 1., sat(n.y + .7)), R = reflect(-V, n);
  // What polished metal sees: sky above, field below, blurred by its roughness.
  vec3 sky = skyGrad(normalize(vec3(R.x, abs(R.y) + .02, R.z))); sky = mix(sky, vec3(dot(sky, vec3(.3, .6, .1))) * vec3(1.04, 1., .95), .72); float up = smoothstep(-.35 - ro, .25 + ro, R.y); vec3 env = mix(uAmbGround * 1.1, sky, up); env = mix(env, amb, ro * .75);
  vec4 e4 = ro * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float e1 = min(e4.x * e4.x, exp2(-9.28 * nv)) * e4.x + e4.y; vec2 ab = vec2(-1.04, 1.04) * e1 + e4.zw; vec3 spec = f0 * sat(ab.x) + max(ab.y, 0.);
  vec3 col = c * (1. - me) * (sun * dif + amb) + sun * nl * min(D * G, 14.) * Fr + env * spec * mix(.55, 1.55, me);
  col += rimLight(n, V, sh, .34) * (.15 + c) + vec3(.55, .16, .07) * uFlash * (.35 + .9 * pow(1. - nv, 1.5));
  gl_FragColor = vec4(finish(haze(col, vW)), 1.);
}
#endif`;

const depth = material(V, F, { defines: { DEPTH: 1 }, side: THREE.DoubleSide, colorWrite: false }), blobs = new THREE.ImageBitmapLoader(); blobs.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const picture = async (url, srgb) => { const t = new THREE.Texture(await blobs.loadAsync(url)); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };

const ready = {}, kept = {};
export const model = (id) => ready[id];
// Everything a character needs, fetched once. kinds: per material { skin, cut, bump, rough, tint }.
export const loadModel = (id, kinds = {}) => (kept[id] ??= (async () => {
  const dir = new URL(`../models/${id}/`, import.meta.url).href, [rig, bin] = await Promise.all([fetch(dir + 'rig.json').then((r) => r.json()), fetch(dir + 'mesh.bin').then((r) => { if (!r.ok) throw new Error('missing model ' + id); return r.arrayBuffer(); })]), uFlash = { value: 0 }, mats = {};
  await Promise.all([...new Set(rig.parts.map((p) => p.mat))].map(async (m) => { const k = kinds[m] || {}, [b, n, r] = await Promise.all([picture(`${dir}${m}_b.webp`, true), picture(`${dir}${m}_n.webp`), picture(`${dir}${m}_r.webp`)]); mats[m] = material(V, F, { side: THREE.DoubleSide, uniforms: { uFlash, tBase: { value: b }, tNormal: { value: n }, tRough: { value: r }, uTint: { value: new THREE.Color(k.tint || '#fff') }, uKind: { value: new THREE.Vector4(k.skin ? 1 : 0, k.cut || 0, k.bump ?? 1, k.rough ?? 1) } } }); mats[m].userData.depth = depth; }));
  const parts = rig.parts.map((p) => { const g = new THREE.BufferGeometry(), at = (T, [o, n]) => new T(bin, o, n), a = (name, arr, size, norm) => g.setAttribute(name, new THREE.BufferAttribute(arr, size, norm)); a('position', at(Float32Array, p.pos), 3); a('normal', at(Int8Array, p.nor), 4, true); a('tangent', at(Int8Array, p.tan), 4, true); a('uv', at(Float32Array, p.uv), 2); if (!p.prop) { a('skinIndex', at(Uint8Array, p.si), 4); a('skinWeight', at(Uint8Array, p.sw), 4, true); } g.setIndex(new THREE.BufferAttribute(at(p.wide ? Uint32Array : Uint16Array, p.idx), 1)); return { g, mat: mats[p.mat], prop: p.prop }; });
  return (ready[id] = { rig, parts, mat: mats[rig.parts[0].mat] });
})().catch((e) => { delete kept[id]; throw e; }));

// Dress a skeleton in the model. Returns the loose props by name.
export function wearModel({ rig, parts }, bones, group) {
  const sk = new THREE.Skeleton(rig.bones.map((b) => bones[b]), rig.bind.map((m) => new THREE.Matrix4().fromArray(m))), props = {};
  for (const p of parts) { if (p.prop) { (props[p.prop] ??= []).push(p); continue; } const m = new THREE.SkinnedMesh(p.g, p.mat); m.frustumCulled = false; group.add(castsShadow(m)); m.bind(sk, new THREE.Matrix4()); }
  return props;
}
export const looseProp = (list) => { const o = new THREE.Group(); for (const p of list) { const m = castsShadow(new THREE.Mesh(p.g, p.mat)); m.frustumCulled = false; o.add(m); } return o; };
