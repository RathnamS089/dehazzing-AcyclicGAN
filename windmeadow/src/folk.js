// Inhabitants and animals: where they live, how they wander, what they say, and the grass they part.
import * as THREE from 'three';
import { U } from './shared.js';
import { heightAt, slopeAt, rng } from './world.js';
import { limb } from './props.js';
import { blocked } from './collide.js';
import { Figure, node, ball, rod, robe, damp, angle, gustAt } from './figure.js';
import { FOLK, CARTER } from './cast.js';
import { stamp, STAMPS } from './sim.js';

const r = rng(1717), sl = { x: 0, y: 0 }, steep = (x, z) => { slopeAt(x, z, sl); return Math.hypot(sl.x, sl.y); };
const stand = (x, z, min = 0.6) => heightAt(x, z) > min && steep(x, z) < 0.62 && !blocked(x, z);
// Nearest standable spot, spiralling outward.
function settle(x, z, min) { for (let k = 0; k < 900; k++) { const a = k * 2.4, d = Math.sqrt(k) * 0.9, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (stand(X, Z, min)) return [X, Z]; } return [x, z]; }

// Shared wandering: pick a reachable spot near home, stroll there, pause.
function wander(o, dt, speed, roam, rest) {
  if (!o.goal) { o.wait -= dt; if (o.wait <= 0 && roam) { for (let k = 0; k < 8 && !o.goal; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * roam, x = o.home[0] + Math.cos(a) * d, z = o.home[1] + Math.sin(a) * d; if (stand(x, z)) o.goal = [x, z]; } o.wait = 1; } }
  let want = 0;
  if (o.goal) { const dx = o.goal[0] - o.pos.x, dz = o.goal[1] - o.pos.z; if (Math.hypot(dx, dz) < 0.5) { o.goal = null; o.wait = rest * (0.5 + r()); } else { const d = angle(Math.atan2(dx, dz) - o.yaw); o.yaw += d * Math.min(1, dt * 4); want = speed * Math.max(0.15, Math.cos(d)); } }
  move(o, dt, want);
}
function move(o, dt, want) {
  o.speed = damp(o.speed, want, 5, dt); const x = o.pos.x + Math.sin(o.yaw) * o.speed * dt, z = o.pos.z + Math.cos(o.yaw) * o.speed * dt;
  if (o.speed > 0.02) { if (stand(x, z)) { o.pos.x = x; o.pos.z = z; } else { o.goal = null; o.wait = 0.3; o.speed = 0; o.yaw += 1.3; } }
  o.pos.y = heightAt(o.pos.x, o.pos.z);
}
const mob = (x, z, yaw) => ({ home: [x, z], pos: new THREE.Vector3(x, heightAt(x, z), z), yaw, speed: 0, wait: r() * 4, goal: null });

