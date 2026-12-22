// Bolts of light thrown by the two wizards: a bright head, a wake of sparks, and a burst where it lands.
import * as THREE from 'three';
import { material } from './shared.js';
import { floorAt, blocked } from './collide.js';
import { audio } from './audio.js';

const N = 220;
export function createSpells(scene, player, foes) {
  const P = new Float32Array(N * 3), D = new Float32Array(N * 2), C = new Float32Array(N * 3), V = new Float32Array(N * 3), life = new Float32Array(N), span = new Float32Array(N), size = new Float32Array(N), g = new THREE.BufferGeometry(), attr = (n, a, k) => { const b = new THREE.BufferAttribute(a, k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; };
  const at = [attr('position', P, 3), attr('aLook', D, 2), attr('aColor', C, 3)], m = new THREE.Points(g, material(
    'attribute vec2 aLook; attribute vec3 aColor; varying vec3 vC; varying float vA; void main() { vC = aColor; vA = aLook.y; vec4 v = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(aLook.x * 900. / max(-v.z, .3), 160.); }',
    'varying vec3 vC; varying float vA; void main() { vec2 q = gl_PointCoord * 2. - 1.; float r = length(q); if (r > 1.) discard; float core = pow(1. - r, 5.), ray = pow(max(0., 1. - r), 2.) * .22 + .5 * pow(max(0., 1. - abs(q.x * q.y) * 22.), 3.) * pow(1. - r, 2.); gl_FragColor = vec4((vC * (ray + core * 2.2) + core * 1.2) * vA * 2., 1.); }',
    { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.frustumCulled = false; m.renderOrder = 7; m.visible = false; scene.add(m);
  let next = 0; const col = new THREE.Color(), bolts = [], spark = (x, y, z, vx, vy, vz, s, t, c) => { const i = next; next = (next + 1) % N; P.set([x, y, z], i * 3); V.set([vx, vy, vz], i * 3); C.set([c.r, c.g, c.b], i * 3); size[i] = s; span[i] = life[i] = t; };
  const burst = (b) => { for (let k = 0; k < 46; k++) { const a = Math.random() * 6.283, u = Math.random() * 1.4 - 0.4, s = 2 + Math.random() * 4.5, h = Math.sqrt(Math.max(0, 1 - u * u)); spark(b.x, b.y, b.z, Math.cos(a) * h * s, u * s + 1, Math.sin(a) * h * s, 0.10 + Math.random() * 0.12, 0.35 + Math.random() * 0.5, b.c); } spark(b.x, b.y, b.z, 0, 0, 0, 1.5, 0.22, b.c); audio.play('clang', 0.7); audio.play('hit', 0.6); };
  return {
    bolts,
    cast(p, hex, dmg) { const h = p.figure.height, x = p.pos.x + Math.sin(p.yaw) * 0.9, z = p.pos.z + Math.cos(p.yaw) * 0.9, y = p.pos.y + h * 0.72, T = p.target, d = [Math.sin(p.yaw), 0.0, Math.cos(p.yaw)]; if (T) { const l = Math.hypot(T.pos.x - x, T.pos.z - z) || 1; d[0] = (T.pos.x - x) / l; d[2] = (T.pos.z - z) / l; d[1] = (T.pos.y + 1.1 * (T.f.d.scale || 1) - y) / l; } bolts.push({ x, y, z, d, dmg, by: p.by, t: 0, c: col.set(hex).clone() }); audio.play('whoosh', 1.8); },
    update(dt) {
      for (let k = bolts.length - 1; k >= 0; k--) { const b = bolts[k]; b.t += dt; const v = 27 * dt; b.x += b.d[0] * v; b.y += b.d[1] * v; b.z += b.d[2] * v; spark(b.x, b.y, b.z, 0, 0, 0, 0.42, 0.05, b.c); for (let i = 0; i < 2; i++) { const a = b.t * 26 + i * 3.14; spark(b.x + Math.cos(a) * 0.16 * b.d[2], b.y + Math.sin(a) * 0.16, b.z - Math.cos(a) * 0.16 * b.d[0], (Math.random() - 0.5), Math.random() * 0.8, (Math.random() - 0.5), 0.13, 0.45, b.c); }
        let done = b.t > 1.3 || b.y < floorAt(b.x, b.z, b.y + 0.5) + 0.05 || blocked(b.x, b.z, 0.1, b.y); for (const o of foes.list) if (!done && !o.dead && o.seen && Math.hypot(o.pos.x - b.x, o.pos.z - b.z) < o.k.radius + 0.55 && b.y - o.pos.y < 3.2 * o.f.d.scale) { foes.hurt(o, b.dmg, b.by ? b.by.pos : player.pos, b.by); done = true; } if (done) { burst(b); bolts.splice(k, 1); } }
      let any = false; for (let i = 0; i < N; i++) { if (life[i] <= 0) { D[i * 2 + 1] = 0; continue; } any = true; life[i] -= dt; const q = Math.max(0, life[i] / span[i]); V[i * 3 + 1] -= 3.5 * dt * (V[i * 3] ? 1 : 0); for (let k = 0; k < 3; k++) P[i * 3 + k] += V[i * 3 + k] * dt; D[i * 2] = size[i] * (0.5 + 0.5 * q); D[i * 2 + 1] = q; } m.visible = any; if (any) for (const a of at) a.needsUpdate = true;
    },
  };
}
