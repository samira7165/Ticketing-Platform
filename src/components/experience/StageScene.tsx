'use client';

// The 3D concert. Loaded with next/dynamic (ssr: false) by Experience.tsx, so none of three.js is in any other
// page's bundle. Reads the shared `xp` state every frame; never re-renders on scroll.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { pathAt, XP } from '@/lib/experience';
import { xp } from './state';
import { Stage } from './stage/Stage';
import { Crowd } from './scene/Crowd';
import { Lights } from './scene/Lights';
import { Confetti } from './scene/Confetti';
import { Effects } from './scene/Effects';
import { damp, isMobileView, ORBIT_TARGET, STAGE, walkCurve } from './scene/layout';
import { CameraProbe } from './hud/CameraProbe';

// The band members on stage: their own chunk, fetched once the stage is showing.
const Lineup = lazy(() => import('./lineup/Lineup'));

/** How far along the walk the camera may go and still fit the whole LED wall across the screen (narrow portrait
 *  screens stop further back). The ending still walks all the way to the barrier. */
const fitCache = { key: '', value: 1 };
// Review shots on the dev server only: ?camera=x,y,z holds the camera at a fixed point looking at the stage, &fov=n
// sets the lens. A build-time constant, so none of this ships in production.
const DEV = process.env.NODE_ENV !== 'production';
let review: { at: THREE.Vector3; fov: number } | null | undefined;
function reviewCamera() {
  if (review !== undefined) return review;
  const q = new URLSearchParams(window.location.search);
  const v = q.get('camera')?.split(',').map(Number);
  review = !v || v.length !== 3 || !v.every(Number.isFinite) ? null : { at: new THREE.Vector3(v[0], v[1], v[2]), fov: Number(q.get('fov')) || 0 };
  return review;
}

function fitLimit(vfov: number, aspect: number) {
  const key = `${vfov}:${aspect.toFixed(3)}`;
  if (fitCache.key === key) return fitCache.value;
  fitCache.key = key;
  fitCache.value = computeFit(vfov, aspect);
  return fitCache.value;
}
function computeFit(vfov: number, aspect: number) {
  const halfWidth = STAGE.screen.w / 2 + 1;
  const distance = halfWidth / (Math.tan((vfov * DEG) / 2) * aspect);
  const z = STAGE.screen.z + distance;
  const p = new THREE.Vector3();
  for (let i = 0; i <= 200; i++) {
    walkCurve.getPointAt(i / 200, p);
    if (p.z < z) return Math.max(0, (i - 1) / 200);
  }
  return 1;
}

const FOG = new THREE.Color('#05070d');
const DEG = Math.PI / 180;

/** Moves the camera: along the walk (scroll), with head bob and cursor look; or orbiting the stage (free look). */
function CameraRig() {
  const { camera, size } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const s = useMemo(() => ({
    u: 0, walk: 0, yaw: 0, pitch: 0,
    look: new THREE.Vector3(0, 4.6, -40),
    want: new THREE.Vector3(), wantLook: new THREE.Vector3(), p: new THREE.Vector3(),
    orbit: null as null | { r: number; az: number; el: number },
    frame: 0, framePos: new THREE.Vector3(), frameLook: new THREE.Vector3(),
  }), []);
  const length = useMemo(() => walkCurve.getLength(), []);
  const fixed = DEV ? reviewCamera() : null;

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const portrait = size.height > size.width;
    const fov = portrait ? XP.fov.portrait : XP.fov.landscape;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (DEV && fixed) {
      if (fixed.fov && cam.fov !== fixed.fov) { cam.fov = fixed.fov; cam.updateProjectionMatrix(); }
      cam.position.copy(fixed.at);
      cam.lookAt(0, 9, STAGE.centerZ);
      xp.orbiting = true; // hides the camera-following foreground crowd
      return;
    }

    // Along the walk: the camera eases towards the scroll position; the bob follows the distance walked.
    const before = s.u;
    const cap = fitLimit(fov, size.width / size.height);
    const last = xp.story.ending - 1;
    const goal = xp.stepF <= last
      ? Math.min(pathAt(xp.stepF, xp.story), cap)
      : THREE.MathUtils.lerp(Math.min(pathAt(last, xp.story), cap), 1, xp.stepF - last);
    s.u = damp(s.u, goal, XP.follow, dt);
    const speed = (Math.abs(s.u - before) * length) / Math.max(dt, 1e-3);
    s.walk = damp(s.walk, Math.min(speed / 1.4, 1), 5, dt);
    walkCurve.getPointAt(THREE.MathUtils.clamp(s.u, 0, 1), s.p);
    const bob = Math.sin(((s.u * length) / XP.bob.stride) * Math.PI) * XP.bob.height * s.walk;
    // Portrait: a touch higher and looking up a little, so the crowd sits lower in the frame.
    s.want.set(s.p.x, s.p.y + bob + (portrait ? 0.12 : 0), s.p.z);
    s.wantLook.set(0, THREE.MathUtils.lerp(4.3, 6.9, s.u) + (portrait ? 1.3 : 0), STAGE.screen.z);

    if (xp.orbiting) {
      if (!s.orbit) {
        // Start the orbit from wherever the camera is, pushed out to a safe distance from the stage.
        const d = cam.position.clone().sub(ORBIT_TARGET);
        const r = THREE.MathUtils.clamp(d.length(), XP.orbit.minRadius, XP.orbit.maxRadius);
        s.orbit = { r, az: Math.atan2(d.x, d.z), el: Math.asin(THREE.MathUtils.clamp(d.y / d.length(), -1, 1)) };
        xp.drag.az = 0;
        xp.drag.el = 0;
      }
      const o = s.orbit;
      const elMin = Math.asin(THREE.MathUtils.clamp((XP.orbit.minY - ORBIT_TARGET.y) / o.r, -1, 1));
      const elMax = Math.asin(THREE.MathUtils.clamp((XP.orbit.maxY - ORBIT_TARGET.y) / o.r, -1, 1));
      let az = o.az - xp.drag.az * DEG;
      // Flat members on stage (photos, videos): never let the look-around reach their side-on view.
      if (xp.lookClamp > 0) {
        const lim = xp.lookClamp * DEG;
        const a = Math.atan2(Math.sin(az), Math.cos(az));
        const held = THREE.MathUtils.clamp(a, -lim, lim);
        if (held !== a) { az = held; xp.drag.az = (o.az - az) / DEG; }
      }
      const el = THREE.MathUtils.clamp(o.el + xp.drag.el * DEG, elMin, elMax);
      // Keep the drag inside the limits, so dragging back responds at once.
      xp.drag.el = (el - o.el) / DEG;
      s.want.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(o.r).add(ORBIT_TARGET);
      s.wantLook.copy(ORBIT_TARGET);
    } else {
      s.orbit = null;
      // The line-up on stage: down from the walk into the pit, lower and closer, so every member fits the frame.
      const f = xp.framing;
      s.frame = damp(s.frame, f ? f.amount : 0, XP.lineup.camera.ease, dt);
      if (f) { s.framePos.set(...f.pos); s.frameLook.set(...f.look); }
      if (s.frame > 0.001) {
        s.want.lerp(s.framePos, s.frame);
        s.wantLook.lerp(s.frameLook, s.frame);
      }
    }

    const follow = 1 - Math.exp(-(xp.orbiting ? 6 : 7) * dt);
    cam.position.lerp(s.want, follow);
    s.look.lerp(s.wantLook, follow);
    cam.lookAt(s.look);

    // Turning the head with the cursor (scroll story only, devices with a mouse).
    // Framed on the line-up, the head barely turns, so the band stays in shot.
    const turn = xp.orbiting ? 0 : 1 - 0.85 * s.frame;
    const yaw = -xp.pointer.x * XP.look.yaw * DEG * turn;
    const pitch = -xp.pointer.y * XP.look.pitch * DEG * turn;
    s.yaw = damp(s.yaw, yaw, XP.look.ease, dt);
    s.pitch = damp(s.pitch, pitch, XP.look.ease, dt);
    cam.rotateY(s.yaw);
    cam.rotateX(s.pitch);
  });
  return null;
}

