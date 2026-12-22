// The open road's own business: rest fires, treasure, the two guilds' contracts, who walks with you, and the ribbon of
// bearings along the top of the view.
import { U } from './shared.js';
import { PLACES, heightAt } from './world.js';
import { PLAYABLE } from './cast.js';
import { HAUNTS } from './wilds.js';
import { audio } from './audio.js';

const $ = (id) => document.getElementById(id), el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const HALLS = { harrow: { name: 'The Guild of the Open Road', where: 'Harrowmarch', jobs: ['thorn', 'abbey', 'camp0', 'camp1', 'camp5'] }, light: { name: 'The Lamplit Company', where: 'Lastlight', jobs: ['king', 'barrow', 'camp2', 'camp3', 'camp4'] } };
const PAY = { thorn: 3, king: 3, barrow: 3, abbey: 3 }, RANKS = [[0, 'Unlisted'], [1, 'Footsore'], [4, 'Lamp-bearer'], [8, 'Road-warden'], [13, 'Open Hand'], [17, 'First Party']];
const GIFTS = { stitch: ['A red thread, wound on bone. One more stitch of health.', 'stitch'], breath: ['A flask of cold hill air. Your breath lasts longer.', 'breath'], edge: ['A whetstone with a star in it. Your blows land harder.', 'edge'] };

