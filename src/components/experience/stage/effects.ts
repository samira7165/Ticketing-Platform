// Stage effects that fire on cues: pyro fountains (white-gold sparks with long trails) and CO2 smoke jets.
// Each is ONE particle system, animated entirely on the GPU: a cue only sets the start time, the length and how
// much of the system fires. Idle = nothing drawn.
import * as THREE from 'three';
import { LAYOUT } from './stageLayout';

type Rand = () => number;

export type Fountain = { origin: THREE.Vector3; direction: THREE.Vector3; spread: number; streams: number };

/**
 * PyroFountain: sparks shooting from each emitter along `direction`, in `streams` separate jets fanned across
 * `spread` radians, falling back under gravity. Drawn as short line segments (head bright, tail fading), so each
 * spark leaves a trail.
 */
export function PyroFountain(emitters: Fountain[], perEmitter: number, rand: Rand) {
  const S = LAYOUT.sparks;
  const n = emitters.length * perEmitter;
  const origin = new Float32Array(n * 2 * 3);
  const vel = new Float32Array(n * 2 * 3);
  const seed = new Float32Array(n * 2 * 4);
  const v = new THREE.Vector3();
  let k = 0;
  for (const e of emitters) {
    for (let i = 0; i < perEmitter; i++) {
      const stream = e.streams > 1 ? (Math.floor(rand() * e.streams) / (e.streams - 1) - 0.5) * e.spread : 0;
      const jitter = 0.035;
      v.copy(e.direction).applyAxisAngle(new THREE.Vector3(0, 0, 1), -stream + (rand() - 0.5) * jitter);
      v.x += (rand() - 0.5) * jitter;
      v.z += (rand() - 0.5) * jitter;
      v.normalize().multiplyScalar(S.speed[0] + rand() * (S.speed[1] - S.speed[0]));
      const spawn = rand();
      const life = S.life[0] + rand() * (S.life[1] - S.life[0]);
      const tw = rand();
      for (let end = 0; end < 2; end++) {
        origin.set([e.origin.x, e.origin.y, e.origin.z], k * 3);
        vel.set([v.x, v.y, v.z], k * 3);
        seed.set([spawn, life, end, tw], k * 4);
        k++;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(origin, 3));
  geo.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const [c0, c1] = LAYOUT.colors.spark;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uFireAt: { value: -1e4 }, uDur: { value: 1 }, uAmount: { value: 1 },
      uGravity: { value: S.gravity }, uTrail: { value: S.trail },
      uHot: { value: new THREE.Color(c0).multiplyScalar(2.4) }, uCool: { value: new THREE.Color(c1).multiplyScalar(1.6) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute vec3 aVel;
attribute vec4 aSeed;
uniform float uTime, uFireAt, uDur, uAmount, uGravity, uTrail;
varying float vA;
varying float vT;
void main() {
float age = uTime - (uFireAt + aSeed.x * uDur) - aSeed.z * uTrail;
float life = aSeed.y;
if (aSeed.x > uAmount || age <= 0.0 || age >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
float drag = 0.55;
float t = (1.0 - exp(-drag * age)) / drag;
vec3 p = position + aVel * t - vec3(0.0, 0.5 * uGravity * age * age, 0.0);
vT = age / life;
float flicker = 0.75 + 0.25 * sin(uTime * 40.0 + aSeed.w * 90.0);
vA = (1.0 - aSeed.z) * (1.0 - vT * vT) * flicker;
gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */ `uniform vec3 uHot, uCool;
varying float vA;
varying float vT;
void main() { gl_FragColor = vec4(mix(uHot, uCool, vT) * vA, 1.0); }`,
  });
  const lines = new THREE.LineSegments(geo, material);
  lines.frustumCulled = false;
  return { object: lines, material, fire: fireOn(material) };
}

/** SmokeJet: a vertical CO2 burst at each position (soft white puffs that shoot up, spread and fade). */
export function SmokeJet(positions: THREE.Vector3[], perJet: number, rand: Rand) {
  const n = positions.length * perJet;
  const pos = new Float32Array(n * 3);
  const seed = new Float32Array(n * 4);
  let k = 0;
  for (const p of positions) {
    for (let i = 0; i < perJet; i++) {
      pos.set([p.x, p.y, p.z], k * 3);
      seed.set([rand() * 0.55, 4.5 + rand() * 3, (rand() - 0.5) * 2, (rand() - 0.5) * 2], k * 4);
      k++;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFireAt: { value: -1e4 }, uDur: { value: 1 }, uAmount: { value: 1 }, uPx: { value: 900 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `attribute vec4 aSeed;
uniform float uTime, uFireAt, uPx;
varying float vA;
void main() {
float age = uTime - uFireAt - aSeed.x;
float life = 2.4;
if (age <= 0.0 || age >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
float t = age / life;
float rise = aSeed.y * (1.0 - exp(-3.2 * age));
vec3 p = position + vec3(aSeed.z * t * 1.4, rise, aSeed.w * t * 1.4);
vec4 mv = modelViewMatrix * vec4(p, 1.0);
vA = (1.0 - t) * (1.0 - t) * smoothstep(0.0, 0.08, age) * 0.13;
gl_PointSize = uPx * (0.6 + 2.0 * t) / max(-mv.z, 1.0);
gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `varying float vA;
void main() {
float d = length(gl_PointCoord - 0.5) * 2.0;
float a = (1.0 - smoothstep(0.2, 1.0, d)) * vA;
gl_FragColor = vec4(vec3(0.82, 0.84, 0.88) * a, a);
}`,
  });
  material.blending = THREE.CustomBlending;
  material.blendSrc = THREE.OneFactor;
  material.blendDst = THREE.OneMinusSrcAlphaFactor;
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  return { object: points, material, fire: fireOn(material) };
}

/** Starts a cue now: lasting `duration` seconds, firing `amount` (0..1) of the particles. */
function fireOn(material: THREE.ShaderMaterial) {
  return (time: number, duration: number, amount = 1) => {
    material.uniforms.uFireAt.value = time;
    material.uniforms.uDur.value = duration;
    material.uniforms.uAmount.value = amount;
  };
}
