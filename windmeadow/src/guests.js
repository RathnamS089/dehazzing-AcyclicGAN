// People who came with somebody else's sculpture on: three who stand about in the country, and one who is on no map.
import * as THREE from 'three';
import { U } from './shared.js';
import { GLADE, PLACES } from './world.js';
import { model, loadModel, looseProp } from './model.js';
import { Figure } from './figure.js';

// A sculpture with no skeleton: it can only breathe, sway, and turn on the spot.
class Stander {
  constructor(def, scene) { this.def = def; this.d = { scale: 1 }; this.height = def.tall; this.at = new THREE.Vector3(); this.group = looseProp(model(def.model.id).parts); this.group.traverse((o) => { if (o.isMesh) o.userData.person = this.at; }); scene.add(this.group); }
  show(on) { this.group.visible = on; } settle() {}
  pose(dt, pos, yaw) { const t = U.uTime.value, g = this.group, h = this.def.hover || 0, b = Math.sin(t * 1.45); this.at.copy(pos); g.position.set(pos.x, pos.y + h * (1 + 0.35 * Math.sin(t * 0.9)), pos.z); g.rotation.set(0.006 * Math.sin(t * 0.7), yaw, 0.007 * Math.sin(t * 0.53)); g.scale.set(1 + 0.003 * b, 1 + 0.003 * b, 1 + 0.005 * b); }
}

// Not in the list of characters until he has been found. His model is not part of the repository; without it he is simply not at home.
export const DOOM = {
  id: 'doom', hidden: true, name: 'Doctor Doom', role: 'Uninvited', feel: 'You found him. Green lightning, iron manners, no patience', own: true, hideWings: true, armour: 0.45, spell: '#4dff7a', might: 1.6,
  moves: { light1: { dur: 0.52, dmg: 1.5, reach: 2.6 }, light2: { dur: 0.52, dmg: 1.5, reach: 2.6 }, heavy: { dur: 0.95, dmg: 4.2, step: 0.4, cost: 28 } }, move: { walk: 2.9, run: 7.4, jump: 9.4, accel: 9, glide: 13, sink: 1.2, steer: 1.6, climb: 1.3, wade: 0.6 },
  model: { id: 'doom', credit: ['“D.r Doom” uploaded by Professor_E12', 'https://sketchfab.com/3d-models/dr-doom-d46e4ae84a7e4db6b8e038d20ae274ed'], kinds: { eyes: { tint: '#ffe9c0' }, acc: { bump: 0.8 } }, props: {} }, dims: { scale: 0.97, stride: 0.96, pitch: 0.4, armOut: 0.12 }, dress() {}, props: {},
};

const LAKE = PLACES.averley;
const GUESTS = [
  { ...DOOM, at: [GLADE.x, GLADE.z], facing: 0.5, act: 'arms', grave: true, roam: 0, lines: ['Four towns, and not one of them has a throne. I have looked.', 'You walked through a mile of wet pines to stand in front of me. That is the first sensible thing anyone here has done.', 'The wind in this country bows to everyone. Doom finds that untidy.', 'I am not lost. The map is.'], night: 'They tell the children it is marsh-light. Good. Let them keep one comfort.' },
  { id: 'lady', name: 'Elysavra', role: 'last lady of Averley', still: true, tall: 1.98, model: { id: 'lady', kinds: { material: { bump: 0.9, rough: 1.1 } } }, at: [LAKE.x - 74, LAKE.z + 6], look: [LAKE.x, LAKE.z], roam: 0, lines: ['My window was the third tower, second from the top. The perch have it now.', 'They asked me to leave with the rest. I said I would wait for it to go down. One must finish what one says.', 'Isaura has my mother’s sword and none of her patience. Be kind to her.', 'When the wind drops you can hear a bell under there. I think it is only being polite.'], night: 'On still nights the windows light, down there. I do not mention it to the others.' },
  { id: 'keeper', name: 'The keeper', role: 'of the Lanternless Tower', still: true, turns: true, hover: 0.05, tall: 1.98, model: { id: 'keeper', kinds: Object.fromEntries(['lambert2', 'lambert3', 'lambert4', 'lambert5', 'lambert7'].map((k) => [k, { tint: '#d6dcff', rough: 1.3 }])) }, at: [-196, 34], facing: 1.2, roam: 0, lines: ['I kept a light for forty years. One night I looked into it, and it looked back. So we both left.', 'You want to see my face. So did I. It is not in here.', 'Someone should put a spark in that tower. Not me. It knows me.', 'The harp hums my old name on the low string.'], night: 'Better. In the dark, everyone wears one of these.' },
];
export function inviteGuests(scene, folk) {
  for (const g of GUESTS) loadModel(g.model.id, g.model.kinds).then(() => folk.join({ ...g, facing: g.look ? Math.atan2(g.look[0] - g.at[0], g.look[1] - g.at[1]) : g.facing }, (d) => (d.still ? new Stander(d, scene) : new Figure(d, scene))), () => {});
}
