// The main LED screen: a doorway shape (flat bottom, semicircle top) with two green neon outlines.
import * as THREE from 'three';
import { NeonLine, type NeonKit } from './neon';

/** Points around the arch (up one side, over the top, down the other), `grow` metres outside its edge. */
function edge(w: number, h: number, grow: number, arc = 32, side = 3) {
  const r = w / 2 + grow;
  const straightTop = h - w / 2;
  const pts: [number, number][] = [];
  for (let i = 0; i <= side; i++) pts.push([-r, (straightTop * i) / side]);
  for (let i = 1; i < arc; i++) {
    const a = Math.PI - (Math.PI * i) / arc;
    pts.push([Math.cos(a) * r, straightTop + Math.sin(a) * r]);
  }
  for (let i = side; i >= 0; i--) pts.push([r, (straightTop * i) / side]);
  return pts;
}

/**
 * ArchScreen: the screen surface, bottom-centre at the origin, UV-mapped so a w:h texture fills it exactly.
 * The arch is convex, so it is a simple fan of triangles from the middle of its bottom edge.
 */
export function ArchScreen(w: number, h: number) {
  const rim = edge(w, h, 0, 40, 4);
  const pos: number[] = [0, 0, 0];
  const uv: number[] = [0.5, 0];
  for (const [x, y] of rim) {
    pos.push(x, y, 0);
    uv.push((x + w / 2) / w, y / h);
  }
  const index: number[] = [];
  for (let i = 1; i < rim.length; i++) index.push(0, i + 1, i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}

/** The arch screen's two green neon outlines, `gap` apart. */
export function ArchOutlines(kit: NeonKit, w: number, h: number, gap: number, color: string, at: (x: number, y: number) => THREE.Vector3) {
  for (const grow of [0.12, 0.12 + gap]) NeonLine(kit, edge(w, h, grow).map(([x, y]) => at(x, y)), color, 0.085);
}
