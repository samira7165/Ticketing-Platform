// The band's instruments, built from simple shapes: drum kit on a riser, electric guitars and a bass on stands, a
// keyboard, amps, monitors and mic stands. Each instrument is one mesh (colours are in the vertices, one shared
// material), so it can rise with the band on its own beat. Sizes in metres, each standing on y = 0 and facing +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Slot } from './layout';
import { XP } from '@/lib/experience';
import { shadowMaterial } from './standee';

// `color` scales every instrument's brightness: the stage light is strong, and pale skins and keys would glow (Bloom).
export const instrumentMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.08, color: new THREE.Color(0.17, 0.17, 0.17) });
// The same rig that lights the band (XP.lineup.group): the instruments stay darker than the people, and the blue and pink
// side light catches their edges.
instrumentMaterial.onBeforeCompile = (shader) => {
  const G = XP.lineup.group;
  shader.uniforms.uLeft = { value: new THREE.Color(G.left) };
  shader.uniforms.uRight = { value: new THREE.Color(G.right) };
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', 'uniform vec3 uLeft, uRight;\nvoid main() {')
    .replace('#include <opaque_fragment>', `float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.0);
outgoingLight += (vColor.rgb * 0.5 + 0.03) * edge * (uLeft * smoothstep(0.1, 0.9, -normal.x) + uRight * smoothstep(0.1, 0.9, normal.x));
#include <opaque_fragment>`);
};

const C = { black: '#17181d', dark: '#24262e', chrome: '#c9ced8', brass: '#e0a83a', skin: '#efe9dc', wood: '#a8713d', neck: '#c79055', cream: '#f3e8cf', red: '#c4202c', sun: '#d8731f', led: '#ff5a3c' };

/** Collects coloured parts and merges them into one geometry. */
class Kit {
  parts: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, color: string, place?: (g: THREE.BufferGeometry) => void) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    place?.(g);
    g.deleteAttribute('uv');
    const c = new THREE.Color(color);
    const n = g.getAttribute('position').count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(g);
    return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, tilt = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, (g) => g.rotateX(tilt).translate(x, y, z));
  }
  /** A cylinder standing up, its bottom at y. */
  cyl(r: number, h: number, x: number, y: number, z: number, color: string, seg = 20, tiltX = 0, tiltZ = 0) {
    return this.add(new THREE.CylinderGeometry(r, r, h, seg), color, (g) => g.rotateX(tiltX).rotateZ(tiltZ).translate(x, y + h / 2, z));
  }
  /** A thin rod from a to b. */
  rod(a: [number, number, number], b: [number, number, number], r: number, color: string) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const dir = to.clone().sub(from);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return this.add(new THREE.CylinderGeometry(r, r, dir.length(), 6), color, (g) => g.applyQuaternion(q).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
  }
  build() {
    const g = mergeGeometries(this.parts)!;
    this.parts.forEach((p) => p.dispose());
    return g;
  }
}

/** A drum standing up: shell, hoops and a pale skin. */
function drum(k: Kit, r: number, h: number, x: number, y: number, z: number, color: string, tilt = 0) {
  k.cyl(r, h, x, y, z, color, 28, tilt);
  for (const s of [0, 1]) {
    k.add(new THREE.TorusGeometry(r + 0.004, 0.011, 6, 28), C.chrome, (g) => g.rotateX(Math.PI / 2).translate(0, (s - 0.5) * h, 0).rotateX(tilt).translate(x, y + h / 2, z));
  }
  k.add(new THREE.CylinderGeometry(r - 0.008, r - 0.008, 0.006, 28), C.skin, (g) => g.translate(0, h / 2 + 0.002, 0).rotateX(tilt).translate(x, y + h / 2, z));
}

function cymbal(k: Kit, r: number, x: number, h: number, z: number, tilt = 0.22) {
  k.rod([x, 0, z], [x, h, z], 0.011, C.chrome);
  for (const a of [0, 2.1, 4.2]) k.rod([x, 0.24, z], [x + Math.cos(a) * 0.22, 0, z + Math.sin(a) * 0.22], 0.009, C.chrome);
  k.add(new THREE.CylinderGeometry(r * 0.12, r, 0.035, 32), C.brass, (g) => g.rotateX(tilt).translate(x, h, z));
}

