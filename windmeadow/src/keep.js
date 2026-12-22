// The end of the errand: a tower on a rock past the eastern shore, the road that rises to it when Old Patience rings, the
// great room inside, and the one who kept its window lit.
import * as THREE from 'three';
import { material, U } from './shared.js';
import { PLACES, heightAt, rng } from './world.js';
import { Kit, place, mul } from './build.js';
import { addFloor, addPatch, addRound, floorAt } from './collide.js';
import { castsShadow } from './props.js';
import { loadSculpt } from './sculpt.js';
import { Figure, damp, angle } from './figure.js';
import { villager } from './cast.js';
import { audio } from './audio.js';

const K0 = PLACES.keep, YAW = Math.atan2(-K0.x, -K0.z), HIGH = 900, DOOR = [-5.2, 1.4, 24.6], JETTY = [-5.8, 1.2, 45.4], IN = [0.7, 1.9], EXIT = [0.9, 3.8];
const out = (x, z) => { const c = Math.cos(YAW), s = Math.sin(YAW); return [K0.x + x * c + z * s, K0.z - x * s + z * c]; };
export const WATCHER = { ...villager(971, { name: 'Maren Dusk', role: 'the last watcher', female: true, old: true, big: 0.1, skin: '#c99a7c', hair: '#dcd6ca', main: '#2f3f52', second: '#c9a65a', long: true, style: 2, shawl: '#7d3f3a', trim: '#c9a65a' }), id: 'last', keeper: true,
  lines: ['Mind the chairs. They are older than the argument about who owns them.', 'I still go to the window at dusk. Habit is only love with its coat on.', 'The turtle passed again last night. It never looks up. I always wave.'], night: 'Stay till it’s light. The sea is honest by day.' };

