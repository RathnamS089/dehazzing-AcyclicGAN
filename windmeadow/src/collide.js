// Solid things and floors, kept in a 16 m grid so that a town costs no more to walk through than a field.
import { heightAt } from './world.js';

const CELL = 16, grid = new Map(), key = (i, j) => i * 4096 + j, cell = (v) => Math.floor(v / CELL) + 1024;
function put(o, r) { for (let i = cell(o.x - r); i <= cell(o.x + r); i++) for (let j = cell(o.z - r); j <= cell(o.z + r); j++) { const k = key(i, j); let c = grid.get(k); if (!c) grid.set(k, (c = { round: [], box: [], floor: [] })); c[o.kind].push(o); } return o; }
const at = (x, z) => grid.get(key(cell(x), cell(z)));
// A post, trunk or boulder. top is absolute; without it, h is measured from the ground.
export const addRound = (x, z, r, h = 9, base) => { const y = base ?? heightAt(x, z); return put({ kind: 'round', x, z, r, y0: y - 1, y1: y + h, on: true }, r + 0.6); };
// A wall or house: half sizes hw, hd, turned by yaw.
export const addBox = (x, z, hw, hd, yaw, y0, y1) => put({ kind: 'box', x, z, hw, hd, c: Math.cos(yaw), s: Math.sin(yaw), y0, y1, on: true }, Math.hypot(hw, hd) + 0.6);
// Something to stand on. Its height runs from y0 at local -z to y1 at +z, so the same thing makes decks, ramps and stairs.
export const addFloor = (x, z, hw, hd, yaw, y0, y1 = y0) => put({ kind: 'floor', x, z, hw, hd, c: Math.cos(yaw), s: Math.sin(yaw), y0, y1 }, Math.hypot(hw, hd));
// A sculpture's own walkable map: heights in centimetres on a grid, set down in the world and turned with it.
const patches = [], NONE = -32768;
export const addPatch = (g, x, y, z, yaw) => { const p = { g, x, y, z, c: Math.cos(yaw), s: Math.sin(yaw), on: true, roof: 1e9 }; patches.push(p); return p; };
const cellOf = (p, x, z) => { const [u, v] = local(p, x, z), i = Math.floor((u - p.g.x0) / p.g.cell), j = Math.floor((v - p.g.z0) / p.g.cell); return i < 0 || j < 0 || i >= p.g.W || j >= p.g.H ? -1 : j * p.g.W + i; };
const tread = (p, k) => { if (k < 0) return null; const v = p.g.g[k]; if (v !== NONE) return p.y + v / 100; const t = p.g.top[k]; return !p.shut && t > -260 && t < 45 ? p.y + t / 100 : null; }, crest = (p, k) => (k < 0 || p.g.top[k] === NONE ? -1e9 : p.y + p.g.top[k] / 100);
const barred = (p, x, z, y) => { const k = cellOf(p, x, z); if (k < 0) return !!p.shut; const h = tread(p, k); return h === null ? crest(p, k) > y + 0.45 || !!p.shut : h > y + 0.62; };
const local = (o, x, z) => { const dx = x - o.x, dz = z - o.z; return [dx * o.c - dz * o.s, dx * o.s + dz * o.c]; };

/* Highest surface at or below y (with a step up allowed). */
export function floorAt(x, z, y = 1e9) {
  let h = heightAt(x, z); const c = at(x, z); if (c) for (const f of c.floor) { if (f.off) continue; const [u, v] = local(f, x, z); if (Math.abs(u) <= f.hw && Math.abs(v) <= f.hd) { const q = f.y0 + (f.y1 - f.y0) * (v / f.hd * 0.5 + 0.5); if (q > h && q <= y) h = q; } }
  for (const p of patches) if (p.on) { const q = tread(p, cellOf(p, x, z)); if (q !== null && q > h && q <= y) h = q; } return h;
}
// Pushes a standing body of radius R out of everything solid. Returns true if it touched.
export function resolve(p, R, tall = 1.6) {
  let hit = false; for (const q of patches) if (q.on) { const was = p.kept && Math.hypot(p.kept[0] - p.x, p.kept[1] - p.z) < 1.5 ? p.kept : null; if (barred(q, p.x, p.z, p.y)) { hit = true; if (was) { if (!barred(q, p.x, was[1], p.y)) p.z = was[1]; else if (!barred(q, was[0], p.z, p.y)) p.x = was[0]; else { p.x = was[0]; p.z = was[1]; } } } if (cellOf(q, p.x, p.z) >= 0 && !barred(q, p.x, p.z, p.y)) (p.kept ||= [0, 0]).splice(0, 2, p.x, p.z); }
  const c = at(p.x, p.z); if (!c) return hit; const lo = p.y + 0.45, hi = p.y + tall;
  for (const q of c.round) { if (!q.on || lo > q.y1 || hi < q.y0) continue; const dx = p.x - q.x, dz = p.z - q.z, r = q.r + R, l = Math.hypot(dx, dz); if (l < r) { p.x = q.x + dx / (l || 1) * r; p.z = q.z + dz / (l || 1) * r; hit = true; } }
  for (const q of c.box) {
    if (!q.on || lo > q.y1 || hi < q.y0) continue; let [u, v] = local(q, p.x, p.z); const cu = Math.max(-q.hw, Math.min(q.hw, u)), cv = Math.max(-q.hd, Math.min(q.hd, v)); let du = u - cu, dv = v - cv; const l = Math.hypot(du, dv);
    if (l >= R) continue; if (l > 1e-5) { u = cu + du / l * R; v = cv + dv / l * R; } else if (q.hw - Math.abs(u) < q.hd - Math.abs(v)) u = Math.sign(u || 1) * (q.hw + R); else v = Math.sign(v || 1) * (q.hd + R);
    p.x = q.x + u * q.c + v * q.s; p.z = q.z - u * q.s + v * q.c; hit = true;
  }
  return hit;
}
export function blocked(x, z, pad = 0.35, y = null) {
  const c = at(x, z); if (!c) return false; const h = y ?? heightAt(x, z);
  for (const q of c.round) if (q.on && h + 0.45 < q.y1 && h + 1.6 > q.y0 && Math.hypot(q.x - x, q.z - z) < q.r + pad) return true;
  for (const q of c.box) { if (!q.on || h + 0.45 > q.y1 || h + 1.6 < q.y0) continue; const [u, v] = local(q, x, z); if (Math.abs(u) < q.hw + pad && Math.abs(v) < q.hd + pad) return true; } return false;
}
// Is a single point inside something? Used to keep the camera out of walls.
export function inside(x, y, z, pad = 0.2) {
  for (const p of patches) if (p.on) { const k = cellOf(p, x, z); if (k < 0) { if (p.shut) return true; continue; } const h = tread(p, k); if (y > p.roof || (h === null ? y < crest(p, k) + pad * 0.5 : y < h + pad)) return true; }
  const c = at(x, z); if (!c) return false; for (const q of c.box) { if (y < q.y0 - pad || y > q.y1 + pad) continue; const [u, v] = local(q, x, z); if (Math.abs(u) < q.hw + pad && Math.abs(v) < q.hd + pad) return true; }
  for (const f of c.floor) { if (f.off) continue; const [u, v] = local(f, x, z); if (Math.abs(u) < f.hw && Math.abs(v) < f.hd) { const q = f.y0 + (f.y1 - f.y0) * (v / f.hd * 0.5 + 0.5); if (y < q + pad && y > q - 0.5) return true; } } return false;
}