/** Drum kit on its riser (riser height `rise`). */
function drums(color: string, rise: number) {
  const k = new Kit();
  // Bass drum, facing the crowd.
  const z = 0.45;
  k.add(new THREE.CylinderGeometry(0.31, 0.31, 0.42, 36), color, (g) => g.rotateX(Math.PI / 2).translate(0, 0.33, z));
  k.add(new THREE.CylinderGeometry(0.29, 0.29, 0.01, 36), C.skin, (g) => g.rotateX(Math.PI / 2).translate(0, 0.33, z + 0.214));
  k.add(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 24), C.black, (g) => g.rotateX(Math.PI / 2).translate(0, 0.33, z + 0.217));
  for (const s of [-1, 1]) k.add(new THREE.TorusGeometry(0.312, 0.018, 8, 36), C.chrome, (g) => g.translate(0, 0.33, z + s * 0.21));
  drum(k, 0.16, 0.2, -0.2, 0.72, z - 0.05, color, 0.35);
  drum(k, 0.18, 0.22, 0.21, 0.71, z - 0.05, color, 0.35);
  drum(k, 0.22, 0.4, 0.68, 0.16, 0.1, color);
  drum(k, 0.18, 0.14, -0.58, 0.55, 0.15, C.chrome, 0.1);
  for (const [x, zz] of [[0.52, 0.2], [0.84, 0.2], [0.68, -0.1], [-0.58, 0.15]]) k.rod([x, 0, zz], [x, 0.5, zz], 0.012, C.chrome);
  k.rod([0, 0.6, z], [-0.2, 0.78, z - 0.05], 0.014, C.chrome).rod([0, 0.6, z], [0.21, 0.78, z - 0.05], 0.014, C.chrome);
  cymbal(k, 0.25, -0.6, 1.24, 0.35);
  cymbal(k, 0.28, 0.72, 1.3, 0.3);
  cymbal(k, 0.18, -0.95, 0.88, 0.1, 0.04); // hi-hat
  k.cyl(0.17, 0.09, 0, 0.45, -0.45, C.black).rod([0, 0, -0.45], [0, 0.46, -0.45], 0.02, C.chrome); // stool
  const parts = k.parts;
  for (const p of parts) p.translate(0, rise, 0);
  k.box(2.5, rise, 1.9, 0, rise / 2, 0, C.dark);
  k.box(2.5, 0.03, 0.02, 0, rise - 0.03, 0.96, color);
  return k.build();
}

/** The body outline of a two-horned electric guitar, centred at the origin, about 0.33 × 0.43 m. */
function bodyShape(s: number) {
  const p = new THREE.Shape();
  const at = (x: number, y: number) => [x * s, y * s] as const;
  p.moveTo(...at(0, -0.21));
  p.bezierCurveTo(...at(0.15, -0.22), ...at(0.19, -0.1), ...at(0.13, -0.01));
  p.bezierCurveTo(...at(0.1, 0.05), ...at(0.17, 0.11), ...at(0.13, 0.18));
  p.bezierCurveTo(...at(0.1, 0.2), ...at(0.07, 0.12), ...at(0.035, 0.1));
  p.lineTo(...at(-0.035, 0.1));
  p.bezierCurveTo(...at(-0.07, 0.13), ...at(-0.1, 0.25), ...at(-0.145, 0.22));
  p.bezierCurveTo(...at(-0.18, 0.13), ...at(-0.1, 0.05), ...at(-0.13, -0.01));
  p.bezierCurveTo(...at(-0.19, -0.1), ...at(-0.15, -0.22), ...at(0, -0.21));
  return p;
}

/** An electric guitar (or a longer bass) leaning on its stand. */
function guitar(color: string, bass = false) {
  const k = new Kit();
  const s = 1.12;
  const neck = bass ? 0.8 : 0.62;
  const extrude = (shape: THREE.Shape, depth: number) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 14 });
  k.add(extrude(bodyShape(s), 0.035), color);
  k.add(extrude(bodyShape(s * 0.62), 0.002), bass ? C.black : C.cream, (g) => g.translate(0.015, -0.015, 0.044));
  k.box(0.052, neck, 0.024, 0, 0.08 + neck / 2, 0.05, C.neck);
  k.box(0.046, neck, 0.004, 0, 0.08 + neck / 2, 0.064, '#3b2416');
  for (let i = 1; i < 12; i++) k.box(0.046, 0.003, 0.003, 0, 0.1 + neck * (1 - 0.93 ** i) * 1.6, 0.067, C.chrome);
  k.box(0.085, 0.17, 0.02, -0.012, 0.08 + neck + 0.08, 0.045, C.neck, -0.1);
  for (let i = 0; i < (bass ? 4 : 6); i++) k.cyl(0.009, 0.02, -0.065, 0.1 + neck + i * (bass ? 0.034 : 0.022), 0.045, C.chrome, 8, 0, Math.PI / 2);
  for (const y of bass ? [-0.02] : [0.04, -0.03]) k.box(0.085, 0.028, 0.014, 0, y, 0.058, C.black);
  k.box(0.09, 0.03, 0.016, 0, -0.105, 0.056, C.chrome);
  for (const y of [-0.06, -0.11]) k.cyl(0.013, 0.012, 0.095, y, 0.056, C.chrome, 12, Math.PI / 2);
  for (let i = 0; i < 4; i++) k.box(0.0022, neck + 0.2, 0.002, -0.015 + i * 0.01, neck / 2 - 0.02, 0.07, C.chrome);
  // Lean back and lift onto the stand.
  for (const p of k.parts) p.rotateX(-0.16).translate(0, 0.42, 0.03);
  k.rod([0, 0.75, -0.12], [0, 0.12, -0.1], 0.013, C.black);
  k.rod([0, 0.3, -0.1], [-0.2, 0, 0.14], 0.012, C.black).rod([0, 0.3, -0.1], [0.2, 0, 0.14], 0.012, C.black).rod([0, 0.3, -0.1], [0, 0, -0.3], 0.012, C.black);
  k.rod([-0.1, 0.17, -0.1], [-0.1, 0.17, 0.13], 0.012, C.black).rod([0.1, 0.17, -0.1], [0.1, 0.17, 0.13], 0.012, C.black);
  k.rod([-0.1, 0.17, -0.1], [0.1, 0.17, -0.1], 0.012, C.black);
  return k.build();
}

