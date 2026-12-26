'use client';

// The stage: floor, front barrier, platform, drum riser, speaker stacks, the truss rig with its row of bright
// fixtures, the big LED wall and two side screens. The LED wall and side screens are canvases (screen-art.ts)
// used as textures; they draw brighter than white, so Bloom makes them glow like a real LED wall.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BANDS } from '@/lib/event';
import { XP } from '@/lib/experience';
import { xp } from '../state';
import { drawScreen, drawSide, glitch, loadFonts, preloadBand, SCREEN, SIDE, type ScreenView } from '../screen-art';
import { glowMaterial } from './shaders';
import { burst, moodTarget, STAGE } from './layout';

const metal = new THREE.MeshStandardMaterial({ color: '#8d8c95', metalness: 0.4, roughness: 0.45 });
const dark = new THREE.MeshStandardMaterial({ color: '#121114', roughness: 0.85 });
const deck = new THREE.MeshStandardMaterial({ color: '#1b1a1f', roughness: 0.6 });

/** The truss: thin boxes (towers, top beams, cross pieces and zig-zag lacing), drawn as one instanced mesh. */
function useTruss() {
  return useMemo(() => {
    const { x, front, back, top } = STAGE.truss;
    const bars: THREE.Matrix4[] = [];
    const bar = (a: THREE.Vector3, b: THREE.Vector3, t = 0.35) => {
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const len = a.distanceTo(b);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      bars.push(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(t, len, t)));
    };
    const v = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c);
    for (const sx of [-x, x]) for (const z of [front, back]) bar(v(sx, 0, z), v(sx, top, z), 0.45);
    for (const z of [front, back]) {
      bar(v(-x, top, z), v(x, top, z), 0.45);
      bar(v(-x, top - 1.1, z), v(x, top - 1.1, z), 0.2);
      for (let i = 0; i < 24; i++) {
        const x0 = -x + (i * 2 * x) / 24;
        const x1 = -x + ((i + 1) * 2 * x) / 24;
        bar(v(x0, i % 2 ? top : top - 1.1, z), v(x1, i % 2 ? top - 1.1 : top, z), 0.07);
      }
    }
    for (const sx of [-x, 0, x]) bar(v(sx, top, front), v(sx, top, back), 0.3);
    for (const sx of [-x, x]) for (let y = 2; y < top; y += 2.6) bar(v(sx, y, front), v(sx, y + 2.6, back), 0.07);
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), metal, bars.length);
    bars.forEach((m, i) => mesh.setMatrixAt(i, m));
    return mesh;
  }, []);
}

/** The row of bright fixtures along the front truss. They flare when a band comes on and pulse at the ending. */
function useFixtures() {
  return useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.8, 2.5), toneMapped: false });
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 12, 8), mat, XP.fixtures);
    const { x, front, top } = STAGE.truss;
    for (let i = 0; i < XP.fixtures; i++) {
      const fx = -x + 1 + (i * (2 * x - 2)) / (XP.fixtures - 1);
      mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(fx, top - 1.5, front + 0.4));
    }
    return { mesh, mat };
  }, []);
}

/** The LED wall: redraws only while it changes (glitch transitions, an image finishing loading). */
function useScreen() {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = SCREEN.w;
    canvas.height = SCREEN.h;
    const ctx = canvas.getContext('2d')!;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const side = document.createElement('canvas');
    side.width = SIDE.w;
    side.height = SIDE.h;
    const sideCtx = side.getContext('2d')!;
    const sideTexture = new THREE.CanvasTexture(side);
    sideTexture.colorSpace = THREE.SRGBColorSpace;
    const view = (): ScreenView => {
      if (xp.phase === 'ending') return { mode: 'ending' };
      if (xp.band < 0 || xp.phase === 'idle') return { mode: 'idle' };
      return { mode: xp.phase, band: BANDS[xp.band], index: xp.band, total: BANDS.length };
    };
    const state = { key: '', changedAt: -1e9, dirty: true, seed: 1, settled: true };
    const draw = (amount: number) => {
      drawScreen(ctx, view());
      glitch(ctx, amount, state.seed);
      texture.needsUpdate = true;
    };
    const drawSides = () => {
      drawSide(sideCtx, xp.band >= 0 ? BANDS[xp.band] : null, xp.phase === 'ending');
      sideTexture.needsUpdate = true;
    };
    return { texture, sideTexture, state, draw, drawSides };
  }, []);
}

