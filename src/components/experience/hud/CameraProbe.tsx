'use client';

// Inside the canvas: reads the camera (never moves it) and hands its position and view direction to the HUD
// about 4 times a second. See hud/camera.ts.
import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { setCam } from './camera';

export function CameraProbe() {
  const dir = useMemo(() => new THREE.Vector3(), []);
  const last = useMemo(() => ({ t: -1 }), []);
  useFrame(({ camera, clock, size }) => {
    const t = clock.elapsedTime;
    if (t - last.t < 0.25) return;
    last.t = t;
    camera.getWorldDirection(dir);
    const len = Math.hypot(dir.x, dir.z) || 1;
    const vfov = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180;
    setCam({ x: camera.position.x, z: camera.position.z, fx: dir.x / len, fz: dir.z / len, hfov: 2 * Math.atan(Math.tan(vfov / 2) * (size.width / size.height)) });
  });
  return null;
}