/* Reedstriders: tall waders whose back plumes stream like reeds. */
function strider(scene, i) {
  const coat = ['#5b6f8f', '#7a6a92', '#4f7d85'][i % 3], pale = '#d9d3bf', root = node(scene), body = node(root, 0, 1.62, 0, (b) => {
    b.add(ball(0, 0, 0, 0.36, 0.72, 0.78, 1.55, 16), coat); b.add(ball(0, -0.09, 0.05, 0.32, 0.68, 0.72, 1.4, 14), pale);
    for (let k = 0; k < 13; k++) { const z = 0.42 - k * 0.075, L = 0.45 + 0.4 * Math.sin((k + 1) / 14 * 3.14), x = k % 2 ? 0.03 : -0.03; b.add(limb([[x, 0.2, z, 0.022, 0.03], [x * 1.4, 0.2 + L * 0.6, z - 0.06, 0.017, 0.024], [x * 2, 0.2 + L, z - 0.2, 0.034, 0.05]], 5), k % 3 ? '#d79a3c' : '#e8c57a', (v) => 0.75 * Math.max(0, v.y - 0.2)); }
  });
  const neck = node(body, 0, 0.1, 0.48, (b) => { b.add(limb([[0, -0.1, -0.05, 0.13], [0, 0.35, 0.14, 0.075], [0, 0.75, 0.16, 0.055], [0, 1.0, 0.2, 0.055]], 9), coat); });
  const head = node(neck, 0, 1.03, 0.22, (b) => { b.add(ball(0, 0, 0, 0.115, 0.85, 0.85, 1.25), coat); b.add(ball(0, -0.035, 0.27, 0.075, 1.15, 0.32, 2.6), '#e2b45c'); for (const s of [-1, 1]) { b.add(ball(s * 0.085, 0.025, 0.05, 0.022, 1, 1, 1, 7), '#15120f'); b.add(limb([[s * 0.06, 0.07, -0.05, 0.02], [s * 0.11, 0.18, -0.16, 0.028], [s * 0.14, 0.24, -0.3, 0.008]], 5), '#d79a3c', 0.08); } });
  const legs = [[-0.15, 0.32], [0.15, 0.32], [-0.15, -0.36], [0.15, -0.36]].map(([x, z]) => { const u = node(root, x, 1.5, z, (b) => b.add(limb([[0, -0.76, 0, 0.036], [0, -0.3, 0, 0.055], [0, 0.05, 0, 0.1]], 7), coat)), l = node(u, 0, -0.75, 0, (b) => { b.add(ball(0, 0, 0, 0.045, 1, 1, 1, 8), pale); b.add(limb([[0, -0.75, 0, 0.026], [0, 0, 0, 0.034]], 6), pale); b.add(ball(0, -0.735, 0.04, 0.07, 0.9, 0.28, 1.4, 8), '#3a3a40'); }); return { u, l }; });
  const o = { root, kind: 'reedstrider', radius: 1.15, scale: 0.92 + r() * 0.28, ph: r() * 9, graze: 0 };
  o.pose = (dt, t) => { const h = Math.min(1, o.speed / 0.7), A = 0.36 * h; o.ph += dt * o.speed * 1.571 / (1.5 * o.scale * 0.35); o.graze = damp(o.graze, h < 0.2 && Math.sin(t * 0.22 + o.scale * 60) > 0.25 ? 1 : 0, 1.4, dt); legs.forEach(({ u, l }, i) => { const p = o.ph + [0, Math.PI, Math.PI * 1.5, Math.PI * 0.5][i]; u.rotation.x = -A * Math.sin(p); l.rotation.x = Math.max(0, Math.cos(p + 0.2)) * 0.75 * h; }); body.position.y = 1.62 + Math.sin(o.ph * 2) * 0.03 * h; neck.rotation.x = 0.08 + o.graze * 2.05 + Math.sin(o.ph * 2) * 0.06 * h + 0.03 * Math.sin(t); head.rotation.x = -o.graze * 0.95; head.rotation.y = (1 - o.graze) * 0.5 * Math.sin(t * 0.4 + o.scale * 20); };
  return o;
}
/* Paperwings: flat, kite-shaped birds that ride the scarp in loose rings. */
function paperwing(scene, i) {
  const root = node(scene), body = node(root, 0, 0, 0, (b) => { b.add(ball(0, 0, 0, 0.1, 0.8, 0.7, 2.5), '#f4efe0'); b.add(ball(0, 0.02, 0.28, 0.07), '#f4efe0'); b.add(rod([0, 0.02, 0.32], [0, 0, 0.46], 0.03, 0.004), '#d9573f'); for (const s of [-1, 1]) b.add(robe([[0.03, 0], [0.001, 0.5]], { rows: 3, seg: 5, sz: 0.2 }).rotateX(-1.7).translate(s * 0.05, 0, -0.2), '#38506b', 0.05); });
  const wings = [-1, 1].map((s) => node(body, s * 0.05, 0.02, 0.05, (b) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.2, 0, 0, -0.22, s * 0.5, 0.05, 0.16, s * 0.45, 0.03, -0.16, s * 1.05, 0.02, -0.16], 3)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]); g.computeVertexNormals(); b.add(g, '#f4efe0', 0.03); const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute([s * 0.72, 0.045, 0.02, s * 0.70, 0.04, -0.17, s * 1.07, 0.03, -0.17], 3)); e.setIndex([0, 1, 2]); e.computeVertexNormals(); b.add(e, '#38506b', 0.03); }));
  return { root, wings, body, a: r() * 6.283, R: 14 + r() * 26, h: 13 + r() * 14, w: 0.16 + r() * 0.1, ph: r() * 9 };
}

