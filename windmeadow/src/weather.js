// Weather drifts between fair, mist, overcast and storm. The moor is always a little darker than the rest.
import * as THREE from 'three';
import { material, U } from './shared.js';
import { moorAt, PLACES, heightAt } from './world.js';

export const SKIES = { fair: { storm: 0, mist: 0, cover: 0, wind: 1 }, torn: { storm: 0.22, mist: 0.10, cover: 0.42, wind: 1.35 }, mist: { storm: 0.12, mist: 1, cover: 0.25, wind: 0.35 }, storm: { storm: 1, mist: 0.35, cover: 1, wind: 1.9 } };
const ORDER = [['fair', 150], ['torn', 110], ['mist', 80], ['fair', 130], ['torn', 60], ['storm', 100], ['torn', 50]];

export function createWeather(scene) {
  const now = { storm: 0, mist: 0, cover: 0, wind: 1 }, state = { choice: 'changing', step: 0, left: ORDER[0][1], kind: 'fair', flash: 0, next: 6, thunder: null };
  // Rain: short streaks in a box that travels with the camera.
  const n = 2600, p = new Float32Array(n * 6), k = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = Math.random() * 40, y = Math.random() * 24, z = Math.random() * 40; p.set([x, y, z, x, y, z], i * 6); k.set([0, 1], i * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(k, 1));
  const rain = new THREE.LineSegments(g, material(/* glsl */`
attribute float aEnd; varying float vA;
void main() { vec3 fall = vec3(uWindDir.x * uWind * 4.5, -17., uWindDir.y * uWind * 4.5), box = vec3(40., 24., 40.), c = cameraPosition - box * .5, q = position + fall * uTime * (.85 + .3 * fract(position.x * 7.3)); q = mod(q - c, box) + c; q -= fall * aEnd * .028; float d = distance(q, cameraPosition); vA = uRain * smoothstep(1., 4., d) * smoothstep(20., 9., d) * step(max(textureLod(uHeight, worldUV(q.xz), 0.).r, 0.), q.y); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`, 'varying float vA; void main() { if (vA < .02) discard; gl_FragColor = vec4(finish((uAmbSky * 1.1 + uLightCol * .12)), vA * .34); }', { transparent: true, depthWrite: false }));
  rain.frustumCulled = false; rain.renderOrder = 7; scene.add(rain);
  const pick = (dt) => { if (state.choice !== 'changing') { state.kind = state.choice; return; } state.left -= dt; if (state.left <= 0) { state.step = (state.step + 1) % ORDER.length; state.left = ORDER[state.step][1]; } state.kind = ORDER[state.step][0]; };
  function update(dt, at, hour) {
    pick(dt); const s = SKIES[state.kind], e = 1 - Math.exp(-dt / 7), m = PLACES.minster, gloom = Math.min(0.55, 0.75 * Math.max(0, 1 - Math.hypot(at.x - m.x, at.z - m.z) / 520) ** 0.7);
    for (const q in now) { let v = s[q]; if (q === 'storm' || q === 'cover') v = Math.max(v, gloom); if (q === 'mist') v = Math.max(v, gloom * 0.7, hour > 4.5 && hour < 8.2 ? 0.45 * (1 - Math.abs(hour - 6.2) / 2) : 0); now[q] += (v - now[q]) * e; }
    U.uMood.value += (Math.min(1, gloom * 1.7) - U.uMood.value) * e; U.uStorm.value = now.storm; U.uFog.value = now.mist; U.uCover.value = now.cover; U.uRain.value = Math.max(0, (now.storm - 0.62) / 0.38); U.uWet.value += (U.uRain.value - U.uWet.value) * (1 - Math.exp(-dt / (U.uRain.value > U.uWet.value ? 9 : 40))); rain.visible = U.uRain.value > 0.02;
    state.flash = Math.max(0, state.flash - dt * 3.2); if (now.storm > 0.8) { state.next -= dt; if (state.next < 0) { state.next = 5 + Math.random() * 14; state.flash = 1; state.thunder?.(); } } const f = state.flash * (0.6 + 0.4 * Math.sin(U.uTime.value * 60)); U.uBolt.value = f;
    return now;
  }
  const snap = () => { const s = SKIES[state.kind]; Object.assign(now, s); U.uWet.value = s.storm > 0.6 ? 1 : 0; };
  return { state, now, update, snap };
}