export function createKeep({ scene, player, party, journey, guild }) {
  const state = { inside: false, up: 0, rise: 0, ready: false, scene: new THREE.Scene(), door: null }, group = new THREE.Group(), inner = state.scene; scene.add(group); group.position.set(K0.x, 0, K0.z); group.rotation.y = YAW; let S = null, R = null, patch = null, floor = null, asked = false, roomP = null;
  player.haven = [K0.x, K0.z];
  const fetchKeep = () => loadSculpt('seakeep', 'keep', { building: { map: 'building', glow: 'building_e', cut: 0.45, night: 1.6, gain: 1.45 }, environment: { map: 'environment', cut: 0.45, gain: 1.75 }, sand: { map: 'sand' } }).then((s) => { S = s; group.add(s.near, s.far); s.near.traverse((o) => { if (o.isMesh) castsShadow(o); }); s.near.visible = false; group.updateMatrixWorld(true); patch = addPatch(s.grid, K0.x, 0, K0.z, YAW); state.ready = true; const P = player.pos; if (Math.hypot(P.x - K0.x, P.z - K0.z) < 60) player.teleport(...out(JETTY[0], JETTY[2] - 2)); }, () => {});
  const fetchRoom = () => (roomP ||= loadSculpt('room', 'room', { room: { map: 'room', baked: true, gain: 1.25 } }).then((s) => { R = s; s.near.position.set(K0.x, HIGH, K0.z); inner.add(s.near); s.near.updateMatrixWorld(true); floor = addPatch(s.grid, K0.x, HIGH, K0.z, 0); floor.shut = true; floor.on = false; floor.roof = HIGH + 6.1; }));

  /* The drowned road: paving on short piers, a lamp at every fourth stride, weed still hanging from its sides. */
  const r = rng(8118), [jx, jz] = out(JETTY[0], JETTY[2]), a = Math.atan2(K0.z, K0.x) - 0.004, S0 = [Math.cos(a) * 1404, Math.sin(a) * 1404], L = Math.hypot(jx - S0[0], jz - S0[1]), way = Math.atan2(jx - S0[0], jz - S0[1]), y0 = heightAt(...S0) + 0.05, road = new THREE.Group(), floors = [], kit = new Kit(), n = Math.ceil(L / 3.2), lamps = [];
  const deck = (q) => { const k = Math.min(1, q * 3.2); return y0 + (JETTY[1] + 0.35 - y0) * (k * k * (3 - 2 * k)) - 0.35 * Math.max(0, q - 0.9) * 10; };
  for (let k = 0; k < n; k++) { const q = (k + 0.5) / n, x = S0[0] + (jx - S0[0]) * q, z = S0[1] + (jz - S0[1]) * q, y = deck(q), ya = deck(k / n), yb = deck((k + 1) / n), stone = '#8f9088'; kit.at(place(x, y, z, way, -Math.atan2(yb - ya, L / n), 0)); for (let e = 0; e < 3; e++) kit.box((e - 1) * 1.36, -0.34, 0, 1.32, 0.34 + (r() - 0.5) * 0.05, L / n + 0.02, 'ashlar', mul(stone, 0.84 + r() * 0.3)); kit.box(0, -0.8, 0, 3.8, 0.48, L / n + 0.05, 'rubble', '#6f746c'); if (k % 3 === 1) { kit.box(0, -12, 0, 2.8, 11.3, 1.5, 'rubble', '#5f655d'); } for (const e of [-1, 1]) if (r() < 0.8) kit.box(e * 1.96, -0.9 - r() * 0.7, (r() - 0.5) * 2, 0.08, 0.9 + r() * 0.6, 0.5 + r(), 'thatch', '#3f5a44'); if (k % 4 === 2) for (const e of [-1, 1]) { kit.at(place(x, y, z, way)); kit.box(e * 1.85, -0.3, 0, 0.42, 1.0, 0.42, 'ashlar', stone); kit.lathe([[0.02, 0.7], [0.15, 0.74], [0.17, 1.08], [0.1, 1.16], [0, 1.2]], e * 1.85, 0, 0, 8, 'lamp', '#ffc060'); lamps.push([x, z]); } floors.push(addFloor(x, z, 2.05, L / n / 2 + 0.02, way, ya, yb)); }
  const mesh = kit.mesh(); road.add(mesh); scene.add(road); const lay = (on) => { for (const f of floors) f.off = !on; }; road.position.y = -9; road.visible = false; lay(false);
  // Foam where the stones come through.
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(9, L, 4, 40).rotateX(-Math.PI / 2), material('varying vec2 vP; varying vec3 vW; void main() { vP = vec2(position.x / 4.5, position.z); vec4 w = modelMatrix * vec4(position, 1.); w.y += .10 + .05 * sin(uTime * 1.3 + position.z * .4); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', 'varying vec2 vP; varying vec3 vW; uniform float uA; void main() { float n = texture(uNoise, vW.xz * .11 + uTime * .02).a * .6 + texture(uNoise, vW.xz * .31 - uTime * .03).a * .4, a = smoothstep(1., .42, abs(vP.x) + (n - .5) * 1.2) * smoothstep(.42, .62, n + uA * .25) * (.30 + .7 * uA); if (a < .01) discard; gl_FragColor = vec4(finish(haze(vec3(.86, .90, .88) * (uAmbSky + uLightCol * .6), vW)), a * .8); }', { transparent: true, depthWrite: false, uniforms: { uA: { value: 0 } } })); foam.position.set((S0[0] + jx) / 2, 0, (S0[1] + jz) / 2); foam.rotation.y = way; foam.renderOrder = 4; foam.visible = false; scene.add(foam);

  // Inside: the watcher, a soft shadow under every pair of feet.
  const shade = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, '#000a'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })() }), discs = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), shade); m.renderOrder = 2; inner.add(m); return m; });
  let lady = null; const seat = { x: 1.9, z: -2.2, yaw: -0.25 }; const talker = { d: WATCHER, pos: new THREE.Vector3(K0.x + seat.x, HIGH, K0.z + seat.z), yaw: seat.yaw, line: 0, radius: 0.5, get f() { return lady; }, seen: true, away: () => !state.inside };
  const move = (o, to) => { for (const m of [o.group, ...o.ribbons.map((q) => q.mesh), ...o.drapes.map((q) => q.mesh)]) if (m.parent !== to) to.add(m); };
  function enter() { guild.dim(() => { lady ||= new Figure(WATCHER, inner); state.inside = true; floor.on = true; patch && (patch.on = false); player.pos.kept = null; player.teleport(K0.x + IN[0], K0.z + IN[1]); player.pos.y = HIGH + 0.05; player.yaw = Math.PI; for (const m of party.mates) { m.pos.kept = null; m.pos.set(K0.x + [-0.9, 2.2, -2.2][m.k], HIGH, K0.z + [2.2, 1.7, 1.2][m.k]); m.vy = 0; m.yaw = Math.PI; m.f.settle(); } party.indoors = true; journey.title('The Great Room', 'somebody has kept it dusted'); state.moved?.(Math.PI * 2); }); }
  function leave() { guild.dim(() => { state.inside = false; party.indoors = false; floor.on = false; if (patch) patch.on = true; for (const f of [player.figure, ...party.mates.map((m) => m.f)]) move(f, scene); player.pos.kept = null; player.teleport(...out(DOOR[0], DOOR[2])); player.yaw = YAW; for (const m of party.mates) { m.pos.kept = null; party.put(m, 1.2); } state.moved?.(YAW + Math.PI); }); }

  state.raise = (now) => { if (state.rise) return; state.rise = now ? 1 : 0.001; road.visible = foam.visible = true; if (now) { road.position.y = 0; lay(true); road.updateMatrixWorld(true); } };
  state.sink = () => { state.rise = 0; road.visible = foam.visible = false; road.position.y = -9; lay(false); if (state.inside) leave(); };
  state.offer = () => { const P = player.pos; if (state.inside) return Math.hypot(P.x - K0.x - EXIT[0], P.z - K0.z - EXIT[1]) < 1.5 && !talker.near ? ['Take the hoist down to the sea', leave] : null; const [dx, dz] = out(DOOR[0], DOOR[2]); if (Math.hypot(P.x - dx, P.z - dz) < 3.4 && Math.abs(P.y - DOOR[1]) < 2.6) return state.rise >= 1 ? ['Ring to be drawn up to the window', () => { fetchRoom().then(enter, () => journey.note('The hoist sticks halfway and comes down again. (The room could not be loaded.)')); }] : ['Pull the hoist rope', () => { journey.note('A small bell answers, high up. Nobody lowers the hoist. Somebody is listening for a different bell.'); audio.play('step', 3); }]; return null; };
  state.talker = talker; state.maps = () => [patch, floor]; state.out = out; state.start = S0; state.at = () => (state.inside || Math.hypot(player.pos.x - K0.x, player.pos.z - K0.z) < 90 ? [S0[0] - Math.cos(a) * 6, S0[1] - Math.sin(a) * 6] : null);

  state.update = (dt, camera) => {
    const P = player.pos, d = Math.hypot(camera.position.x - K0.x, camera.position.z - K0.z); if (!asked && (d < 1500 || U.uTime.value > 6)) { asked = true; fetchKeep(); } if (d < 420 && state.rise && !roomP) fetchRoom();
    if (S) { const near = d < 330; S.near.visible = near; S.far.visible = !near; for (const m of S.near.children) m.visible = near; }
    if (state.rise && state.rise < 1) { const k = (state.rise = Math.min(1, state.rise + dt / 11)); road.position.y = -9 * (1 - k * k * (3 - 2 * k)); foam.material.uniforms.uA.value = Math.sin(k * Math.PI); if (k === 1) { lay(true); for (const q of [player, ...party.mates]) q.pos.y = Math.max(q.pos.y, floorAt(q.pos.x, q.pos.z, q.pos.y + 3)); } } else foam.material.uniforms.uA.value *= Math.exp(-dt * 0.5);
    if (!state.inside) return; const figs = [player.figure, ...party.mates.map((m) => m.f), lady]; figs.forEach((f) => move(f, inner));
    const dx = P.x - talker.pos.x, dz = P.z - talker.pos.z, D = Math.hypot(dx, dz); talker.near = D < 2.6; talker.yaw += angle((D < 3.4 ? Math.atan2(dx, dz) : seat.yaw) - talker.yaw) * (1 - Math.exp(-3 * dt)); talker.pos.y = HIGH; if (D < 0.75 && D > 0.01) { P.x += dx / D * (0.75 - D); P.z += dz / D * (0.75 - D); } lady.pose(dt, talker.pos, talker.yaw, { speed: 0, talking: D < 3.4 });
    [P, ...party.mates.map((m) => m.pos), talker.pos].forEach((p, i) => { discs[i].visible = true; discs[i].position.set(p.x, floorAt(p.x, p.z, p.y + 0.3) + 0.015, p.z); }); for (let i = party.mates.length + 2; i < 5; i++) discs[i].visible = false; for (const o of inner.children) if (o.visible) o.updateMatrixWorld();
  };
  return state;
}