export function Venue({ available }: { available: Set<string> }) {
  const truss = useTruss();
  const fixtures = useFixtures();
  const screen = useScreen();
  const flare = useMemo(() => glowMaterial('#ffffff', 0), []);
  const stageLight = useRef<THREE.PointLight>(null);
  const crowdLight = useRef<THREE.PointLight>(null);
  const mood = useMemo(() => new THREE.Color(), []);

  // Fonts first (the wall draws text), then redraw.
  useEffect(() => {
    let live = true;
    loadFonts().then(() => { if (live) { screen.state.dirty = true; screen.drawSides(); } });
    screen.drawSides();
    return () => { live = false; };
  }, [screen]);

  useFrame((state, dt) => {
    const s = screen.state;
    const key = `${xp.phase}:${xp.band}`;
    if (key !== s.key) {
      s.key = key;
      s.changedAt = performance.now();
      s.seed = (s.seed * 31 + 7) % 9973;
      screen.drawSides();
      // Load this band's and the next band's images; redraw when they arrive.
      Promise.all([preloadBand(BANDS[xp.band], available), preloadBand(BANDS[xp.band + 1], available)]).then(() => { s.dirty = true; });
    }
    const age = (performance.now() - s.changedAt) / 1000;
    if (age < XP.glitch) { screen.draw(1 - age / XP.glitch); s.settled = false; }
    else if (s.dirty || !s.settled) { screen.draw(0); s.dirty = false; s.settled = true; }

    // Light: a burst when a band comes on; slow 2-per-second pulses at the ending (never harsh strobing).
    const t = state.clock.elapsedTime;
    const b = burst();
    const ending = xp.phase === 'ending' ? 0.5 + 0.5 * Math.sin(t * Math.PI * 4) : 0;
    const level = 1 + b * 2.2 + ending * 0.9;
    fixtures.mat.color.setRGB(3 * level, 2.8 * level, 2.5 * level);
    flare.uniforms.uOpacity.value = b * 0.9;
    moodTarget(mood);
    if (stageLight.current) {
      stageLight.current.color.lerp(mood, 1 - Math.exp(-2 * dt));
      stageLight.current.intensity = 260 * level;
    }
    if (crowdLight.current) crowdLight.current.color.lerp(mood, 1 - Math.exp(-2 * dt));
  });

  const { front, centerZ, width, depth, height, barrierZ, screen: scr, side } = STAGE;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -10]} material={dark}>
        <planeGeometry args={[140, 140]} />
      </mesh>

      {/* barrier with a lit top edge */}
      <mesh position={[0, 0.55, barrierZ]} material={metal}><boxGeometry args={[34, 1.1, 0.25]} /></mesh>
      <mesh position={[0, 1.12, barrierZ]}>
        <boxGeometry args={[34, 0.05, 0.27]} />
        <meshBasicMaterial color={new THREE.Color(1.6, 1.6, 1.6)} toneMapped={false} />
      </mesh>

      {/* stage */}
      <mesh position={[0, height / 2, centerZ]} material={deck}><boxGeometry args={[width, height, depth]} /></mesh>
      <mesh position={[0, height + 0.3, centerZ - 1.6]} material={dark}><boxGeometry args={[6, 0.6, 3.6]} /></mesh>
      {[-1.4, 0, 1.4].map((x) => (
        <mesh key={x} position={[x, height + 0.95, centerZ - 1.6]} material={metal}><cylinderGeometry args={[0.45, 0.45, 0.6, 14]} /></mesh>
      ))}
      {[-1, 1].flatMap((sx) => [0, 1].map((k) => (
        <mesh key={`${sx}${k}`} position={[sx * (12.6 - k * 1.9), height + 1.6, front - 1.6]} material={dark}><boxGeometry args={[1.7, 3.2, 1.5]} /></mesh>
      )))}

      {/* LED wall, with its frame */}
      <mesh position={[0, scr.y, scr.z - 0.25]} material={dark}><boxGeometry args={[scr.w + 0.7, scr.h + 0.7, 0.4]} /></mesh>
      <mesh position={[0, scr.y, scr.z]}>
        <planeGeometry args={[scr.w, scr.h]} />
        <meshBasicMaterial map={screen.texture} color={new THREE.Color(XP.screenGlow, XP.screenGlow, XP.screenGlow)} toneMapped={false} />
      </mesh>

      {/* side screens */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * side.x, side.y, side.z]} rotation-y={-sx * side.turn}>
          <mesh position={[0, 0, -0.2]} material={dark}><boxGeometry args={[side.w + 0.5, side.h + 0.5, 0.3]} /></mesh>
          <mesh>
            <planeGeometry args={[side.w, side.h]} />
            <meshBasicMaterial map={screen.sideTexture} color={new THREE.Color(XP.screenGlow, XP.screenGlow, XP.screenGlow)} toneMapped={false} />
          </mesh>
          <mesh position={[0, -side.h / 2 - 1.8, -0.2]} material={metal}><boxGeometry args={[0.35, side.y - side.h / 2 - 0.2, 0.35]} /></mesh>
        </group>
      ))}

      <primitive object={truss} />
      <primitive object={fixtures.mesh} />

      {/* light burst at the stage lip when a band comes on */}
      <mesh position={[0, 5, front + 0.5]} material={flare}><planeGeometry args={[46, 20]} /></mesh>

      <ambientLight intensity={0.12} />
      <pointLight ref={stageLight} position={[0, 12, front + 3]} intensity={260} distance={60} decay={1.6} />
      <pointLight ref={crowdLight} position={[0, 9, -12]} intensity={60} distance={40} decay={1.8} />
    </group>
  );
}
