// Movement for whichever playable character is active: on foot, in the air, in the saddle, and with a weapon out.
import * as THREE from 'three';
import { U } from './shared.js';
import { heightAt, slopeAt } from './world.js';
import { floorAt, resolve, blocked } from './collide.js';
import { Figure, damp, angle } from './figure.js';
import { PLAYABLE } from './cast.js';
import { audio } from './audio.js';

// dur in seconds, at: when the blow lands (0..1), cost in breath, dmg, reach, step: how far it carries you.
const MOVES = { light1: { dur: 0.58, at: 0.42, cost: 13, dmg: 1, reach: 2.3, step: 3.0 }, light2: { dur: 0.58, at: 0.42, cost: 13, dmg: 1, reach: 2.3, step: 3.0 }, heavy: { dur: 1.05, at: 0.55, cost: 30, dmg: 2.6, reach: 2.6, step: 4.2 } };
export class Player {
  constructor(scene, x, z) {
    this.pos = new THREE.Vector3(x, heightAt(x, z), z); this.vel = new THREE.Vector3(); this.yaw = 2.6; this.ground = true; this.gliding = false; this.air = 0; this.bank = 0; this.slope = { x: 0, y: 0 }; this.press = 1; this.water = false; this.mount = null; this.fight = null; this.breath = 100; this.health = 6; this.armed = 0; this.guard = 0; this.jolt = 0; this.safe = 0; this.rest = 0; this.turn = 0; this.down = 0; this.foes = null; this.target = null; this.shake = 0; this.maxHealth = 6; this.maxBreath = 100; this.sitting = false;
    this.scene = scene; this.figures = []; this.choose(0);
  }

  choose(i) { this.index = i; this.char = PLAYABLE[i]; this.figures[i] ??= new Figure(PLAYABLE[i], this.scene); this.figures.forEach((f, k) => f.show(k === i)); this.figure = this.figures[i]; this.figure.phase = 0; this.figure.settle(); }
  get eye() { return this.figure.height * 0.9 + (this.mount ? 1.0 : 0); }
  teleport(x, z) { if (this.mount) this.dismount(); this.pos.set(x, floorAt(x, z) + 0.1, z); this.vel.set(0, 0, 0); this.figure.settle(); }

  ride(h) { this.mount = h; h.rider = true; h.call = 0; h.goal = null; this.fight = null; this.armed = 0; this.figure.prop('weapon', false); this.vel.set(0, 0, 0); this.pos.copy(h.pos); this.yaw = h.yaw; h.speed = 0; }
  dismount() { const h = this.mount; if (!h) return; this.mount = null; h.rider = false; h.home = [h.pos.x, h.pos.z]; h.wait = 6; for (const s of [1, -1]) { const x = h.pos.x + Math.cos(h.yaw) * s * 1.1, z = h.pos.z - Math.sin(h.yaw) * s * 1.1; if (!blocked(x, z, 0.3, h.pos.y) || s < 0) { this.pos.set(x, Math.max(floorAt(x, z, h.pos.y + 1), -1), z); break; } } this.vel.set(0, 0, 0); this.figure.settle(); }

