'use client';

// Slow confetti over the crowd: small quads that fall, drift and tumble, entirely on the GPU (see shaders.ts).
import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { XP } from '@/lib/experience';
import { confettiMaterial } from './shaders';
import { isMobileView, rng } from './layout';

const COLORS = ['#FFD23F', '#19AAF8', '#F3EEE4', '#FF3D8B', '#3DDC84', '#FF6B4A'].map((c) => new THREE.Color(c));

export function Confetti() {
  const { mesh, mat } = useMemo(() => {
    const count = isMobileView() ? XP.confetti.mobile : XP.confetti.desktop;
    const rand = rng(23);
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(0.13, 0.075);
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    const seeds = new Float32Array(count * 4);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      seeds.set([(rand() - 0.5) * 32, -34 + rand() * 30, rand() * 40, 0.35 + rand() * 0.45], i * 4);
      const c = COLORS[i % COLORS.length];
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
    geo.instanceCount = count;
    const mat = confettiMaterial();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return { mesh, mat };
  }, []);

  useFrame((state) => { mat.uniforms.uTime.value = state.clock.elapsedTime; });
  return <primitive object={mesh} />;
}
