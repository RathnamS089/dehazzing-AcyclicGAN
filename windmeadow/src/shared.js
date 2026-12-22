// Uniforms and GLSL shared by every material: wind, light, shadow, sky colour and haze.
import * as THREE from 'three';
import { SIZE } from './world.js';

const v3 = () => ({ value: new THREE.Vector3() }), f = (v = 0) => ({ value: v });
export const U = {
  uHeight: f(null), uMask: f(null), uLand: f(null), uSway: f(null), uMeadow: f(null), uAir: f(null), uTrample: f(null), uSwayC: { value: new THREE.Vector2() }, uTrampleC: { value: new THREE.Vector2() }, uNoise: f(null), uShadow: f(null), uShadowMat: { value: new THREE.Matrix4() }, uShadowN: f(null), uShadowNMat: { value: new THREE.Matrix4() },
  uTime: f(), uWind: f(1), uWindPhase: f(), uCloudPhase: f(), uWindDir: { value: new THREE.Vector2(0.86, 0.51).normalize() },
  uLightDir: v3(), uLightCol: v3(), uAmbSky: v3(), uAmbGround: v3(), uZenith: v3(), uHorizon: v3(), uGlow: v3(), uSunDir: v3(), uMoonDir: v3(),
  uCloudLit: v3(), uCloudDark: v3(), uNight: f(), uHaze: f(0.00058), uFar: v3(), uMood: f(), uStorm: f(), uFog: f(), uCover: f(), uRain: f(), uWet: f(), uBolt: f(), uMist: f(), uExposure: f(1), uDensity: f(1), uCastle: { value: new THREE.Vector4() },
};