/** A stage keyboard on an X stand, its keys tilted towards the crowd so they can be seen. */
function keyboard(color: string) {
  const k = new Kit();
  const w = 1.25;
  k.box(w, 0.09, 0.34, 0, 0, 0, C.dark);
  k.box(w, 0.012, 0.1, 0, 0.05, -0.11, C.black);
  k.box(0.2, 0.014, 0.06, 0, 0.055, -0.11, '#5fd2ff');
  k.box(w + 0.01, 0.02, 0.012, 0, 0, 0.172, color);
  const n = 28;
  const kw = (w - 0.1) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.05 + kw * (i + 0.5);
    k.box(kw * 0.9, 0.02, 0.19, x, 0.052, 0.055, C.skin);
    if (![2, 6].includes(i % 7) && i < n - 1) k.box(kw * 0.5, 0.022, 0.11, x + kw / 2, 0.068, 0.015, C.black);
  }
  for (let i = 0; i < 6; i++) k.cyl(0.013, 0.02, -0.5 + i * 0.06, 0.055, -0.11, C.chrome, 10);
  for (const p of k.parts) p.rotateX(0.38).translate(0, 0.93, 0);
  for (const z of [-0.1, 0.1]) k.rod([-0.45, 0, z], [0.4, 0.87, z], 0.017, C.chrome).rod([0.45, 0, z], [-0.4, 0.87, z], 0.017, C.chrome);
  for (const x of [-0.45, 0.45]) k.rod([x, 0.015, -0.2], [x, 0.015, 0.2], 0.018, C.black);
  return k.build();
}

/** An amplifier head on a speaker cabinet. */
function amp(color: string) {
  const k = new Kit();
  k.box(0.76, 0.76, 0.36, 0, 0.4, 0, C.black);
  k.box(0.68, 0.68, 0.01, 0, 0.4, 0.182, '#32343d');
  for (const x of [-0.17, 0.17]) for (const y of [0.23, 0.57]) {
    k.add(new THREE.TorusGeometry(0.135, 0.008, 6, 28), '#565a68', (g) => g.translate(x, y, 0.19));
    k.add(new THREE.CircleGeometry(0.05, 20), '#565a68', (g) => g.translate(x, y, 0.19));
  }
  k.box(0.72, 0.26, 0.28, 0, 0.92, 0, C.black);
  k.box(0.64, 0.07, 0.01, 0, 0.87, 0.143, C.brass);
  k.box(0.64, 0.02, 0.01, 0, 0.99, 0.143, color);
  for (let i = 0; i < 7; i++) k.cyl(0.013, 0.014, -0.24 + i * 0.07, 0.863, 0.15, C.black, 10, Math.PI / 2);
  k.box(0.018, 0.018, 0.012, 0.28, 0.87, 0.15, C.led);
  return k.build();
}

/** A floor monitor, its speaker facing back towards the band (we see its sloped back). */
function monitor() {
  const k = new Kit();
  const side = new THREE.Shape();
  side.moveTo(0, 0); side.lineTo(0.42, 0); side.lineTo(0.42, 0.1); side.lineTo(0.14, 0.33); side.lineTo(0, 0.24); side.closePath();
  k.add(new THREE.ExtrudeGeometry(side, { depth: 0.55, bevelEnabled: false }), C.dark, (g) => g.rotateY(Math.PI / 2).translate(-0.275, 0, 0.21));
  return k.build();
}

