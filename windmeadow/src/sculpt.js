// Big pieces of somebody else's sculpture (a castle, a room): fetched once, drawn with this world's light.
import * as THREE from 'three';
import { material } from './shared.js';
import { picture } from './model.js';

const V = /* glsl */`
varying vec3 vW, vN; varying vec2 vUv; varying vec3 vL;
#ifdef SWIM
uniform float uBeat;
#endif
void main() {
  vec3 p = position; vL = p; vUv = uv;
#ifdef SWIM
  // The turtle rows with all four legs, a half-stroke apart, and looks about.
  float side = sign(p.z), leg = smoothstep(.52, .98, abs(p.z)) * (1. - smoothstep(.02, .16, p.y)) * smoothstep(.35, .55, abs(p.x)), ph = uBeat + (p.x > 0. ? 2.4 : 0.) + (side > 0. ? .35 : 0.);
  p.y += leg * (.17 * sin(ph) - .03); p.x += leg * .10 * cos(ph); float head = smoothstep(-1.08, -1.5, p.x) * smoothstep(1., .7, p.y); p.z += head * .09 * sin(uBeat * .31); p.y += head * .05 * sin(uBeat * .47);
#endif
  vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz;
#ifdef BAKED
  vN = vec3(0., 1., 0.);
#else
  vN = normalize(mat3(modelMatrix) * normal);
#endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const F = /* glsl */`
varying vec3 vW, vN, vL; varying vec2 vUv; uniform sampler2D tBase, tGlow; uniform vec4 uLook; // cut-out below, how much of the day's light it takes, glow by night, gain
void main() {
  vec4 b = texture2D(tBase, vUv);
#ifdef DEPTH
  if (b.a < uLook.x) discard; gl_FragColor = vec4(1.);
#else
  if (b.a < uLook.x) discard; vec3 c = b.rgb * uLook.w, n = normalize(vN);
#ifdef BAKED
  // Light was painted in when the room was measured; candles add a slow breath to it.
  float k = .96 + .04 * sin(uTime * 3.1 + vW.x) * sin(uTime * 4.7 + vW.z); gl_FragColor = vec4(min(c * k, 9.), 1.);
#else
  if (!gl_FrontFacing) n = -n; float nl = dot(n, uLightDir);
#ifdef SWIM
  // Its own shading is painted on: only the tint of the hour and one broad side of shade are added.
  float d = band(sat(nl * .5 + .5)), l = dot(c, vec3(.3, .6, .1)), sh = 1.; c = mix(c, c * c * 1.5, .35);
  vec3 col = c * (uLightCol * (.16 + .62 * d) + uAmbSky * .95);
  float pane = smoothstep(.13, .07, l) * step(.46, vL.y) * (1. - smoothstep(.25, .45, abs(n.y))) * smoothstep(-.75, -.6, vL.x) * smoothstep(.45, .35, vL.x); col += vec3(2.6, 1.35, .45) * pane * uNight * uLook.z * .55;
#else
  float sh = shadowAt(vW + n * .12) * cloudShade(vW), d = band(sat(nl)); c = mix(c, c * c * 1.6, .25);
  vec3 col = c * (uLightCol * sh * d * .92 + mix(uAmbGround, uAmbSky, n.y * .5 + .5) * 1.25 + uAmbSky * .30) + texture2D(tGlow, vUv).rgb * vec3(2.4, 1.5, .7) * uLook.z * (.12 + uNight);
#endif
  #ifdef SWIM
  vec4 air = airOf(vW); gl_FragColor = vec4(finish(mix(col, air.rgb, air.a * .62)), 1.); // it keeps its colours further off than the hills do
#else
  gl_FragColor = vec4(finish(haze(col, vW)), 1.);
#endif
#endif
#endif
}`;
const white = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); white.needsUpdate = true;

// looks: per material { map, glow, cut, night, gain, swim, baked }.
export async function loadSculpt(id, file, looks) {
  const dir = new URL(`../models/${id}/`, import.meta.url).href, get = async (u) => { const r = await fetch(dir + u); if (!r.ok) throw Error(`${id}/${u}: ${r.status}`); return r; };
  const [J, bin] = await Promise.all([get(`${file}.json`).then((r) => r.json()), get(`${file}.bin`).then((r) => r.arrayBuffer())]), mats = {}, beat = { value: 0 };
  await Promise.all(Object.entries(looks).map(async ([k, o]) => {
    const [tBase, tGlow] = await Promise.all([picture(`${dir}${o.map}.webp`, true), o.glow ? picture(`${dir}${o.glow}.webp`, true) : white]), defines = { ...(o.swim ? { SWIM: 1 } : {}), ...(o.baked ? { BAKED: 1 } : {}) }, uniforms = { tBase: { value: tBase }, tGlow: { value: tGlow }, uBeat: beat, uLook: { value: new THREE.Vector4(o.cut || 0, 1, o.night ?? 1, o.gain ?? 1) } };
    mats[k] = material(V, F, { side: THREE.DoubleSide, uniforms, defines }); mats[k].userData.depth = material(V, F, { side: THREE.DoubleSide, uniforms, defines: { ...defines, DEPTH: 1 }, colorWrite: false });
  }));
  const build = (list) => { const g = new THREE.Group(); for (const p of list || []) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, ...p.pos), 3)); if (p.nor) q.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, ...p.nor), 4, true)); q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, ...p.uv), 2)); q.setIndex(new THREE.BufferAttribute(new (p.wide ? Uint32Array : Uint16Array)(bin, ...p.idx), 1)); q.computeBoundingSphere(); g.add(new THREE.Mesh(q, mats[p.mat])); } return g; };
  const G = J.grid, grid = G && { ...G, g: new Int16Array(bin, ...G.g), top: new Int16Array(bin, ...G.top) };
  return { near: build(J.near), far: build(J.far), grid, beat, mats };
}
