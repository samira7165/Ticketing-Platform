'use client';

// Moving light beams and the haze they cut through. Half the beams hang from the front truss and sweep over the
// crowd; the other half stand on the stage lip and cross overhead in X shapes. Each sweeps on its own sine
// rhythm, and their colours ease towards the current band's colour (white and blue/pink/amber before the bands).
// At the ending they all fall into one synchronised pattern.
import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { XP } from '@/lib/experience';
import { xp } from '../state';
import { beamMaterial, beamTime, glowMaterial } from './shaders';
import { beamTarget, burst, damp, isMobileView, moodTarget, rng, STAGE } from './layout';

type Beam = { group: THREE.Group; mat: THREE.ShaderMaterial; hung: boolean; x: number; p1: number; p2: number; s1: number; s2: number };

export function Lights() {
  const beams = useMemo(() => {
    const count = isMobileView() ? XP.beams.mobile : XP.beams.desktop;
    const rand = rng(11);
    const list: Beam[] = [];
    const hungGeo = new THREE.CylinderGeometry(0.12, 2.6, 34, 20, 1, true).translate(0, -17, 0);
    const floorGeo = new THREE.CylinderGeometry(0.1, 2.1, 30, 20, 1, true).translate(0, -15, 0);
    for (let i = 0; i < count; i++) {
      const hung = i % 2 === 0;
      const k = Math.floor(i / 2);
      const per = Math.ceil(count / 2);
      const half = per / 2;
      // Hung: spread under the roof. Floor: in two groups either side of the arch, never in front of the screen.
      const x = hung
        ? (-1 + (2 * (k + 0.5)) / per) * (STAGE.truss.x - 1.5)
        : (k < half ? -1 : 1) * (STAGE.screen.w / 2 + 1.5 + (((k % half) + 0.5) / half) * (STAGE.width / 2 - STAGE.screen.w / 2 - 2.5));
      const mat = beamMaterial(hung ? 34 : 30);
      const mesh = new THREE.Mesh(hung ? hungGeo : floorGeo, mat);
      mesh.frustumCulled = false;
      const group = new THREE.Group();
      group.add(mesh);
      // Hung beams under the front of the roof; floor beams on the deck beside the arch (not at the lip, where they
      // would shine straight into the camera at the front).
      group.position.set(x, hung ? STAGE.truss.top - 1.5 : STAGE.height + 0.2, hung ? STAGE.truss.front + 0.4 : STAGE.front - 4);
      list.push({ group, mat, hung, x, p1: rand() * 6.28, p2: rand() * 6.28, s1: 0.35 + rand() * 0.3, s2: 0.45 + rand() * 0.35 });
    }
    return list;
  }, []);

  const haze = useMemo(() => [-34, -27, -20, -12, -4].map((z, i) => {
    const mat = glowMaterial('#8fc4ff', 0.03 - i * 0.005);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(64, 26), mat);
    mesh.position.set(0, 8, z);
    return { mesh, mat };
  }), []);

  const target = useMemo(() => new THREE.Color(), []);
  const ends = useMemo(() => ({ mix: 0, dim: 1, level: 1, t: 0 }), []);

  useFrame((_, dt) => {
    // The beams' own clock: it stops while a band's members come on stage, so the beams hold still.
    if (!xp.beamsHold) ends.t += dt;
    const t = ends.t;
    beamTime.value += Math.min(dt, 0.05);
    const b = burst();
    ends.level = damp(ends.level, xp.stageDim, xp.stageDim < 1 ? 5 : 3, dt);
    ends.mix = damp(ends.mix, xp.phase === 'ending' ? 1 : 0, 2.5, dt);
    const e = ends.mix;
    const pulse = 0.75 + 0.25 * Math.sin(t * Math.PI * 4); // two soft pulses a second at the ending
    const colorRate = 1 - Math.exp(-2.2 * dt);
    // While a band is on the LED wall the beams ease off a little, so they don't wash out the screen.
    ends.dim = damp(ends.dim, xp.band >= 0 && xp.phase !== 'ending' ? XP.beamDimOnScreen : 1, 2, dt);
    const dim = ends.dim * ends.level;
    let aims = 0;
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      const edge = bm.x / (STAGE.width / 2);
      let rx: number;
      let rz: number;
      if (bm.hung) {
        // Tilted towards the crowd (+z), fanned by position, sweeping.
        rx = -0.55 + Math.sin(t * bm.s1 + bm.p1) * 0.35;
        rz = edge * 0.25 + Math.sin(t * bm.s2 + bm.p2) * 0.45;
        rx = THREE.MathUtils.lerp(rx, Math.PI - 0.25 + Math.sin(t * 1.1) * 0.2, e); // at the ending they swing up into the sky
        rz = THREE.MathUtils.lerp(rz, edge * 0.15, e);
      } else {
        // Standing up (flipped), leaning across the middle so the two sides cross.
        rx = -0.15 + Math.sin(t * bm.s1 + bm.p1) * 0.18;
        rz = Math.PI + edge * 0.15 - Math.sign(edge || 1) * (0.32 + Math.sin(t * bm.s2 + bm.p2) * 0.22);
        rx = THREE.MathUtils.lerp(rx, -0.12, e);
        rz = THREE.MathUtils.lerp(rz, Math.PI - edge * 0.22 + Math.sin(t * 1.1) * 0.2, e);
      }
      bm.group.rotation.set(rx, 0, rz);
      if (bm.hung && aims < xp.beamAims.length) {
        // Where this beam meets the deck (the cone points down -y, turned by rx then rz): for the members' rim light.
        const dy = -Math.cos(rz) * Math.cos(rx);
        if (dy < -0.05) xp.beamAims[aims++] = bm.group.position.x + Math.sin(rz) * ((STAGE.height - bm.group.position.y) / dy);
      }
      (bm.mat.uniforms.uColor.value as THREE.Color).lerp(beamTarget(i, target), colorRate);
      bm.mat.uniforms.uIntensity.value = (bm.hung ? 0.32 : 0.22) * dim * (1 + b * 1.6) * (1 - e + e * (0.55 + pulse * 0.35));
    }
    xp.beamAimCount = aims;
    moodTarget(target);
    for (const h of haze) (h.mat.uniforms.uColor.value as THREE.Color).lerp(target, colorRate);
  });

  return (
    <group>
      {beams.map((b, i) => <primitive key={i} object={b.group} />)}
      {haze.map((h, i) => <primitive key={`h${i}`} object={h.mesh} />)}
    </group>
  );
}
