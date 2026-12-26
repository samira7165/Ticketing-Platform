// Truss: square lattice beams and towers (4 chords plus zig-zag lacing on every face), collected into a kit and
// drawn as ONE instanced mesh of thin open cylinders, plus one instanced mesh for the towers' top plates.
import * as THREE from 'three';
import { LAYOUT } from './stageLayout';

type Member = { a: THREE.Vector3; b: THREE.Vector3; r: number };

export class TrussKit {
  members: Member[] = [];
  plates: THREE.Matrix4[] = [];
  /** Lacing density: 1 = a diagonal every section-width; phones use 2 (half as many). */
  constructor(public spacing = 1) {}
  bar(a: THREE.Vector3, b: THREE.Vector3, r: number) {
    this.members.push({ a: a.clone(), b: b.clone(), r });
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const SIDE = new THREE.Vector3(1, 0, 0);

/** A square lattice truss from `from` to `to`, `size` metres across. */
export function TrussBeam(kit: TrussKit, from: THREE.Vector3, to: THREE.Vector3, size: number, lacing: number = LAYOUT.truss.lacing) {
  const d = to.clone().sub(from);
  const len = d.length();
  d.normalize();
  const ref = Math.abs(d.y) > 0.9 ? SIDE : UP;
  const e1 = new THREE.Vector3().crossVectors(d, ref).normalize().multiplyScalar(size / 2);
  const e2 = new THREE.Vector3().crossVectors(e1, d).normalize().multiplyScalar(size / 2);
  const corners = [
    e1.clone().add(e2), e1.clone().sub(e2), e1.clone().negate().sub(e2), e1.clone().negate().add(e2),
  ];
  const chord = Math.min(LAYOUT.truss.chord * Math.max(1, size / 0.6), 0.08);
  for (const c of corners) kit.bar(from.clone().add(c), to.clone().add(c), chord);
  // Zig-zag on each face.
  const n = Math.max(1, Math.round(len / (size * LAYOUT.truss.spacing * kit.spacing)));
  const at = (i: number) => from.clone().addScaledVector(d, (len * i) / n);
  for (let k = 0; k < 4; k++) {
    const c0 = corners[k];
    const c1 = corners[(k + 1) % 4];
    for (let i = 0; i < n; i++) {
      const [p, q] = i % 2 ? [c0, c1] : [c1, c0];
      kit.bar(at(i).add(p), at(i + 1).add(q), lacing);
    }
  }
}

/** A vertical lattice tower standing at `base`, with a small square plate on top. */
export function TrussTower(kit: TrussKit, base: THREE.Vector3, height: number, size: number) {
  const top = base.clone().add(new THREE.Vector3(0, height, 0));
  TrussBeam(kit, base, top, size);
  kit.plates.push(new THREE.Matrix4().compose(top.clone().add(new THREE.Vector3(0, 0.08, 0)), new THREE.Quaternion(), new THREE.Vector3(size + 0.4, 0.16, size + 0.4)));
}

/** Builds the kit's draw calls: all members in one instanced mesh, all plates in another. */
export function buildTruss(kit: TrussKit, material: THREE.Material) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
  const mesh = new THREE.InstancedMesh(geo, material, kit.members.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const s = new THREE.Vector3();
  kit.members.forEach((b, i) => {
    dir.subVectors(b.b, b.a);
    const len = dir.length();
    q.setFromUnitVectors(UP, dir.normalize());
    mid.addVectors(b.a, b.b).multiplyScalar(0.5);
    mesh.setMatrixAt(i, m.compose(mid, q, s.set(b.r, len, b.r)));
  });
  mesh.computeBoundingSphere();
  const plates = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, Math.max(1, kit.plates.length));
  plates.count = kit.plates.length;
  kit.plates.forEach((p, i) => plates.setMatrixAt(i, p));
  plates.computeBoundingSphere();
  return { mesh, plates };
}
