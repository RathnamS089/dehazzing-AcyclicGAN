window.T = thrennel; const P = T.player, W = 1920, H = 1080, V = P.pos.constructor, TAU = Math.PI * 2, L = T.towns.places, hy = (x, z) => T.heightAt(x, z), mix = (a, b, t) => a + (b - a) * t, ez = (t) => t * t * (3 - 2 * t);
const key = (c, d = true) => dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true })), held = new Set(), hold = (...k) => { for (const c of [...held]) if (!k.includes(c)) { key(c, false); held.delete(c); } for (const c of k) held.add(c); }, tap = (c) => { key(c); key(c, false); };
for (const e of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'pointermove', 'wheel']) window.addEventListener(e, (v) => { if (v.isTrusted) v.stopImmediatePropagation(); }, true);
const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'); let F = 0, SND = [];
const play0 = T.audio.play; T.audio.play = (n, k = 1, f) => { SND.push([F, n, +(+k).toFixed(2), f || 0]); };
const sky = (hour, kind = 'fair') => { T.settings.hour = hour; T.settings.cycle = false; T.weather.state.kind = kind; T.weather.state.choice = kind; T.weather.state.left = 1e9; T.weather.snap(); };
const frame = (dt = 1 / 60) => { for (const k of held) key(k); T.cam.idle = 0; P.health = 6; P.breath = 100; T.frame(dt); };
const warm = (n = 50) => { for (let i = 0; i < n; i++) frame(); };
const cam = (x, y, z, a, b, c, fov = 45) => { const k = T.camera; k.fov = fov; k.updateProjectionMatrix(); k.position.set(x, Math.max(y, Math.max(hy(x, z), 0) + 0.25), z); k.lookAt(a, b, c); };
const who = (i, x, z, yaw = 0) => { hold(); T.choose(i); P.fight = null; P.armed = 0; P.down = 0; P.teleport(x, z); P.yaw = yaw; P.figure.show(true); T.cam.yaw = yaw + Math.PI; T.cam.at.copy(P.pos); }; const ghost = (x, z) => { who(0, x, z); P.figure.show(false); };
// Camera on a circle around the walker, angle measured from the way they face.
const around = (a, d, up, look = 1, fov = 40, side = 0) => { const y = P.yaw + a, p = P.pos; cam(p.x + Math.sin(y) * d, p.y + up, p.z + Math.cos(y) * d, p.x + Math.sin(y + 1.57) * side, p.y + look, p.z + Math.cos(y + 1.57) * side, fov); };
const foe = (i) => T.foes.list[i], faceFoe = (o) => { P.yaw = Math.atan2(o.pos.x - P.pos.x, o.pos.z - P.pos.z); T.cam.yaw = P.yaw + Math.PI; };
window.SHOTS = {};
window.shoot = async (name, every = 1) => { const s = SHOTS[name]; hold(); T.freeCam.on = true; T.foes.list.forEach(T.foes.reset); P.shake = 0; SND = []; F = 0; s.set(); const jobs = new Set(), dir = every > 1 ? 'p' : 'f'; s.step(0, 0); warm(s.warm ?? 40); SND = []; if (s.go) s.go();
  for (F = 0; F < s.n; F++) { const t = F / (s.n - 1), r = s.rate ?? 1; for (let k = 0; k < 2; k++) { s.step(F, t); frame(r / 60); } if (F % every) continue; if (every > 1 && F === 0) { }
    s.step(F, t); cx.drawImage(T.renderer.domElement, 0, 0, W, H); const b = Uint8Array.from(atob(cv.toDataURL('image/jpeg', every > 1 ? 0.8 : 0.95).slice(23)), (c) => c.charCodeAt(0)); const j = fetch(`http://localhost:5197/${dir}/${name}_${String(F).padStart(4, '0')}.jpg`, { method: 'POST', body: b }).finally(() => jobs.delete(j)); jobs.add(j); if (jobs.size > 5) await Promise.race(jobs); }
  hold(); await Promise.all(jobs); await fetch(`http://localhost:5197/${dir}/${name}.json`, { method: 'POST', body: JSON.stringify({ n: s.n, snd: SND }) }); };
window.roll = async (names, every) => { window.rolled = []; window.rollErr = null; for (const n of names) { try { await shoot(n, every); rolled.push(n); } catch (e) { rollErr = n + ' ' + e.stack; break; } await new Promise((r) => setTimeout(r)); } rolled.push('END'); };
window.ready = async () => { window.requestAnimationFrame = () => 0; document.body.classList.add('clean'); T.renderer.domElement.style.pointerEvents = 'none'; T.choose(8); for (let i = 0; i < 40 && P.index !== 8; i++) await new Promise((r) => setTimeout(r, 250)); };