export function createGuild({ scene, player, foes, party, wilds, journey, weather, visible }) {
  const st = { lit: {}, jobs: {}, open: {}, gifts: { stitch: 0, breath: 0, edge: 0 }, renown: 0, rest: null }, panel = $('guild'), strip = $('compass'), g = strip.getContext('2d'); let shown = null, sit = 0, veil = null, stripKey = '';
  const rank = () => RANKS.filter(([n]) => st.renown >= n).pop()[1], apply = () => { player.maxHealth = 6 + st.gifts.stitch; player.maxBreath = 100 + 15 * st.gifts.breath; player.edge = 1 + 0.12 * st.gifts.edge + 0.04 * RANKS.findIndex(([, n]) => n === rank()); party.might = player.edge; };
  const name = (k) => HAUNTS[k].name, big = (s) => s[0].toUpperCase() + s.slice(1);
  function pay(k) { st.jobs[k] = 2; const was = rank(); st.renown += PAY[k] || 1; apply(); journey.note(`Contract done: ${name(k)}. ${rank() !== was ? `The guild lists you as ${rank()}.` : ''}`); [523, 659, 784].forEach((f, i) => setTimeout(() => audio.play('note', 1.2, f), i * 150)); journey.save(); }
  const accept = (k) => { st.jobs[k] = 1; audio.play('note', 1, 440); if (foes.cleared(k)) pay(k); journey.save(); draw(); };

  /* One sheet of paper serves for the guild's board and for a rest by the fire. */
  function draw() {
    if (!shown) return; const hall = HALLS[shown], sheet = $('guildsheet'), left = el('section'), right = el('section'); sheet.replaceChildren(el('h2', hall ? hall.name : shown.name), el('p', hall ? `You are listed as ${rank()}. Renown ${st.renown}.` : 'You are rested, and whoever walks with you is mended.', 'sub'), left, right);
    if (hall) { left.append(el('h3', 'Contracts')); for (const k of hall.jobs) { const s = st.jobs[k] || 0, row = el('div', '', 'row'), t = el('div'); t.append(el('b', HAUNTS[k].job), el('span', s === 2 ? 'Done' : `Renown ${PAY[k] || 1}. ${PAY[k] ? 'Bring a party.' : 'Two will do, or one careful one.'}`)); row.append(t); const b = el('button', s === 2 ? 'Done' : s === 1 ? 'On your list' : 'Take the contract'); b.disabled = s > 0; b.onclick = () => accept(k); row.append(b); left.append(row); } }
    else { left.append(el('h3', 'From here')); const go = el('button', 'Travel to another fire'); go.onclick = () => { close(); journey.toggle(true); }; left.append(go, el('p', 'Every fire you have lit is on the map. Click one to walk there by night and arrive rested.', 'sub')); const jobs = Object.keys(st.jobs).filter((k) => st.jobs[k] === 1); if (jobs.length) { left.append(el('h3', 'On your list')); for (const k of jobs) left.append(el('p', HAUNTS[k].job)); } else left.append(el('p', 'Contracts are posted at the guild halls in Harrowmarch, in the north-west, and Lastlight, on the east coast.', 'sub')); }
    right.append(el('h3', `Your party: ${party.mates.length} of 3`)); const list = el('div', '', 'folk'); PLAYABLE.forEach((c, i) => { if (!visible(i) || i === player.index) return; const on = party.mates.some((m) => m.i === i), b = el('button', '', on ? 'on' : ''); b.append(el('b', c.name), el('span', c.role)); b.setAttribute('aria-pressed', on); b.disabled = !on && party.mates.length >= 3; b.onclick = () => { if (on) { party.leave(i); draw(); return; } b.disabled = true; b.lastChild.textContent = 'on the way'; const p = party.join(i); if (p) p.then((ok) => { if (ok) { journey.note(`${c.name}: “${party.words(i, 0)}”`); audio.play('note', 1, 587); } draw(); journey.save(); }, () => { b.lastChild.textContent = 'could not be found'; }); }; list.append(b); }); right.append(list);
    const x = el('button', hall ? 'Leave the board' : 'Get up', 'close'); x.onclick = close; sheet.append(x);
  }
  const open = (what) => { shown = what; panel.classList.add('on'); draw(); }, close = () => { shown = null; panel.classList.remove('on'); document.activeElement?.blur?.(); };

  // Go dark, do something, come back.
  const dim = (fn) => { veil = { t: 0, fn }; };
  function rest(f) { st.rest = f.id; sit = 1.6; player.health = player.maxHealth; player.breath = player.maxBreath; for (const m of party.mates) { m.hp = 6; m.down = 0; } for (const k of Object.keys(HAUNTS)) if (k.startsWith('camp') && st.jobs[k] === 2 && Math.hypot(HAUNTS[k].x - f.x, HAUNTS[k].z - f.z) > 260) { st.jobs[k] = 0; for (const o of foes.list) if (o.group === k) foes.reset(o); } audio.play('note', 1.1, 330); journey.save(); setTimeout(() => open(f), 900); }
  function light(f) { st.lit[f.id] = 1; wilds.light(wilds.fires.indexOf(f), true); st.rest = f.id; journey.title(f.name, 'the fire is lit'); [392, 494, 587].forEach((h, i) => setTimeout(() => audio.play('note', 1.2, h), i * 190)); journey.save(); }
  const travel = (f) => { journey.toggle(false); dim(() => { player.teleport(f.x + 1.6, f.z + 1.2); if (f.y > heightAt(f.x, f.z) + 3) player.pos.y = f.y + 0.2; for (const m of party.mates) party.put(m); st.rest = f.id; journey.note(f.name); }); };

  function offer() {
    const P = player.pos, at = (o, r) => Math.hypot(P.x - o.x, P.z - o.z) < r; if (player.target && player.armed > 0) return null; const hurt = party.fallen(); if (hurt) return [`Help ${hurt.c.name} up`, () => { party.help(hurt); audio.play('note', 1, 494); }];
    for (const c of wilds.chests) if (!c.done && at(c, 1.9) && Math.abs(P.y - c.y) < 1.6) return ['Open the chest', () => { c.done = true; const [say, k] = GIFTS[c.gift]; st.gifts[k]++; st.open[wilds.chests.indexOf(c)] = 1; apply(); if (k === 'stitch') player.health = player.maxHealth; setTimeout(() => { journey.note(say); audio.play('note', 1.3, 784); }, 500); audio.play('clang', 0.5); journey.save(); }];
    for (const f of wilds.fires) if (at(f, 2.7) && Math.abs(P.y - f.y) < 2) return st.lit[f.id] ? ['Rest by the fire', () => rest(f)] : ['Light the rest fire', () => light(f)];
    for (const b of wilds.boards) if (at(b, 2.6)) return ['Read the guild’s board', () => open(b.id)]; return null;
  }

  /* The ribbon: north and its friends, the errand in red, contracts in gold, fires as small flames, named places near by. */
  const DIR = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
  function ribbon(camera) {
    const e = camera.matrixWorld.elements, yaw = Math.atan2(-e[8], e[10]), P = player.pos, W = strip.width, H = strip.height, marks = []; const aim = journey.target(); if (aim) marks.push([aim.at, 'errand']); for (const k in st.jobs) if (st.jobs[k] === 1) marks.push([[HAUNTS[k].x, HAUNTS[k].z], 'job']); for (const f of wilds.fires) { const d = Math.hypot(f.x - P.x, f.z - P.z); if (d < (st.lit[f.id] ? 260 : 420) && d > 5) marks.push([[f.x, f.z], st.lit[f.id] ? 'lit' : 'fire']); } for (const id in PLACES) { const p = PLACES[id], d = Math.hypot(p.x - P.x, p.z - P.z); if (d > p.R && d < 640) marks.push([[p.x, p.z], 'place', journey.st.places[id] ? p.name : '?', d]); }
    const key = `${yaw.toFixed(3)}|${P.x.toFixed(0)}|${P.z.toFixed(0)}|${marks.length}`; if (key === stripKey) return; stripKey = key; g.clearRect(0, 0, W, H); const X = (a) => { let d = a - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(d) < 1.25 ? W / 2 + d / 1.25 * (W / 2 - 14) : null; }, fade = (x) => Math.min(1, Math.max(0, 1.15 - Math.abs(x - W / 2) / (W / 2)) * 3); g.textAlign = 'center'; g.lineCap = 'round';
    g.globalAlpha = 0.5; g.fillStyle = '#14201c'; const q = g.createLinearGradient(0, 0, W, 0); q.addColorStop(0, '#14201c00'); q.addColorStop(0.2, '#14201caa'); q.addColorStop(0.8, '#14201caa'); q.addColorStop(1, '#14201c00'); g.fillStyle = q; g.fillRect(0, 12, W, 34);
    for (let a = 0; a < 360; a += 15) { const x = X(a * Math.PI / 180); if (x === null) continue; const l = DIR.find(([d]) => d === a); g.globalAlpha = fade(x) * (l ? 1 : 0.5); if (l) { g.fillStyle = l[1] === 'N' ? '#f0d58c' : '#f3eedd'; g.font = `600 ${l[1].length === 1 ? 23 : 16}px "Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif`; g.fillText(l[1], x, l[1].length === 1 ? 37 : 35); } else { g.strokeStyle = '#f3eedd'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, 26); g.lineTo(x, 34); g.stroke(); } }
    for (const [[mx, mz], kind, text] of marks) { const x = X(Math.atan2(mx - P.x, -(mz - P.z))); if (x === null) continue; g.globalAlpha = fade(x); if (kind === 'place') { g.fillStyle = '#f3eedd'; g.beginPath(); g.moveTo(x, 52); g.lineTo(x + 5, 58); g.lineTo(x, 64); g.lineTo(x - 5, 58); g.fill(); if (Math.abs(x - W / 2) < 70 && text !== '?') { g.font = 'italic 19px "Iowan Old Style", Palatino, Georgia, serif'; g.strokeStyle = '#14201c99'; g.lineWidth = 4; g.strokeText(text, x, 84); g.fillText(text, x, 84); } continue; }
      if (kind === 'errand' || kind === 'job') { g.fillStyle = kind === 'errand' ? '#d9583b' : '#f0c04a'; g.strokeStyle = '#14201c'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 46); g.lineTo(x + 9, 34); g.lineTo(x, 8); g.lineTo(x - 9, 34); g.closePath(); g.stroke(); g.fill(); } else { g.fillStyle = kind === 'lit' ? '#ffd98a' : '#d8d2c0'; g.beginPath(); g.moveTo(x, 46); g.quadraticCurveTo(x - 9, 60, x, 65); g.quadraticCurveTo(x + 9, 60, x, 46); g.fill(); } } g.globalAlpha = 1;
  }

  function update(dt, camera) {
    if (sit > 0) sit -= dt; party.sitting = sit > 0 || !!shown; player.sitting = party.sitting && shown !== 'harrow' && shown !== 'light';
    for (const k in st.jobs) if (st.jobs[k] === 1 && foes.cleared(k)) { pay(k); const m = party.mates[Math.floor(Math.random() * party.mates.length)]; if (m && !m.down) setTimeout(() => journey.note(`${m.c.name}: “${party.words(m.i, 1)}”`), 4200); }
    const a = journey.target()?.at || (() => { const k = Object.keys(st.jobs).find((q) => st.jobs[q] === 1); return k && [HAUNTS[k].x, HAUNTS[k].z]; })(); if (a) wilds.aim(a[0] - player.pos.x, a[1] - player.pos.z); wilds.update(dt, player.pos); ribbon(camera);
  }
  // Runs even while a sheet is up, on real time.
  const curtain = (dt) => { if (!veil) return 0; veil.t += dt; if (veil.t > 0.6 && veil.fn) { const f = veil.fn; veil.fn = null; f(); } const o = Math.min(1, veil.t / 0.5, Math.max(0, (1.5 - veil.t) / 0.6)); if (veil.t > 1.5) veil = null; return o; };
  const keep = () => ({ lit: st.lit, jobs: st.jobs, open: st.open, gifts: st.gifts, renown: st.renown, rest: st.rest, party: party.mates.map((m) => m.i) });
  const load = (d) => { Object.assign(st, { lit: {}, jobs: {}, open: {}, renown: 0, rest: null, ...d }); st.gifts = { stitch: 0, breath: 0, edge: 0, ...d?.gifts }; for (const k in st.jobs) if (!HAUNTS[k]) delete st.jobs[k]; wilds.fires.forEach((f, i) => wilds.light(i, !!st.lit[f.id])); wilds.chests.forEach((c, i) => { c.done = !!st.open[i]; }); for (const m of [...party.mates]) party.leave(m.i); for (const i of d?.party || []) if (PLAYABLE[i]) party.join(i)?.catch?.(() => {}); apply(); };
  // What the map shows and answers to.
  const fires = () => wilds.fires.filter((f) => st.lit[f.id]), errands = () => Object.keys(st.jobs).filter((k) => st.jobs[k] === 1).map((k) => [HAUNTS[k].x, HAUNTS[k].z]);
  const ledger = () => [...Object.keys(st.jobs).filter((k) => st.jobs[k] === 1).map((k) => ['Contract', HAUNTS[k].job]), ['Treasure', `${Object.keys(st.open).length} of ${wilds.chests.length} chests, ${Object.keys(st.lit).length} of ${wilds.fires.length} rest fires`], ...(st.renown ? [['The guild lists you as', `${rank()}, renown ${st.renown}`]] : []), ['Travel', 'Click a lit fire on the map to go there.']];
  const wake = () => { const f = wilds.fires.find((q) => q.id === st.rest); return f && { x: f.x + 1.6, z: f.z + 1.2, name: f.name }; };
  apply(); return { st, offer, update, curtain, dim, keep, load, open, close, travel, light, rest, wake, fires, errands, ledger, rank, haunts: HAUNTS, get open_() { return !!shown; } };
}