/** ?debug (dev server only): exposes window.__xpStats() → draw calls and triangles of one plain render of the scene. */
function Stats() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('debug')) return;
    const w = window as unknown as { __xpStats?: () => { calls: number; triangles: number } };
    w.__xpStats = () => {
      gl.info.autoReset = false;
      gl.info.reset();
      gl.render(scene, camera);
      const r = { calls: gl.info.render.calls, triangles: gl.info.render.triangles };
      gl.info.autoReset = true;
      return r;
    };
    return () => { delete w.__xpStats; };
  }, [gl, scene, camera]);
  return null;
}

/** Keeps the motion smooth on slower computers: when frames keep taking too long, the picture is drawn at a slightly
 *  lower resolution (never the other way, so it doesn't flicker between two). Single long frames don't count. */
function Pace({ onSlow }: { onSlow: () => void }) {
  const s = useRef({ n: 0, sum: 0, slow: 0 });
  useFrame((_, delta) => {
    if (!xp.ready || delta > 0.1) return;
    const q = s.current;
    q.n++;
    q.sum += delta;
    if (q.sum < 1) return;
    q.slow = q.sum / q.n > XP.dpr.slowFrame ? q.slow + 1 : 0;
    q.n = 0;
    q.sum = 0;
    if (q.slow >= 2) { q.slow = 0; onSlow(); }
  });
  return null;
}

function Ready({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    xp.ready = true;
    requestAnimationFrame(onReady);
  });
  return null;
}

export default function StageScene({ available, onReady }: { available: string[]; onReady: () => void }) {
  const [visible, setVisible] = useState(true);
  const [shown, setShown] = useState(false);
  const mobile = useMemo(() => isMobileView(), []);
  const images = useMemo(() => new Set(available), [available]);
  const [dpr, setDpr] = useState(() => {
    const [min, max] = mobile ? [1, XP.dpr.mobile] : [XP.dpr.min, XP.dpr.desktop];
    return Math.min(max, Math.max(min, window.devicePixelRatio || 1));
  });

  // Stop rendering while the tab is hidden.
  useEffect(() => {
    const onVis = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return (
    <Canvas
      className="xp-canvas-el"
      frameloop={visible ? 'always' : 'never'}
      dpr={dpr}
      gl={{ antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }}
      camera={{ fov: XP.fov.landscape, near: 0.1, far: 170, position: [0, 1.68, 10] }}
      aria-hidden="true"
    >
      <color attach="background" args={['#05070D']} />
      <fogExp2 attach="fog" args={[FOG, XP.fog]} />
      <CameraRig />
      <Stage available={images} />
      <Crowd fogColor={FOG} />
      <Lights />
      <Confetti />
      <Effects />
      {process.env.NODE_ENV !== 'production' && <Stats />}
      <CameraProbe />
      <Pace onSlow={() => setDpr((v) => Math.max(XP.dpr.floor, v * 0.8))} />
      {shown && <Suspense fallback={null}><Lineup available={images} /></Suspense>}
      <Ready onReady={() => { setShown(true); onReady(); }} />
    </Canvas>
  );
}