export const COMMON = /* glsl */`
precision highp float;
precision highp sampler2D;
precision highp sampler2DShadow;
uniform sampler2D uHeight, uMask, uLand, uNoise, uSway, uTrample, uMeadow, uAir;
uniform sampler2DShadow uShadow, uShadowN;
uniform mat4 uShadowMat, uShadowNMat;
uniform float uStorm, uFog, uCover, uRain, uWet, uBolt, uTime, uWind, uWindPhase, uCloudPhase, uNight, uHaze, uMist, uExposure, uDensity, uMood;
uniform vec2 uWindDir, uSwayC, uTrampleC;
uniform vec4 uCastle; // the turtle overhead: where, which way, whether
uniform vec3 uLightDir, uLightCol, uAmbSky, uAmbGround, uZenith, uHorizon, uGlow, uFar, uSunDir, uMoonDir, uCloudLit, uCloudDark;
#define sat(x) clamp(x, 0., 1.)
const float WORLD = ${SIZE.toFixed(1)};
vec2 worldUV(vec2 p) { return p / WORLD + .5; }
vec4 hash42(vec2 p) { vec4 q = fract(p.xyxy * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }

// Gust strength. Fronts have a sharp leading edge and a long tail; each has its own width and strength.
// They bend around the terrain, arrive early on ridges and die in hollows. figure.js has a CPU twin.
float gustAt(vec2 p) {
  vec2 q = vec2(dot(p, uWindDir), dot(p, vec2(-uWindDir.y, uWindDir.x)));
  float ex = textureLod(uLand, worldUV(p), 0.).r;
  float warp = textureLod(uNoise, p / 430., 0.).r * 80. + textureLod(uNoise, vec2(q.y / 310., uWindPhase / 2600.), 0.).r * 70.;
  float s = (q.x + warp - uWindPhase + ex * 26.) / 118., c = floor(s), f = s - c;
  float amp = smoothstep(.34, .72, textureLod(uNoise, vec2(c * .377 + .11, q.y / 360. + c * .619), 0.).g);
  float front = smoothstep(1., .90, f) * exp((f - 1.) * 3.1) * amp;
  // Two layers drifting at different speeds: cat's-paws form and dissolve instead of sliding.
  float paws = textureLod(uNoise, vec2((q.x - uWindPhase * 1.22) / 71., q.y / 128.) + .37, 0.).r * textureLod(uNoise, vec2((q.x - uWindPhase * .66) / 43., (q.y + uWindPhase * .09) / 83.) + .71, 0.).r;
  return (front * 1.05 + smoothstep(.14, .52, paws) * .42) * mix(.30, 1.42, ex);
}
// Where the bend of the grass settles in a steady wind; sim.js adds inertia.
vec2 windTarget(vec2 p) {
  float g = gustAt(p), sp = uWind * (.13 + 1.02 * g);
  float veer = (textureLod(uNoise, p / 190. + uWindPhase * vec2(-.0016, .0009), 0.).r - .5) * 1.5;
  float eddy = textureLod(uNoise, p / 23. - uWindDir * uWindPhase / 31., 0.).a - .5;
  float a = veer + eddy * .5, th = 1.32 * (1. - exp(-sp * (1. + eddy * .7)));
  vec2 d = uWindDir * cos(a) + vec2(-uWindDir.y, uWindDir.x) * sin(a);
  return d * th;
}
float cloudAt(vec2 p) {
  p += uWindDir * -uCloudPhase;
  float n = textureLod(uNoise, p / 2600., 0.).b * .64 + textureLod(uNoise, p / 830. + .21, 0.).b * .27 + textureLod(uNoise, p / 260., 0.).b * .09;
  return smoothstep(.47 - .20 * uCover, .63 - .14 * uCover, n + (textureLod(uNoise, p / 97., 0.).a - .5) * .07 * uCover);
}
const float AIR = 1280.;
float castleShade(vec3 w) {
  vec2 p = w.xz + uLightDir.xz / max(uLightDir.y, .22) * (236. - w.y) - uCastle.xy; if (uCastle.w < .5 || dot(p, p) > 62500.) return 1.;
  vec2 f = vec2(-sin(uCastle.z), cos(uCastle.z)), q = vec2(dot(p, f), dot(p, vec2(-f.y, f.x))); float d = length(q / vec2(138., 98.)), legs = min(length((abs(q) - vec2(92., 96.)) / vec2(44., 20.)), length((q - vec2(165., 0.)) / vec2(34., 20.)));
  return 1. - .62 * max(smoothstep(1.06, .86, d), smoothstep(1.2, .8, legs));
}
float cloudShadeRaw(vec3 w) { return (1. - .76 * cloudAt(w.xz + uLightDir.xz / max(uLightDir.y, .28) * (520. - w.y))) * castleShade(w); }
// Cloud shadow (r) and gust (g) near the camera are drawn once per frame by sim.js.
vec2 airAt(vec3 w) { vec2 q = (w.xz - uSwayC) / AIR; if (max(abs(q.x), abs(q.y)) > .49) return vec2(cloudShadeRaw(w), gustAt(w.xz)); return textureLod(uAir, q + .5, 0.).rg; }
float cloudShade(vec3 w) { vec2 q = (w.xz - uSwayC) / AIR; if (max(abs(q.x), abs(q.y)) > .49) return cloudShadeRaw(w); return textureLod(uAir, q + .5, 0.).r; }
float gustNear(vec2 p) { vec2 q = (p - uSwayC) / AIR; if (max(abs(q.x), abs(q.y)) > .49) return gustAt(p); return textureLod(uAir, q + .5, 0.).g; }

// People beside the player have their own fine map; everything else shares the wide one.
float shadowPeople(vec3 w) {
  vec3 s = (uShadowNMat * vec4(w, 1.)).xyz; vec2 e = abs(s.xy - .5); if (max(e.x, e.y) > .49 || s.z > 1.) return 1.;
  float r = 0.; const float o = 1.7 / 1024.; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) r += texture(uShadowN, s + vec3(float(i) * o, float(j) * o, 0.)) * (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.); return r / 16.;
}
float shadowAt(vec3 w) {
  vec3 s = (uShadowMat * vec4(w, 1.)).xyz;
  vec2 e = abs(s.xy - .5);
  float fade = smoothstep(.5, .42, max(e.x, e.y)), near = shadowPeople(w);
  if (fade <= 0. || s.z > 1.) return near;
  float r = 0.; const float o = 1.1 / 2048.;
  r += texture(uShadow, s + vec3(-o, -o, 0.)); r += texture(uShadow, s + vec3(o, -o, 0.));
  r += texture(uShadow, s + vec3(-o, o, 0.)); r += texture(uShadow, s + vec3(o, o, 0.));
  return min(near, mix(1., r * .25, fade));
}

vec3 skyGrad(vec3 d) {
  float h = max(d.y, 0.), s = dot(d, uSunDir), low = 1. - smoothstep(.05, .55, uSunDir.y), away = sat(.5 - .5 * s);
  // At a low sun the far side of the sky stays cool while the near side burns.
  vec3 hz = mix(uHorizon, mix(uHorizon, uZenith, .55) + vec3(.03, .015, .05), away * low * .85);
  vec3 c = mix(hz, uZenith, 1. - exp(-h * 3.0)); s = max(s, 0.);
  return c + uGlow * (pow(s, 7.) * .20 * exp(-h * 2.) + pow(s, 48.) * .40);
}
// Shafts and shade hanging in the air under broken cloud.
float beams(vec3 dir, float d) {
  float s = 0., j = fract(52.98 * fract(dot(FRAG_XY.xy, vec2(.0671, .00584)))); for (int i = 0; i < 3; i++) { vec3 q = cameraPosition + dir * min(d, 1900.) * (.08 + (float(i) + j) * .30); s += 1. - cloudAt(q.xz + uLightDir.xz / max(uLightDir.y, .28) * (520. - q.y)); }
  float t = pow(sat(dot(dir, uLightDir)), 3.); return mix(1., .58 + s * (.20 + .36 * t), smoothstep(160., 620., d) * (1. - uNight * .7));
}
// The air between here and w: rgb its colour, a how much of it there is. Mist pools low and drifts in banks; beyond it
// each fold of land is cooler and paler, until the last ones take the colour of the sky behind them.
vec4 airOf(vec3 w) {
  vec3 v = w - cameraPosition; float d = length(v); vec3 dir = v / d;
  float a = max(cameraPosition.y, 0.), b = max(w.y, 0.), k = 1. / 21., layer = abs(b - a) < .5 ? exp(-a * k) : (exp(-min(a, b) * k) - exp(-max(a, b) * k)) / (abs(b - a) * k);
  float bank = textureLod(uNoise, w.xz / 640. - uWindDir * uWindPhase / 2600., 0.).r * .7 + textureLod(uNoise, w.xz / 190. - uWindDir * uWindPhase / 900., 0.).r * .3;
  float low = d * layer * smoothstep(.12, .85, bank) * (.0007 + .0046 * uMist + .0125 * uFog) * smoothstep(10., 160., d), far = pow(d * uHaze, 1.12) * (1. + .7 * uFog + .55 * uStorm);
  float f = 1. - exp(-far - low), toSun = sat(dot(dir, uSunDir));
  vec3 hor = skyGrad(normalize(vec3(dir.x, abs(dir.y) * .25 + .02, dir.z)));
  vec3 air = mix(uFar, hor, sat(smoothstep(.45, 1., f) + low / (low + far + .001) * (.22 + .5 * toSun * toSun))) + uGlow * pow(toSun, 8.) * .10;
  return vec4(air, min(f, .985));
}
vec3 haze(vec3 c, vec3 w) { vec4 a = airOf(w); float d = distance(w, cameraPosition); if (d > 160.) a.rgb *= beams((w - cameraPosition) / d, d); return mix(c, a.rgb, a.a); }
// Light leaves here open-ended; post.js develops the picture.
vec3 finish(vec3 c) { return min(max(c, 0.) * uExposure, 9.); }

// Shading gathers into three soft steps, as a brush would lay it.
float band(float x) { float q = sat(x) * 3., f = floor(q); return mix(x, (f + smoothstep(.25, .75, q - f)) / 3., .55); }
// Drawn people: soft pastel paint, two clean tones with a tinted shade, and the edge of the shade warmed a little.
vec3 pastel(vec3 c) { float l = dot(c, vec3(.3, .6, .1)); return (mix(vec3(l) * vec3(1.03, 1., .98), c, .92) + vec3(.020, .018, .022)) / (1. + .62 * l); }
vec3 cel(vec3 c, vec3 n, float thrown, float cloud, float soft, vec3 edge, float occ) {
  float nl = dot(n, uLightDir), l = smoothstep(0., soft, nl - .05) * smoothstep(.12, .80, thrown), e = l * (1. - l) * 4., core = smoothstep(-.20, -.62, nl), o = smoothstep(.16, .60, occ), skin = step(1.15, edge.r);
  float y = dot(c, vec3(.3, .6, .1)); vec3 rich = mix(c, c * c / max(y, .02), .22), amb = mix(uAmbGround, uAmbSky, .66 + .18 * n.y), sun = uLightCol * cloud;
  vec3 lit = c * (amb * .90 + sun * .56) * mix(.92, 1.10, smoothstep(.1, 1., nl)) * mix(vec3(1.), mix(vec3(.80, .76, .90), vec3(.94, .74, .70), skin), o * .75);
  vec3 dark = rich * mix(vec3(.88, .82, 1.04), vec3(1.00, .80, .80), skin) * (amb + sun * .13) * mix(1., .80, core) * mix(1., .58, o);
  dark += rich * uAmbGround * sat(-n.y + .1) * .22; // light coming back up off the ground
  return mix(dark, lit, l) * mix(vec3(1.), edge, e * .55);
}
vec3 ink(vec3 c, vec3 w) { return mix(c * .10, vec3(.020, .012, .016), .55) * (uAmbSky + uAmbGround * .5 + uLightCol * .22); }
vec3 rimLight(vec3 n, vec3 V, float sh, float k) { float f = pow(1. - sat(dot(n, V)), 3.), b = sat(dot(-V, uLightDir) * .6 + .4); return (uLightCol * sh * b * b * 1.15 + uAmbSky * .22) * f * k; }

#define GRASS_ROOT vec3(.62, .62, .52)
// One palette for blades and for the ground beneath, so distance never changes the field's colour.
// Low light drains colour, as eyes do at dusk.
vec3 duskTone(vec3 c) { float d = 1. - smoothstep(.10, .42, uSunDir.y); return mix(c, vec3(dot(c, vec3(.3, .6, .1))) * vec3(.95, 1., 1.05), .26 * d); }
void grassPalette(vec2 p, float tall, out vec3 root, out vec3 tip, out float dry) {
  float a = textureLod(uNoise, p / 370., 0.).r, b = textureLod(uNoise, p / 96. + .43, 0.).r, f = textureLod(uNoise, p / 31. + .17, 0.).a;
  dry = sat(smoothstep(.32, .74, textureLod(uLand, worldUV(p), 0.).g * .35 + b * .65) * .85 + tall * .16 + (f - .5) * .55);
  vec3 deep = vec3(.082, .118, .044), leaf = vec3(.128, .158, .054), fresh = vec3(.190, .206, .070), hay = vec3(.345, .278, .126);
  tip = mix(deep, leaf, smoothstep(.22, .5, a + (f - .5) * .3)); tip = mix(tip, fresh, smoothstep(.48, .75, a) * .8); tip = mix(tip, hay, dry * .76);
  vec4 ld = textureLod(uLand, worldUV(p), 0.); // heath on the moor, moss and shade under trees, rushes in the fen
  vec3 heath = mix(vec3(.150, .128, .062), mix(vec3(.170, .082, .098), vec3(.120, .130, .052), smoothstep(.35, .65, b)), smoothstep(.38, .62, f * .5 + a * .5)); tip = mix(tip, heath, ld.b * .85); tip = mix(tip, vec3(.062, .098, .030), ld.a * .8);
  root = tip * GRASS_ROOT;
}
// The same, read from a map baked at start: rgb tip colour, a cover.
vec4 meadowAt(vec2 p) { return textureLod(uMeadow, worldUV(p), 0.); }
// Sparse and bare ground, shared by the blades and the soil showing between them.
float coverAt(vec2 p) {
  float n = textureLod(uNoise, p / 14. + .29, 0.).a * .6 + textureLod(uNoise, p / 67. + .53, 0.).r * .4, dry = textureLod(uLand, worldUV(p), 0.).g;
  return smoothstep(.20 + .10 * dry, .36 + .10 * dry, n);
}
// Direct light reaching a point some way below the top of the sward: at a low sun only the tips are lit.
float swardLight(float below) { return mix(.30, 1., exp(-below * .95 / max(uLightDir.y, .20))); }
`.replaceAll('gl_FragCoord', 'FRAG_XY');

// FRAG_XY only exists in fragment shaders.
export const VERT = '#define FRAG_XY vec4(0.)\n' + COMMON;
export const FRAG = '#define FRAG_XY gl_FragCoord\n' + COMMON;

export function material(vertexShader, fragmentShader, extra = {}) {
  const { uniforms = {}, ...rest } = extra;
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader: VERT + vertexShader, fragmentShader: FRAG + fragmentShader, ...rest });
}
