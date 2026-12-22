// The castle that nobody can keep on a map: it rides on a turtle, and the turtle is going round the downs.
import * as THREE from 'three';
import { material, U } from './shared.js';
import { loadSculpt } from './sculpt.js';

const SCALE = 118, ROUND = 880, HIGH = 236, PACE = 5.2, START = 0.80; // metres per unit, radius and height of its road, metres a second
export function createSkyCastle(scene) {
  const root = new THREE.Group(), at = root.position, state = { root, at, ready: false, a: START }; let S = null; scene.add(root);
  loadSculpt('sky', 'sky', { body: { map: 'body', swim: true }, things: { map: 'things', swim: true } }).then((s) => { S = s; for (const g of [s.near, s.far]) { g.scale.setScalar(SCALE); g.traverse((o) => { o.frustumCulled = true; }); root.add(g); } state.ready = true; }, () => {});

  // Birds keep to the high tower.
  const n = 26, g = new THREE.InstancedBufferGeometry(), id = new Float32Array(n); for (let i = 0; i < n; i++) id[i] = i; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .5, 0, 0, -.5, 1, 0, -.15, 0, 0, .5, -1, 0, -.15, 0, 0, -.5], 3)); g.setAttribute('aId', new THREE.InstancedBufferAttribute(id, 1)); g.instanceCount = n;
  const birds = new THREE.Mesh(g, material(/* glsl */`attribute float aId; varying vec3 vW;
void main() { vec4 h = hash42(vec2(aId * 3.7, aId * 1.3 + 2.)); float a = uTime * (.10 + .10 * h.x) + h.y * 6.28, R = 55. + 95. * h.z; vec3 c = vec3(cos(a) * R, 70. + 95. * h.w + 9. * sin(uTime * .3 + h.x * 9.), sin(a) * R * .8), f = normalize(vec3(-sin(a), 0., cos(a) * .8)), s = vec3(f.z, 0., -f.x);
  float beat = sin(uTime * (5. + 3. * h.x) + h.y * 40.) * smoothstep(-.3, .4, sin(uTime * .6 + h.z * 20.)); vec3 p = c + (s * position.x + f * position.z + vec3(0., 1., 0.) * abs(position.x) * (.25 + .55 * beat)) * 3.4; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, 'varying vec3 vW; void main() { gl_FragColor = vec4(finish(haze(vec3(.50, .48, .46) * (uAmbSky + uLightCol * .5), vW)), 1.); }', { side: THREE.DoubleSide })); birds.frustumCulled = false; root.add(birds);

  // Cloud that has caught on the shell and trails behind.
  const m = 22, cg = new THREE.InstancedBufferGeometry(), cd = new Float32Array(m * 4); let seed = 5; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); for (let i = 0; i < m; i++) { const back = r(), e = r() < 0.5 ? -1 : 1; cd.set([10 + back * 330, -78 + r() * 24 + back * 26, e * (30 + r() * 80) * (1 - back * 0.35), 24 + r() * 26 + back * 26], i * 4); } cg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); cg.setIndex([0, 1, 2, 0, 2, 3]); cg.setAttribute('aAt', new THREE.InstancedBufferAttribute(cd, 4)); cg.instanceCount = m;
  const puffs = new THREE.Mesh(cg, material(/* glsl */`attribute vec4 aAt; varying vec2 vP; varying vec3 vW; varying float vS;
void main() { vec3 c = (modelMatrix * vec4(aAt.xyz + vec3(9., 4., 6.) * sin(uTime * .05 + aAt.w), 1.)).xyz, V = normalize(cameraPosition - c), X = normalize(cross(vec3(0., 1., 0.), V)), Y = cross(V, X); vP = position.xy; vS = aAt.w; vW = c + (X * position.x * 1.7 + Y * position.y * .8) * aAt.w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, /* glsl */`varying vec2 vP; varying vec3 vW; varying float vS;
void main() { float l = length(vP), n = texture(uNoise, vP * .21 + vS * .37 + uTime * .002).a * .65 + texture(uNoise, vP * .53 + vS * .11).a * .35, a = smoothstep(1., .25, l + (n - .5) * 1.1); if (a < .01) discard; float up = sat(vP.y * .5 + .55 + (n - .5) * .8);
  vec3 c = mix(uCloudDark, uCloudLit, smoothstep(.25, .8, up)); gl_FragColor = vec4(finish(haze(c, vW)), a * .5); }`, { transparent: true, depthWrite: false })); puffs.frustumCulled = false; puffs.renderOrder = 5; root.add(puffs);

  state.update = (dt, camera) => {
    state.a += dt * PACE / ROUND; const a = state.a, t = U.uTime.value; at.set(Math.cos(a) * ROUND, HIGH + 7 * Math.sin(t * 0.11), Math.sin(a) * ROUND); root.rotation.set(0.014 * Math.sin(t * 0.13), Math.atan2(Math.cos(a), Math.sin(a)) + 0.03 * Math.sin(t * 0.07), 0.012 * Math.sin(t * 0.17));
    U.uCastle.value.set(at.x, at.z, a, state.ready ? 1 : 0); if (!S) return; S.beat.value = t * 0.62; const near = at.distanceTo(camera.position) < 620; S.near.visible = near; S.far.visible = !near;
  };
  return state;
}
