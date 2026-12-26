// Where everything stands in the world (metres; the stage faces +z, the crowd stands between z = 9 and the barrier
// at z = -30), and the colours the lights move towards. Shared by the scene pieces and the camera. The stage itself
// is laid out in stage/stageLayout.ts; these are the few world positions other pieces need from it.
import * as THREE from 'three';
import { XP } from '@/lib/experience';
import { xp } from '../state';
import { LAYOUT, ORIGIN_Z } from '../stage/stageLayout';

const { deck, arch, roof, towers } = LAYOUT;
export const STAGE = {
  front: ORIGIN_Z, // the stage lip
  centerZ: ORIGIN_Z - deck.d / 2,
  width: deck.w,
  depth: deck.d,
  height: deck.h,
  barrierZ: -30,
  screen: { w: arch.w, h: arch.h, y: deck.h + arch.h / 2, z: ORIGIN_Z + arch.z },
  // The roof: beams hang 1.5 m below `top` (= under the front eave truss).
  truss: { x: towers.x, front: ORIGIN_Z + roof.front, back: ORIGIN_Z + roof.back, top: roof.eave - roof.tieDepth / 2 + 1.5 },
};

/** The camera's walk through the crowd: head height, weaving gently, ending at the front barrier. */
export const WALK = [
  new THREE.Vector3(0, 1.68, 10),
  new THREE.Vector3(0.9, 1.68, 1),
  new THREE.Vector3(-0.7, 1.68, -9),
  new THREE.Vector3(0.5, 1.68, -19),
  new THREE.Vector3(0, 1.68, -27.6),
];
export const walkCurve = new THREE.CatmullRomCurve3(WALK);

/** Free look orbits around this point (the middle of the stage, at screen height). */
export const ORBIT_TARGET = new THREE.Vector3(0, 5, STAGE.centerZ);

/** Seeded random numbers, so the crowd stands in the same places on every visit. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const isMobileView = () => typeof window !== 'undefined' && (Math.min(window.innerWidth, window.innerHeight) < 700 || matchMedia('(pointer: coarse)').matches);

// ── Colours ──
const white = new THREE.Color('#ffffff');
const sun = new THREE.Color('#FFD23F');
const arrival = XP.arrivalColors.map((c) => new THREE.Color(c));
const band = new THREE.Color();
/** The current band's colour (from the line-up in xp.bands). */
const bandColor = () => band.set(xp.bands[xp.band]?.color ?? '#ffffff');

/** The colour beam i should be heading towards right now. */
export function beamTarget(i: number, out: THREE.Color) {
  if (xp.phase === 'ending') return out.copy(i % 3 === 0 ? sun : white);
  if (xp.band < 0) return out.copy(arrival[i % arrival.length]);
  const c = bandColor();
  // Mostly the band's colour, with white beams in between (like a real rig keeps some open white).
  return i % 3 === 1 ? out.copy(white) : i % 3 === 2 ? out.copy(c).lerp(white, 0.35) : out.copy(c);
}

/** The colour the haze and the crowd's rim light lean towards. */
export function moodTarget(out: THREE.Color) {
  if (xp.phase === 'ending') return out.copy(sun).lerp(white, 0.4);
  if (xp.band < 0) return out.set('#8fc4ff');
  return out.copy(bandColor()).lerp(white, 0.35);
}

/** 1 right after a band comes on, fading to 0 within about a second. */
export const burst = () => Math.exp(-((performance.now() - xp.burstAt) / 1000) * 3.2);

export const damp = (current: number, target: number, lambda: number, dt: number) =>
  THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
