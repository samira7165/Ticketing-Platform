// Splat members: a Gaussian splat of the member (.splat, .ply or .spz), rendered with Spark (@sparkjsdev/spark).
// Real 3D, so it needs no billboarding and the camera may look around it. This file, and Spark with it, is loaded only
// when a band on stage has a splat member and the device is a desktop on a fast connection (Lineup.tsx).
import * as THREE from 'three';
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';

let spark: SparkRenderer | null = null;

/** One Spark renderer for the scene; it draws every splat mesh in it. */
export function ensureSpark(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
  if (spark && spark.parent === scene) return;
  spark = new SparkRenderer({ renderer: gl });
  scene.add(spark);
}

export type Splat = { mesh: SplatMesh; ready: boolean; failed: boolean };

/**
 * Loads a splat and fits it to a person `height` metres tall, standing on y = 0 at x = z = 0, facing +z (the crowd).
 * up: how the capture is stored ('-y': y points down, the usual for captures; 'y': already upright).
 */
export function openSplat(url: string, height: number, up: 'y' | '-y'): Splat {
  const mesh = new SplatMesh({ url });
  const s: Splat = { mesh, ready: false, failed: false };
  mesh.visible = false;
  mesh.initialized.then(() => {
    const box = mesh.getBoundingBox(true);
    const size = box.getSize(new THREE.Vector3());
    if (!(size.y > 0)) { s.failed = true; return; }
    const k = height / size.y;
    const c = box.getCenter(new THREE.Vector3());
    mesh.scale.setScalar(k);
    if (up === '-y') {
      // Turned upright (half a turn about x): y and z flip, so the feet are at the old max y.
      mesh.rotation.set(Math.PI, 0, 0);
      mesh.position.set(-c.x * k, box.max.y * k, c.z * k);
    } else {
      mesh.position.set(-c.x * k, -box.min.y * k, -c.z * k);
    }
    mesh.visible = true;
    s.ready = true;
  }, () => { s.failed = true; });
  return s;
}

export function closeSplat(s: Splat) {
  s.mesh.removeFromParent();
  s.mesh.dispose();
}

/** Tints a splat with the light falling on it (Spark multiplies the splat colours by `recolor`). */
export function lightSplat(s: Splat, light: THREE.Color, opacity: number) {
  s.mesh.recolor.copy(light);
  s.mesh.opacity = opacity;
}
