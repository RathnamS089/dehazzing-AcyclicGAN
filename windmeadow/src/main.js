import * as THREE from 'three';
import { U } from './shared.js';
import { build, bakeLand, textures, heightAt, HARPS, SIZE } from './world.js';
import { createTerrain, createWater, createSky, setTimeOfDay } from './ground.js';
import { createGrass } from './grass.js';
import { createWoods } from './woods.js';
import { createTowns } from './towns.js';
import { createFar, createShafts } from './vista.js';
import { createSim } from './sim.js';
import { createPost, setGrade } from './post.js';
import { createProps, createDrift, casters } from './props.js';
import { Player } from './player.js';
import { createFolk } from './folk.js';
import { createWeather } from './weather.js';
import { PLAYABLE } from './cast.js';
import { model, loadModel } from './model.js';
import { createLife } from './life.js';
import { createFoes } from './foes.js';
import { createSpells } from './spell.js';
import { createJourney } from './journey.js';
import { inside } from './collide.js';
import { audio } from './audio.js';

const $ = (id) => document.getElementById(id), query = new URLSearchParams(location.search);
const settings = { quality: query.get('quality') || 'high', wind: 1, density: 1, hour: Number(query.get('hour') ?? 7.1), cycle: query.get('hour') === null };
const DAY_SECONDS = 600; // one full day while the cycle runs

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false;
  build(); bakeLand();
  const tex = textures(!!renderer.extensions.get('OES_texture_float_linear'));
  U.uHeight.value = tex.height; U.uMask.value = tex.mask; U.uLand.value = tex.land; U.uNoise.value = tex.noise;

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(56, 1, 0.15, 9000);
  const sim = createSim(renderer), terrain = createTerrain(), grass = createGrass(), props = createProps(), towns = createTowns(scene), woods = createWoods(), drift = createDrift(), player = new Player(scene, -141, 60);
  const weather = createWeather(scene), post = createPost(renderer);
  const speech = { box: $('speech'), name: $('who'), role: $('role'), line: $('line') }, life = createLife(scene, towns), folk = createFolk(scene, speech, life), foes = createFoes(scene, player, weather); player.foes = foes; const spells = (player.spells = createSpells(scene, player, foes));
  const journey = createJourney({ scene, player, towns, foes, folk, life, weather, settings }); folk.hooks.say = journey.say; weather.state.thunder = () => audio.play('thunder');
  scene.add(terrain.group, grass.group, props, woods.group, createWater(), createSky(), drift, createFar(), createShafts());

  // Two sun shadow maps: a wide one for the land and buildings, and a fine one for people beside the player.
  const shadowMap = (n, ext, uTex, uMat) => { const cam = new THREE.OrthographicCamera(-ext, ext, ext, -ext, 1, 420), rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true }); rt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); rt.depthTexture.compareFunction = THREE.LessEqualCompare; rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter; uTex.value = rt.depthTexture; return { n, ext, cam, rt, uMat }; };
  const wide = shadowMap(2048, 62, U.uShadow, U.uShadowMat), fine = shadowMap(1024, 4.5, U.uShadowN, U.uShadowNMat); wide.cam.layers.set(1); fine.cam.layers.set(2);
  const focus = new THREE.Vector3(), q = new THREE.Vector3();
  function aim(m, at, slack) {
    const sun = m.cam; sun.position.copy(U.uLightDir.value).multiplyScalar(210); sun.up.set(0, 1, 0); sun.lookAt(0, 0, 0); sun.updateMatrixWorld();
    const inv = q.copy(at).applyMatrix4(sun.matrixWorldInverse), t = 2 * m.ext / m.n; inv.x = Math.round(inv.x / t) * t; inv.y = Math.round(inv.y / t) * t; inv.z = 0;
    sun.position.copy(inv.applyMatrix4(sun.matrixWorld)); // keep the focus about 210 m from the light camera
    const along = at.clone().sub(sun.position).dot(U.uLightDir.value); sun.position.addScaledVector(U.uLightDir.value, along + 210); sun.updateMatrixWorld();
    m.uMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, slack, 0, 0, 0, 1).multiply(sun.projectionMatrix).multiply(sun.matrixWorldInverse);
    renderer.setRenderTarget(m.rt); renderer.clear(); renderer.render(scene, sun);
  }
  let tock = 0; function renderShadow() {
    camera.getWorldDirection(q); q.y = 0; q.normalize(); focus.copy(player.pos).addScaledVector(q, 34); const eye = q.copy(player.pos); if (freeCam.on) eye.copy(freeCam.at || player.pos); eye.y += 1; const near = eye.clone();
    // People close by leave the wide map for the fine one.
    for (const m of casters) { if (!m.visible) continue; m.material = m.userData.mat.userData.depth; if (m.userData.person) { const p = m.userData.person, c = p.isVector3 ? p : m.position, on = Math.hypot(c.x - near.x, c.z - near.z) < 4.2; m.layers.set(0); m.layers.enable(on ? 2 : 1); } }
    if (settings.quality !== 'low' || !(++tock & 1)) aim(wide, focus, .4985); aim(fine, near, .49996); renderer.setRenderTarget(null);
    for (const m of casters) m.material = m.userData.mat;
  }

  // Input
  const keys = new Set(), input = { x: 0, y: 0, run: false, jump: false, jumpHit: false, lightHit: false, heavyHit: false, dodgeHit: false, block: false }, cam = { yaw: -2.32, pitch: 0.13, dist: 6.4, d: 6.4, idle: 9, at: player.pos.clone() };
  const typing = (e) => e.target.matches?.('input,button,select');
  addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey) return; if (typing(e) && (e.code === 'Space' || e.code.startsWith('Arrow'))) return; if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) input.jumpHit = true; } if (!e.repeat) { if (e.code === 'KeyH') document.body.classList.toggle('clean'); else if (e.code === 'KeyF') journey.use(); else if (e.code === 'KeyM' || (e.code === 'Escape' && journey.open)) journey.toggle(); else if (e.code === 'KeyR') life.call(player.pos); else if (e.code === 'KeyJ') input.lightHit = true; else if (e.code === 'KeyK') input.heavyHit = true; else if (e.code === 'KeyC') input.dodgeHit = true; } keys.add(e.code); });
  addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space') input.jumpHit = false; }); addEventListener('blur', () => keys.clear());
  const el = renderer.domElement; let drag = null, press = null;
  el.addEventListener('pointerdown', (e) => { document.activeElement?.blur?.(); drag = [e.clientX, e.clientY]; press = { x: e.clientX, y: e.clientY, t: performance.now(), b: e.button }; el.setPointerCapture(e.pointerId); }); el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerup', (e) => { if (press && performance.now() - press.t < 260 && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7) input[press.b === 2 ? 'heavyHit' : 'lightHit'] = true; press = null; });
  el.addEventListener('pointermove', (e) => { if (!drag) return; cam.yaw -= (e.clientX - drag[0]) * 0.0048; cam.pitch = Math.max(-0.42, Math.min(1.2, cam.pitch + (e.clientY - drag[1]) * 0.0036)); drag = [e.clientX, e.clientY]; cam.idle = 0; });
  for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, () => { drag = null; });
  el.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = Math.max(3, Math.min(17, cam.dist * Math.exp(e.deltaY * 0.0011))); }, { passive: false });

  // Settings panel
  const clock = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`;
  const bind = (id, get, set, show) => { const i = $(id), o = $(id + '-out'); const paint = () => { i.value = get(); o.textContent = show(get()); }; i.addEventListener('input', () => { set(Number(i.value)); o.textContent = show(get()); }); paint(); return paint; };
  bind('wind', () => settings.wind, (v) => { settings.wind = v; }, (v) => (v < 0.15 ? 'Still' : v < 0.7 ? 'Breeze' : v < 1.35 ? 'Fresh' : v < 1.8 ? 'Strong' : 'Gale'));
  bind('density', () => settings.density, (v) => { settings.density = v; U.uDensity.value = v; grass.setDensity(v); }, (v) => `${Math.round(v * 100)}%`);
  const paintHour = bind('hour', () => settings.hour, (v) => { settings.hour = v; settings.cycle = false; $('cycle').checked = false; }, clock);
  $('cycle').checked = settings.cycle; $('cycle').addEventListener('change', (e) => { settings.cycle = e.target.checked; });
  $('toggle').addEventListener('click', () => { const open = $('panel').classList.toggle('open'); $('toggle').setAttribute('aria-expanded', open); });

  // Character choice
  const picks = PLAYABLE.map((c, i) => { const l = document.createElement('label'), r = document.createElement('input'), n = document.createElement('span'); r.type = 'radio'; r.name = 'who'; n.textContent = `${(i + 1) % 10}  ${c.name}, ${c.role.toLowerCase()}`; l.append(r, n); $('cast').append(l); r.addEventListener('change', () => choose(i)); return r; });
  let wanted = -1; const fetchModel = (c) => loadModel(c.model.id, c.model.kinds);
  const choose = (i) => { wanted = i; const c = PLAYABLE[i]; if (c.model && !model(c.model.id)) { $('feel').textContent = `${c.name} is on the way`; fetchModel(c).then(() => wanted === i && choose(i), () => { $('feel').textContent = `${c.name} could not be loaded`; picks[player.index].checked = true; }); return; } player.choose(i); picks[i].checked = true; $('feel').textContent = c.feel; const m = c.model?.credit, el = $('credit'); el.textContent = ''; if (m) { const link = (t, href) => { const n = document.createElement('a'); n.textContent = t; n.href = href; n.target = '_blank'; n.rel = 'noopener'; return n; }; el.append('Model: ', link(m[0], m[1]), `, adapted, `, link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')); } };
  addEventListener('keydown', (e) => { const i = e.metaKey || e.ctrlKey || e.altKey ? -1 : (e.code === 'Digit0' ? 10 : Number(/^Digit(\d)$/.exec(e.code)?.[1])) - 1; if (PLAYABLE[i]) choose(i); });
  choose(Math.max(0, PLAYABLE.findIndex((c) => c.id === query.get('as'))));

  setTimeout(() => { for (const c of PLAYABLE) if (c.model) fetchModel(c).catch(() => {}); }, 2500);

  // Resolution steps down if the GPU cannot keep up, and back up when there is room.
  const caps = { low: 0.85, medium: 1.15, high: 1.35, ultra: 2 }; let maxRatio = Math.min(devicePixelRatio, caps[settings.quality]), ratio = maxRatio, w = 0, h = 0, slow = 0, fast = 0;
  const resize = () => { w = innerWidth; h = innerHeight; if (!w || !h) return; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); post.state.level = settings.quality; post.resize(renderer.domElement.width, renderer.domElement.height); camera.aspect = w / h; camera.updateProjectionMatrix(); drift.material.uniforms.uPx.value = h * ratio / Math.tan(camera.fov * Math.PI / 360) * 0.5; };
  addEventListener('resize', resize); resize();

  $('quality').value = settings.quality; $('quality').addEventListener('change', (e) => { settings.quality = e.target.value; maxRatio = ratio = Math.min(devicePixelRatio, caps[settings.quality]); $('density').value = { low: 0.55, medium: 0.8, high: 1, ultra: 1.3 }[settings.quality]; $('density').dispatchEvent(new Event('input')); slow = fast = 0; resize(); });
  $('sky').addEventListener('change', (e) => { weather.state.choice = e.target.value; }); $('sound').addEventListener('change', (e) => audio.set(e.target.checked)); $('again').addEventListener('click', () => { journey.again(); $('again').blur(); }); $('closemap').addEventListener('click', () => journey.toggle(false));
  const kept = query.has('fresh') || query.has('hour') ? null : journey.restore(); if (kept) { if (kept.at) player.teleport(...kept.at); if (PLAYABLE[kept.who]) choose(kept.who); cam.at.copy(player.pos); }
  scene.matrixWorldAutoUpdate = false; for (const g of [props, woods.group]) { g.updateMatrixWorld(true); g.userData.still = true; }
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), perf = { fps: 0, times: [], cpu: 0 }, freeCam = { on: false };
  let last = performance.now(), windNow = settings.wind, acc = 0, frames = 0;
  function tick(now) {
    requestAnimationFrame(tick); const raw = (now - last) / 1000; last = now; frame(raw);
  }
  function frame(raw) {
    const real = Math.min(raw, 0.05), dt = foes.hold.t > 0 ? real * 0.1 : real, t0 = performance.now(); if (!w) return; if (foes.hold.t > 0) foes.hold.t -= real * 0.9; if (journey.open) return;
    if (settings.cycle) { settings.hour = (settings.hour + dt * 24 / DAY_SECONDS) % 24; }
    const sky = weather.update(dt, player.pos, settings.hour); setTimeOfDay(settings.hour); setGrade(post.grade, settings.hour, U.uStorm.value, U.uMood.value);
    U.uTime.value += dt; windNow += (Math.min(2, settings.wind * sky.wind + journey.gust * 1.2) - windNow) * (1 - Math.exp(-dt * 1.5)); U.uWind.value = windNow; U.uWindPhase.value += dt * (3.5 + 9.5 * windNow); U.uCloudPhase.value += dt * (3 + 9 * windNow);

    const k = (...c) => (c.some((x) => keys.has(x)) ? 1 : 0);
    input.x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'); input.y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'); const l = Math.hypot(input.x, input.y); if (l > 1) { input.x /= l; input.y /= l; }
    input.run = !!k('ShiftLeft', 'ShiftRight'); input.jump = !!k('Space'); input.block = !!k('KeyL');
    const turn = k('KeyQ') - k('KeyE'); if (turn) { cam.yaw += turn * dt * 1.9; cam.idle = 0; }
    player.update(dt, input, cam.yaw);

    life.update(dt, player, camera, settings.hour, folk.talking); foes.update(dt, camera); spells.update(dt); folk.update(dt, player, camera, w, h); journey.update(dt); audio.update(player.gliding ? 1 : Math.min(1, Math.hypot(player.vel.x, player.vel.z) / 14));

    // Camera eases behind the walker, drops back at speed, and stays above the ground.
    cam.idle += dt; const sp = Math.hypot(player.vel.x, player.vel.z);
    if (cam.idle > 1.6 && sp > 1 && input.y >= 0) { let d = player.yaw + Math.PI - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 2.4) cam.yaw += d * (1 - Math.exp(-dt * (player.gliding ? 1.5 : 0.7))); }
    cam.at.x += (player.pos.x - cam.at.x) * (1 - Math.exp(-dt * 14)); cam.at.z += (player.pos.z - cam.at.z) * (1 - Math.exp(-dt * 14)); cam.at.y += (player.pos.y + player.eye - cam.at.y) * (1 - Math.exp(-dt * 8));
    if (player.target && player.armed > 0 && cam.idle > 0.5) { const T = player.target.pos, d = Math.atan2(player.pos.x - T.x, player.pos.z - T.z) - cam.yaw; cam.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 2)); }
    cam.d += (cam.dist * (1 + 0.028 * sp + (player.gliding ? 0.25 : 0) + (player.mount ? 0.15 : 0) + (player.target?.k.boss ? 0.45 : 0)) - cam.d) * (1 - Math.exp(-dt * 2.5));
    if (!freeCam.on) {
      const cp = Math.cos(cam.pitch); camera.position.set(cam.at.x + Math.sin(cam.yaw) * cp * cam.d, cam.at.y + Math.sin(cam.pitch) * cam.d, cam.at.z + Math.cos(cam.yaw) * cp * cam.d);
      const cx = Math.sin(cam.yaw) * cp, cy = Math.sin(cam.pitch), cz = Math.cos(cam.yaw) * cp; let room = cam.d; for (let k = 1; k <= 14; k++) { const q = cam.d * k / 14; if (inside(cam.at.x + cx * q, cam.at.y + cy * q, cam.at.z + cz * q, 0.25)) { room = Math.max(0.9, cam.d * (k - 1) / 14); break; } } cam.room = room < (cam.room ?? 99) ? room : cam.room + (room - cam.room) * (1 - Math.exp(-dt * 4)); camera.position.set(cam.at.x + cx * cam.room, cam.at.y + cy * cam.room, cam.at.z + cz * cam.room);
      camera.position.y = Math.max(camera.position.y, Math.max(heightAt(camera.position.x, camera.position.z), 0) + 0.75); if (player.shake > 0) { const a = player.shake * 0.12, t = U.uTime.value * 40; camera.position.x += Math.sin(t) * a; camera.position.y += Math.sin(t * 1.3 + 1) * a; }
      camera.lookAt(cam.at.x, cam.at.y + 0.25, cam.at.z);
    }
    camera.updateMatrixWorld(); pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    terrain.update(camera.position, frustum, player.pos); grass.update(camera.position, frustum); woods.update(camera.position, frustum); towns.update();
    for (const o of scene.children) if (o.visible && !o.userData.still) o.updateMatrixWorld(); // once a frame, and never for anyone out of sight
    renderer.info.reset(); sim.update(dt, camera.position, player.pos); renderShadow(); post.render(scene, camera);

    perf.cpu = perf.cpu * 0.95 + (performance.now() - t0) * 0.05; if (raw < 1) { perf.times.push(raw * 1000); if (perf.times.length > 900) perf.times.shift(); }
    if (raw > 0.3) { acc = frames = 0; return; } // tab was hidden: not a real frame time
    acc += raw; frames++;
    if (acc > 0.5) {
      perf.fps = frames / acc; $('fps').textContent = `${Math.round(perf.fps)} fps`; acc = frames = 0; if (settings.cycle) paintHour();
      slow = perf.fps < 50 ? slow + 1 : 0; fast = perf.fps > 58 ? fast + 1 : 0;
      if (slow > 3 && ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.2); slow = fast = 0; resize(); } else if (fast > 40 && ratio < maxRatio) { ratio = Math.min(maxRatio, ratio + 0.1); fast = 0; resize(); }
    }
  }
  window.thrennel = { post, life, foes, journey, audio, input, towns, weather, woods, sim, settings, player, cam, camera, freeCam, perf, renderer, grass, folk, choose, frame, U, heightAt, HARPS, SIZE, get ratio() { return ratio; } }; // for debugging from the console
  requestAnimationFrame((t) => { last = t; tick(t); document.body.classList.add('ready'); });
}
// Let the title paint before the world is generated.
requestAnimationFrame(() => setTimeout(() => { try { start(); } catch (e) { $('status').textContent = 'This world needs WebGL 2. ' + e.message; throw e; } }, 30));