const d2 = (o, P) => Math.abs(o.pos.x - P.x) < 6 && Math.abs(o.pos.z - P.z) < 6;
export function createFolk(scene, speech, life) {
  const hooks = { say: null };
  const folk = [...FOLK, CARTER].map((d) => {
    let [x, z] = d.at; if (d.shore) { while (heightAt(x, z) < 0.75 && x > -40) x -= 0.4; while (heightAt(x, z) > 1.0 && x < 90) x += 0.4; } else [x, z] = settle(x, z, 0.7);
    const yaw = d.shore ? Math.PI / 2 : d.facing ?? r() * 6.28, f = new Figure(d, scene); return { ...mob(x, z, yaw), d, f, rest: yaw, radius: 0.95, line: 0, near: false, kind: 'folk' };
  });
  const nan = folk.find((p) => p.d.sit); // a stool and a kettle for the tea-keeper
  const set = node(scene, nan.pos.x, nan.pos.y, nan.pos.z, (b) => { b.add(rod([0, -0.3, 0], [0, 0.27, 0], 0.24, 0.27, 12), '#cfc8b4'); b.add(rod([0, 0.27, 0], [0, 0.32, 0], 0.28, 0.27, 12), '#a34c3b'); const X = 0.32, Z = 0.78; b.add(ball(X, 0.42, Z, 0.17, 1, 0.85, 1), '#5f6f73'); b.add(robe([[0.08, 0.55], [0.03, 0.6], [0, 0.62]], { rows: 1 }).translate(X, 0, Z), '#b08a3e'); b.add(rod([X - 0.12, 0.42, Z], [X - 0.28, 0.56, Z], 0.03, 0.018), '#5f6f73'); for (let k = 0; k < 3; k++) b.add(rod([X + Math.sin(k * 2.1) * 0.25, -0.05, Z + Math.cos(k * 2.1) * 0.25], [X + Math.sin(k * 2.1) * 0.1, 0.32, Z + Math.cos(k * 2.1) * 0.1], 0.018), '#3a3a3c'); }); set.rotation.y = nan.yaw;

  const beasts = []; const herd = (make, n, x, z, spread) => { for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * spread, [X, Z] = settle(x + Math.cos(a) * d, z + Math.sin(a) * d, 1.2), o = make(scene, beasts.length); o.root.scale.setScalar(o.scale); Object.assign(o, mob(X, Z, r() * 6.28)); beasts.push(o); } };
  herd(strider, 4, 22, 196, 16); herd(strider, 3, 12, -104, 12);
  const birds = Array.from({ length: 14 }, (_, i) => paperwing(scene, i)), rings = [[-165, 10], [-318, -170]];
  const talkers = [...folk, ...life.people], all = [...folk, ...beasts, ...life.people, ...life.horses, ...life.wild], v = new THREE.Vector3(), chasers = folk.filter((p) => p.d.chase); let talking = null;

  function update(dt, player, camera, w, h) {
    const P = player.pos, t = U.uTime.value, night = U.uNight.value > 0.6;
    // One conversation at a time: the nearest person within reach, released a little further out.
    let best = null, bd = 1e9; for (const o of talkers) { if (o.town ? o.inside || !o.seen : o.away?.()) continue; const d = o.pos.distanceTo(P) - (o.d.keeper ? 1.2 : 0) - (d2(o, P) && hooks.say?.(o.d) ? 1.5 : 0); if (d < (o === talking ? 6 : 4.4) && d < bd) { bd = d; best = o; } }
    if (best !== talking) { if (best) { best.said = hooks.say?.(best.d) || (night && best.d.night ? best.d.night : best.d.lines[best.line++ % best.d.lines.length]); best.saidAt = t; speech.name.textContent = best.d.name; speech.role.textContent = best.d.role; speech.line.textContent = best.said; } talking = best; speech.box.classList.toggle('on', !!best); }
    // The two children take turns chasing each other.
    if (chasers.length === 2 && Math.floor(t / 9) % 3 !== 2) { const [a, b] = Math.floor(t / 9) % 2 ? chasers : [chasers[1], chasers[0]]; if (b !== talking && a !== talking && Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) > 1.6) { b.goal = [a.pos.x, a.pos.z]; } if (!a.goal) a.wait = Math.min(a.wait, 0.15); }
    for (const o of folk) {
      const far = o.pos.distanceTo(camera.position), on = far < 260; o.f.show(on || !o.f.group.visible ? on : false); const d = o.d, talk = o === talking;
      if (talk) { o.goal = null; const a = angle(Math.atan2(P.x - o.pos.x, P.z - o.pos.z) - o.yaw); const fixed = d.sit || d.act === 'fish' || (d.still && !d.turns); if (!fixed && Math.abs(a) > 0.15) o.yaw += a * Math.min(1, dt * 5); o.gaze = fixed ? a : 0; move(o, dt, 0); }
      else { o.gaze = 0; if (d.roam) wander(o, dt, d.walk || 1.25, d.roam, d.chase ? 0.6 : 6); else { o.yaw += angle(o.rest - o.yaw) * Math.min(1, dt * 2.5); move(o, dt, 0); } }
      if (on) o.f.pose(dt, o.pos, o.yaw, { speed: o.speed, act: talk ? (t - o.saidAt < 1.5 && !d.sit && !d.held && !d.grave ? 'wave' : d.grave || d.act === 'lantern' || d.act === 'fish' || d.act === 'pole' ? d.act : null) : o.speed < 0.25 || d.act === 'lantern' ? d.act : null, talking: talk, sit: d.sit, gaze: o.gaze });
    }
    for (const o of beasts) {
      const near = Math.hypot(o.pos.x - P.x, o.pos.z - P.z), far = o.pos.distanceTo(camera.position); o.root.visible = far < 300;
      if (near < 3.4 && P.y - o.pos.y < 3) { o.goal = null; o.wait = 1.5; const a = angle(Math.atan2(o.pos.x - P.x, o.pos.z - P.z) - o.yaw); o.yaw += a * Math.min(1, dt * 5); move(o, dt, o.kind === 'thrum' ? 3.2 : 2.6); }
      else wander(o, dt, o.kind === 'thrum' ? 1.1 : 1.0, 15, 9);
      if (o.root.visible) { o.pose(dt, t); o.root.position.copy(o.pos); o.root.rotation.y = o.yaw; }
    }
    birds.forEach((b, i) => {
      const [cx, cz] = rings[i % 2]; b.a += dt * b.w * (0.7 + 0.5 * U.uWind.value); const x = cx + Math.cos(b.a) * b.R * 1.5, z = cz + Math.sin(b.a) * b.R, g = gustAt(x, z); b.y = damp(b.y ?? heightAt(cx, cz) + b.h, Math.max(heightAt(x, z) + 6, heightAt(cx, cz) + b.h + g * 5 + Math.sin(t * 0.3 + i) * 2), 1.2, dt);
      b.root.position.set(x, b.y, z); b.root.rotation.y = Math.atan2(-Math.sin(b.a) * 1.5, Math.cos(b.a)); b.body.rotation.z = -0.38; b.root.scale.setScalar(1.15);
      const beat = Math.max(0, Math.sin(t * 0.5 + b.ph)) * 0.55; b.wings.forEach((q, k) => { q.rotation.z = (k ? 1 : -1) * (0.16 + Math.sin(t * 8 + b.ph) * beat); });
    });
    // The nearest dozen walkers press the grass down around their feet.
    all.sort((a, b) => a.pos.distanceToSquared(camera.position) - b.pos.distanceToSquared(camera.position)); stamp(0, P, player.vel.x, player.vel.z, 0.62, player.press);
    for (let i = 1; i < Math.min(STAMPS, all.length + 1); i++) { const o = all[i - 1], v = o.speed || 0; stamp(i, o.pos, Math.sin(o.yaw) * v, Math.cos(o.yaw) * v, o.radius * 0.72 * (o.scale || o.d?.dims?.scale || 1), o.rider || o.inside ? 0 : 1); }

    if (talking) { v.copy(talking.pos); v.y += talking.f.height * (talking.d.sit ? 0.8 : 1) + 0.42; v.project(camera); const bw = speech.box.offsetWidth / 2 + 12, on = v.z < 1; speech.box.style.visibility = on ? '' : 'hidden'; speech.box.style.left = `${Math.max(bw, Math.min(w - bw, (v.x * 0.5 + 0.5) * w))}px`; speech.box.style.top = `${Math.max(speech.box.offsetHeight + 12, Math.min(h - 60, (0.5 - v.y * 0.5) * h))}px`; }
  }
  // Someone who turns up after the rest.
  const join = (d, make) => { const [x, z] = settle(...d.at, 0.7), o = { ...mob(x, z, d.facing), d, f: make(d), rest: d.facing, radius: 0.95, line: 0, near: false, kind: 'folk' }; folk.push(o); talkers.push(o); all.push(o); return o; };
  return { folk, talkers, all, beasts, birds, update, hooks, join, get talking() { return talking; } };
}
