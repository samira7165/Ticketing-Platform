// Neon: thin tubes along paths, glowing (brighter than white, not tone mapped, so Bloom picks them up). Every
// line of one colour is merged into one mesh, so the whole stage's neon is a handful of draw calls, and one
// material per colour lets the beat pulse and the band-change flash brighten them all at once.
import * as THREE from 'three';
import { LAYOUT } from './stageLayout';

export class NeonKit {
  parts = new Map<string, THREE.BufferGeometry[]>();
}

/** A neon tube through `points` (a smooth curve; straight where the points are in a line). */
export function NeonLine(kit: NeonKit, points: THREE.Vector3[], color: string, thickness = 0.07, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  const segments = Math.max(4, Math.ceil(curve.getLength() * 2.5));
  const geo = new THREE.TubeGeometry(curve, segments, thickness / 2, 5, closed);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  const list = kit.parts.get(color) ?? [];
  list.push(geo);
  kit.parts.set(color, list);
}

/** Points along a straight segment (so a straight run stays straight inside a longer curve). */
export function straight(a: THREE.Vector3, b: THREE.Vector3, n = 2) {
  return Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n));
}

export type Neon = { meshes: THREE.Mesh[]; materials: { color: string; base: THREE.Color; material: THREE.MeshBasicMaterial; glow: number }[] };

/** One mesh and one material per colour. `glow` per colour (default LAYOUT.glow.neon). */
export function buildNeon(kit: NeonKit, glow: Record<string, number> = {}): Neon {
  const meshes: THREE.Mesh[] = [];
  const materials: Neon['materials'] = [];
  for (const [color, parts] of kit.parts) {
    const geo = merge(parts);
    parts.forEach((p) => p.dispose());
    const base = new THREE.Color(color);
    const g = glow[color] ?? LAYOUT.glow.neon;
    const material = new THREE.MeshBasicMaterial({ color: base.clone().multiplyScalar(g), toneMapped: false });
    meshes.push(new THREE.Mesh(geo, material));
    materials.push({ color, base, material, glow: g });
  }
  return { meshes, materials };
}

/** Sets every neon colour's brightness: 1 = normal, above 1 for the beat and flashes. `to`: other colours to turn
 *  towards (by original colour), by `mix` 0–1. */
export function setNeonLevel(neon: Neon, level: number, to?: Record<string, THREE.Color>, mix = 0) {
  for (const m of neon.materials) {
    m.material.color.copy(m.base);
    if (to?.[m.color]) m.material.color.lerp(to[m.color], mix);
    m.material.color.multiplyScalar(m.glow * level);
  }
}

/** Merges indexed position-only geometries into one (a few lines instead of BufferGeometryUtils, for bundle size). */
function merge(parts: THREE.BufferGeometry[]) {
  let verts = 0;
  let idx = 0;
  for (const p of parts) {
    verts += p.getAttribute('position').count;
    idx += p.index!.count;
  }
  const pos = new Float32Array(verts * 3);
  const index = new Uint32Array(idx);
  let v = 0;
  let k = 0;
  for (const p of parts) {
    pos.set(p.getAttribute('position').array as Float32Array, v * 3);
    const src = p.index!.array;
    for (let i = 0; i < src.length; i++) index[k++] = src[i] + v;
    v += p.getAttribute('position').count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}