  start(kind) { const m = { ...MOVES[kind], ...this.char.moves?.[kind] }; if (this.breath < 6) return; this.breath -= m.cost; this.rest = 0.7; this.armed = 9; this.fight = { kind, t: 0, m, done: false, next: null }; if (this.target) this.yaw = Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z); audio.play('whoosh', kind === 'heavy' ? 1.4 : 0.9); }
  strike(kind) { if (this.mount || !this.ground || this.down) return; const f = this.fight; if (f?.kind === 'dodge' ? f.t < 0.75 : f) { if (f.m && f.t > 0.3) f.next = kind; return; } this.start(kind === 'heavy' ? 'heavy' : 'light1'); }
  dodge(ix, iz) { if (this.mount || !this.ground || this.breath < 8 || this.down || (this.fight && this.fight.t < 0.35) || this.fight?.kind === 'dodge') return; this.breath -= 20; this.rest = 0.6; const l = Math.hypot(ix, iz); if (l > 0.1) this.yaw = Math.atan2(ix, iz); this.fight = { kind: 'dodge', t: 0, dur: 0.62 }; this.safe = 0.42; audio.play('step', 3); }
  // Someone's blow arrives from (x, z). Returns 'miss', 'block', 'turn' (a guard raised at the last moment) or 'hit'.
  take(dmg, x, z, push = 5) {
    if (this.safe > 0 || this.down) return 'miss'; const a = Math.atan2(x - this.pos.x, z - this.pos.z), face = Math.abs(angle(a - this.yaw)) < 1.2;
    if (this.guard > 0 && face && !this.mount) { if (this.guard < 0.22) { this.jolt = 0.6; audio.play('clang', 1.5); this.shake = 0.2; return 'turn'; } const c = dmg * 17; this.breath -= c; this.rest = 0.9; this.jolt = 1; audio.play('clang', 1); this.vel.x -= Math.sin(a) * push * 0.5; this.vel.z -= Math.cos(a) * push * 0.5; if (this.breath > 0) return 'block'; this.breath = 0; }
    if (this.mount) this.dismount(); this.health -= dmg * (this.char.armour ?? 1); this.safe = 0.7; this.calm = 0; this.shake = 0.45; this.figure.mat.uniforms.uFlash.value = 1; audio.play('hit', 1.2); this.fight = { kind: 'hurt', t: 0, dur: 0.45 }; this.vel.x -= Math.sin(a) * push; this.vel.z -= Math.cos(a) * push; if (this.health <= 0) { this.health = 0; this.down = 0.001; this.fight = null; } return 'hit';
  }

  saddle(dt, input, ix, iz, mag) {
    const h = this.mount, p = this.pos, v = this.vel, want = mag < 0.1 ? 0 : (input.run ? 12.2 : input.walk ? 1.8 : 5.0) * (this.water ? 0.45 : 1); let d = 0; if (mag > 0.1) { d = angle(Math.atan2(ix, iz) - this.yaw); const rate = 2.7 / (1 + h.speed * 0.10); this.yaw += Math.max(-rate * dt, Math.min(rate * dt, d)); }
    h.turn = damp(h.turn, Math.max(-1, Math.min(1, d)), 5, dt); h.speed = damp(h.speed, want * Math.max(0.2, Math.cos(d) * 0.5 + 0.5), want > h.speed ? 1.3 : 2.4, dt); if (input.jumpHit && this.ground && h.speed > 2) { v.y = 6.4; this.ground = false; input.jumpHit = false; }
    slopeAt(p.x, p.z, this.slope); const up = this.slope.x * Math.sin(this.yaw) + this.slope.y * Math.cos(this.yaw); if (this.ground && up > 0.95 && p.y - heightAt(p.x, p.z) < 0.3) h.speed = Math.min(h.speed, 0.4); v.y -= 19 * dt; const ox = p.x, oz = p.z; p.x += Math.sin(this.yaw) * h.speed * dt; p.z += Math.cos(this.yaw) * h.speed * dt; p.y += v.y * dt; if (resolve(p, 0.62, 2.2)) h.speed = Math.min(h.speed, Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-3) + 0.3); this.bound(); const bed = floorAt(p.x, p.z, p.y + 0.7), floor = Math.max(bed, -1.25); this.water = bed < -0.3;
    if (p.y <= floor || (this.ground && v.y <= 0 && p.y - floor < 0.6)) { p.y = this.ground ? Math.max(floor, damp(p.y, floor, 24, dt)) : floor; if (!this.ground) audio.play('hoof', 1.6); v.y = 0; this.ground = true; } else this.ground = false; v.x = Math.sin(this.yaw) * h.speed; v.z = Math.cos(this.yaw) * h.speed;
    h.pos.copy(p); h.yaw = this.yaw; h.b.pose(dt, p, this.yaw, { speed: h.speed, turn: h.turn, ground: this.ground, vy: v.y }); const beats = Math.floor(h.b.ph * (h.speed > 8 ? 3 : h.speed > 3 ? 2 : 4)); if (beats !== h.hoof && this.ground && h.speed > 0.6) { h.hoof = beats; audio.play('hoof', 0.6 + h.speed * 0.05); } this.press = this.ground ? 1 : 0; this.figure.pose(dt, h.b.saddle, this.yaw, { speed: 0, ride: h.b.motion, turn: h.turn, vel: v, ground: true });
  }
  bound() { const p = this.pos, rr = Math.hypot(p.x, p.z); if (rr > 1540 && !(this.haven && Math.hypot(p.x - this.haven[0], p.z - this.haven[1]) < 74)) { p.x *= 1540 / rr; p.z *= 1540 / rr; } }

  update(dt, input, camYaw) {
    const p = this.pos, v = this.vel, m = this.char.move, mag = this.down ? 0 : Math.min(1, Math.hypot(input.x, input.y)), might = this.char.might * (this.edge ?? 1), haste = this.char.might;
    const s = Math.sin(camYaw), c = Math.cos(camYaw), ix = input.x * c - input.y * s, iz = -input.x * s - input.y * c;
    this.safe -= dt; this.rest -= dt; this.jolt = Math.max(0, this.jolt - dt * 4); this.shake = Math.max(0, this.shake - dt * 2); this.calm = (this.calm || 0) + dt; const fl = this.figure.mat.uniforms.uFlash; fl.value = Math.max(0, fl.value - dt * 5); if (this.rest < 0) this.breath = Math.min(this.maxBreath, this.breath + dt * (this.guard > 0 ? 9 : 34)); if (this.calm > 9 && !this.down) this.health = Math.min(this.maxHealth, this.health + dt * 0.35);
    if (this.mount) { this.gliding = false; this.guard = 0; this.saddle(dt, input, ix, iz, mag); return; }
    // Weapon work.
    if (input.dodgeHit) { input.dodgeHit = false; this.dodge(ix, iz); } if (input.lightHit) { input.lightHit = false; this.strike('light'); } if (input.heavyHit) { input.heavyHit = false; this.strike('heavy'); }
    this.guard = input.block && !this.fight && this.ground && !this.down && this.breath > 0 ? this.guard + dt : 0; if (this.guard) this.armed = 9; this.armed -= dt; let pace = 1, dir = 0; const T = this.target;
    const f = this.fight; if (f) { const dur = f.dur || f.m.dur * (0.6 + 0.4 * haste); f.t += dt / dur; if (f.kind === 'dodge') { const k = f.t < 0.7 ? 9.2 : 3; v.x = Math.sin(this.yaw) * k; v.z = Math.cos(this.yaw) * k; } else if (f.m) { const k = f.t > f.m.at - 0.16 && f.t < f.m.at + 0.05 ? f.m.step : 0.0; v.x = damp(v.x, Math.sin(this.yaw) * k, 16, dt); v.z = damp(v.z, Math.cos(this.yaw) * k, 16, dt); if (!f.done && f.t >= f.m.at) { f.done = true; if (this.char.spell && f.kind === 'heavy') this.spells?.cast(this, this.char.spell, f.m.dmg * might); else this.foes?.struck(this, f.m, might); } if (f.next && f.t > 0.66) this.start(f.next === 'heavy' ? 'heavy' : f.kind === 'light1' ? 'light2' : 'light1'); } if (this.fight?.t >= 1) this.fight = null; }
    if (this.down) { this.down = Math.min(1, this.down + dt * 1.6); } const busy = !!this.fight;
    this.gliding = !this.ground && input.jump && this.air > 0.22 && v.y < 1.5 && !busy && !this.down;
    const speed = (input.run && !this.guard ? m.run : m.walk * 0.68) * (this.water ? m.wade : 1) * (this.guard ? 0.55 : 1) * pace;
    if (this.gliding) {
      // Always moving forward; steering turns the heading.
      const d = mag > 0.1 ? angle(Math.atan2(ix, iz) - this.yaw) : 0; this.yaw += Math.max(-m.steer * dt, Math.min(m.steer * dt, d)); this.bank = damp(this.bank, Math.max(-0.5, Math.min(0.5, d)), 4, dt);
      const w = U.uWindDir.value, k = Math.min(U.uWind.value, 2), g = m.glide * (0.65 + 0.35 * mag);
      v.x = damp(v.x, Math.sin(this.yaw) * g + w.x * k * 1.4, 2.2, dt); v.z = damp(v.z, Math.cos(this.yaw) * g + w.y * k * 1.4, 2.2, dt);
      // Wind striking a rising slope gives lift near the ground.
      slopeAt(p.x, p.z, this.slope); const lift = Math.max(0, this.slope.x * w.x + this.slope.y * w.y) * k * 7 * Math.max(0, 1 - (p.y - heightAt(p.x, p.z)) / 22);
      v.y = damp(v.y, -m.sink + lift, 3.2, dt);
    } else {
      this.bank = damp(this.bank, 0, 6, dt); if (!busy) { const k = this.ground ? m.accel : 2.2; v.x = damp(v.x, ix * speed, k, dt); v.z = damp(v.z, iz * speed, k, dt); const before = this.yaw;
        if (this.guard && T) { this.yaw += angle(Math.atan2(T.pos.x - p.x, T.pos.z - p.z) - this.yaw) * (1 - Math.exp(-14 * dt)); if (mag > 0.1) dir = angle(Math.atan2(v.x, v.z) - this.yaw); } else if (mag > 0.1) this.yaw += angle(Math.atan2(ix, iz) - this.yaw) * (1 - Math.exp(-m.accel * dt)); this.turn = damp(this.turn, angle(this.yaw - before) / Math.max(dt, 1e-3) * 0.3, 8, dt); }
      v.y -= (m.gravity ?? 22) * dt;
    }
    if (this.ground && input.jumpHit && !busy && !this.down) { v.y = m.jump; this.ground = false; this.air = 0; input.jumpHit = false; }

    // Too steep to climb: remove the uphill part of the move and slide. Built floors are exempt.
    if (this.ground && p.y - heightAt(p.x, p.z) < 0.2) { slopeAt(p.x, p.z, this.slope); const g = Math.hypot(this.slope.x, this.slope.y); if (g > m.climb) { const nx = this.slope.x / g, nz = this.slope.y / g, up = v.x * nx + v.z * nz; if (up > -3) { v.x -= nx * (up + 3); v.z -= nz * (up + 3); } } }
    p.x += v.x * dt; p.z += v.z * dt; p.y += v.y * dt; this.touch = resolve(p, 0.32); this.bound();
    const bed = heightAt(p.x, p.z), floor = Math.max(floorAt(p.x, p.z, p.y + 0.5), -1.0); this.water = bed < -0.2 && p.y < 0.2;
    if (p.y <= floor || (this.ground && v.y <= 0 && p.y - floor < 0.45)) { p.y = floor; v.y = 0; this.ground = true; this.air = 0; } else { this.ground = false; this.air += dt; }

    this.press = this.ground ? 1 : Math.max(0, 1 - (p.y - bed) * 1.4); if (p.y - bed > 0.6 && this.ground) this.press = 0; this.figure.prop('weapon', this.armed > 0 && !this.gliding); this.figure.fallen = this.down;
    const pose = this.fight ? { kind: this.fight.kind, t: Math.min(1, this.fight.t) } : this.guard ? { kind: 'block', t: 1, jolt: this.jolt } : null; this.figure.pose(dt, p, this.yaw, { speed: Math.hypot(v.x, v.z), dir, ground: this.ground, gliding: this.gliding, sit: this.sitting && mag < 0.1, vy: v.y, bank: this.bank, vel: v, fight: pose, turn: this.turn, armed: this.armed > 0 });
  }
}