function mic() {
  const k = new Kit();
  k.cyl(0.15, 0.025, 0, 0, 0, C.black, 24).rod([0, 0, 0], [0, 1.45, 0], 0.011, C.chrome);
  k.rod([0, 1.45, 0], [0, 1.52, -0.13], 0.016, C.black);
  k.add(new THREE.SphereGeometry(0.032, 14, 10), C.chrome, (g) => g.translate(0, 1.535, -0.15));
  return k.build();
}

export type Prop = { mesh: THREE.Mesh; shadow: THREE.Mesh | null; x: number; y: number; order: number };

type Riser = { h: number; y: number; zWorld: number };

/**
 * Everything the band plays, placed around where they stand (`front`: world z of the front row) and never in front of
 * them. `people`: how many are in the band, for how many guitars. Ordered left to right, like the members' entrance.
 */
export function buildInstruments(slots: Slot[], people: number, color: string, deckY: number, riser: Riser, portrait: boolean): Prop[] {
  if (!slots.length) return [];
  const out: Prop[] = [];
  const row = slots.filter((s) => !s.drums);
  const front = Math.max(...slots.map((s) => s.z));
  const group = slots.some((s) => s.width);
  const half = Math.max(1, ...row.map((s) => Math.abs(s.x) + (s.width ?? 1) / 2));
  const put = (geo: THREE.BufferGeometry, x: number, z: number, turn = 0, scale = 1, foot: [number, number] | null = [0.7, 0.45], y = deckY) => {
    const mesh = new THREE.Mesh(geo, instrumentMaterial);
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    mesh.scale.setScalar(scale);
    let shadow: THREE.Mesh | null = null;
    if (foot) {
      shadow = new THREE.Mesh(new THREE.PlaneGeometry(foot[0] * scale, foot[1] * scale), shadowMaterial());
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(x, y + 0.012, z);
    }
    out.push({ mesh, shadow, x, y, order: 0 });
  };

  if (group && !portrait) {
    put(drums(color, 0.6), -(half + 1.95), front - 2.3, 0.3, 1.15, [3.6, 2.9]);
    put(amp(color), half + 0.75, front - 2.6, -0.12, 1.1, [1.2, 0.8]);
    put(amp(color), half + 1.65, front - 2.7, -0.16, 1.1, [1.2, 0.8]);
    put(keyboard(color), half + 2.15, front - 0.9, -0.35, 1.12, [1.7, 0.8]);
    put(guitar(color), -(half + 0.35), front - 0.15, 0.18, 1.15);
    put(guitar(C.sun, true), half + 0.4, front - 0.15, -0.18, 1.15);
    if (people > 4) put(guitar(C.red), half + 1.05, front - 0.1, -0.24, 1.15);
    if (people > 5) put(mic(), -(half + 0.85), front + 0.1, 0, 1, [0.5, 0.35]);
    for (const s of [-1, 1]) put(monitor(), s * (half + 0.55), front + 1.35, s * 0.25, 1, [0.9, 0.7]);
  } else if (group) {
    // Narrow screens: the drums rise behind the band, the guitars stand close beside them.
    put(drums(color, 1.25), 0, front - 3.1, 0, 1.05, [3.4, 2.8]);
    put(guitar(color), -(half + 0.3), front - 0.3, 0.15, 1.05);
    put(guitar(C.sun, true), half + 0.3, front - 0.3, -0.15, 1.05);
    for (const s of [-1, 1]) put(amp(color), s * 1.95, front - 2.6, -s * 0.12, 1, [1.2, 0.8]);
  } else {
    // Members one by one: the drums on the riser behind them, a guitar or bass in the gaps between them.
    put(drums(color, riser.h), 0, riser.zWorld, 0, 1.05, [3.4, 2.8]);
    const xs = row.map((s) => s.x).sort((a, b) => a - b);
    const gaps = xs.slice(1).map((x, i) => (x + xs[i]) / 2).filter((x) => Math.abs(x) > 0.4 || xs.length < 4);
    gaps.forEach((x, i) => put(guitar([color, C.sun, C.red, C.cream][i % 4], i % 2 === 1), x, front - 0.75, 0, 1.05));
    for (const s of [-1, 1]) put(amp(color), s * (half - 0.2), front - 2.4, -s * 0.12, 1, [1.2, 0.8]);
    if (!portrait) put(keyboard(color), half + 0.75, front - 1, -0.35, 1.05, [1.7, 0.8]);
    for (const s of row) if (s.role === 'vocal') put(mic(), s.x, s.z + 0.45, 0, 1, [0.5, 0.35]);
  }
  [...out].sort((a, b) => a.x - b.x).forEach((p, i) => { p.order = i; });
  return out;
}

export function disposeInstruments(list: Prop[]) {
  for (const p of list) {
    p.mesh.geometry.dispose();
    if (p.shadow) { p.shadow.geometry.dispose(); (p.shadow.material as THREE.Material).dispose(); }
  }
}