/* ---- Those whose work is in here. ---- */
export const THANKS = [
  ['Faces and hair of most of the people', 'Mishu', 'ryanwheeler7321', 'CC BY 4.0', 'https://sketchfab.com/3d-models/none-d81f585fe0e04869a8943f7bed423647'],
  ['Elysavra', 'Elysavra, the Emerald Court Princess', '6 (Atahan3D)', 'CC BY 4.0', 'https://sketchfab.com/3d-models/elysavra-the-emerald-court-princess-888290bef223497ca7e00d1fc0d43ead'],
  ['The keeper of the tower', 'Wizard', 'salman_ali', 'CC BY 4.0', 'https://sketchfab.com/3d-models/wizard-d7309f0f6200411ab872aed55570a13b'],
  ['The Sea Keep', 'Sea Keep “Lonely Watcher”', 'Artjoms Horosilovs', 'CC BY-NC-SA 4.0', 'https://sketchfab.com/3d-models/none-09a15a0c14cb4accaf060a92bc70413d'],
  ['The Great Room', 'The Great Drawing Room', 'The Hallwyl Museum', 'CC BY 4.0', 'https://sketchfab.com/3d-models/none-feb9ad17e042418c8e759b81e3b2e5d7'],
  ['The castle on the turtle', 'Floating Castle', 'shahriyarshahrabi', 'CC BY 4.0', 'https://sketchfab.com/3d-models/none-1e157bab3a4042eb834ca07d73aa28ce'],
];
