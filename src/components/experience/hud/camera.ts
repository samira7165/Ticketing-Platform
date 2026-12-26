// Where the camera is, for the HUD: written by CameraProbe (inside the canvas) about 4 times a second, read by the
// festival map and the direction tags with useSyncExternalStore. The rest of the HUD never re-renders per frame.
import { useSyncExternalStore } from 'react';
import type { Zone } from './zones';

export type Cam = { x: number; z: number; fx: number; fz: number; hfov: number };

let cam: Cam = { x: 0, z: 10, fx: 0, fz: -1, hfov: 1.2 };
const subs = new Set<() => void>();

export function setCam(next: Cam) {
  cam = next;
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const get = () => cam;
export const useCam = () => useSyncExternalStore(subscribe, get, get);

/** Distance in metres and the angle from the camera's view direction (radians, + = to the right). */
export function bearing(c: Cam, z: Zone) {
  const dx = z.x - c.x;
  const dz = z.z - c.z;
  const ahead = dx * c.fx + dz * c.fz;
  const right = dx * -c.fz + dz * c.fx;
  return { dist: Math.hypot(dx, dz), angle: Math.atan2(right, ahead) };
}

/** "40 M LEFT", "12 M AHEAD"… for the zone panel's where line. */
export function whereWords(c: Cam, z: Zone) {
  const { dist, angle } = bearing(c, z);
  const a = Math.abs(angle);
  const side = a < 0.5 ? 'ahead' : a > 2.4 ? 'behind' : angle > 0 ? 'right' : 'left';
  return `${Math.round(dist / 5) * 5 || 5} m ${side}`;
}
