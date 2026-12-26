'use client';

// The audience, in three depth layers, all dark silhouettes against the stage light (no scene lighting at all):
//   foreground – 5–8 big, soft (pre-blurred) people just ahead of you, low in the frame. They drift past and fade at
//                the edges as you walk, so nobody ever pops through the camera. One draw call.
//   mid        – a few hundred sharp silhouettes that sway, some with hands up waving, phones glowing. One draw call.
//   back       – no bodies: the far crowd is haze and twinkling phone lights. One draw call.
// The people are flat cut-outs from one texture atlas (crowd/silhouettes.ts), always turned to face the camera.
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { XP } from '@/lib/experience';
import { buildAtlases, CELL, hasPhone, hasRaisedArm, pickShape, SHAPES, SHOULDER } from '../crowd/silhouettes';
import { xp } from '../state';
import { isMobileView, moodTarget, rng, STAGE, walkCurve } from './layout';

const S = XP.silhouettes;
/** Top of the head, as a fraction of the cell height (head drawn at y≈110 px of 448 from the top). */
const HEAD_TOP = 1 - 108 / CELL.h;
const BASE = new THREE.Color('#05060A');

// ── shaders ──
const vertex = /* glsl */ `
  attribute vec3 aPos;
  attribute vec4 aShape;  // atlas cell, flip (±1), tilt (radians), scale
  attribute vec4 aMotion; // phase, speed, wave amount, phone seed
  #ifdef SOFT
  attribute float aAlpha;
  varying float vAlpha;
  #endif
  uniform float uTime;
  uniform vec2 uSize;
  uniform vec2 uGrid;
  uniform float uShoulder;
  uniform float uSway;
  uniform float uWave;
  varying vec2 vUv;
  varying float vQ;
  varying float vDepth;
  varying float vDist;
  varying float vTw;
  void main() {
    vec2 q = position.xy; // x: -0.5..0.5, y: 0 (feet)..1
    float t = uTime * aMotion.y + aMotion.x;
    vec2 l = q * uSize * aShape.w;
    l.x += sin(t * 1.1) * uSway * q.y;
    float above = max(q.y - uShoulder, 0.0) / (1.0 - uShoulder);
    l.x += sin(t * 2.2 + aMotion.x * 1.7) * aMotion.z * uWave * above * above;
    l.y += max(sin(t * 2.2), 0.0) * 0.03 * aMotion.z * above;
    float c = cos(aShape.z), s = sin(aShape.z);
    l = vec2(c * l.x - s * l.y, s * l.x + c * l.y);
    // Cylindrical billboard: stays upright, turned to face the camera.
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    vec3 wp = aPos + right * l.x + vec3(0.0, l.y, 0.0);
    vec4 mv = viewMatrix * vec4(wp, 1.0);
    float cell = aShape.x + 0.5;
    float col = floor(mod(cell, uGrid.x));
    float row = floor(cell / uGrid.x);
    float u = aShape.y > 0.0 ? q.x + 0.5 : 0.5 - q.x;
    vUv = vec2((col + u) / uGrid.x, (row + 1.0 - q.y) / uGrid.y);
    vQ = q.y;
    vDepth = -mv.z;
    vDist = length(mv.xyz);
    vTw = 0.5 + 0.5 * sin(uTime * (1.3 + aMotion.w * 2.5) + aMotion.w * 40.0);
    #ifdef SOFT
    vAlpha = aAlpha;
    #endif
    gl_Position = projectionMatrix * mv;
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uBase;
  uniform vec3 uRim;
  uniform float uRimGain;
  uniform vec3 uFogColor;
  uniform float uFog;
  uniform vec2 uFar;
  varying vec2 vUv;
  varying float vQ;
  varying float vDepth;
  varying float vDist;
  varying float vTw;
  #ifdef SOFT
  varying float vAlpha;
  #endif
  void main() {
    vec4 t = texture2D(uMap, vUv);
    // Stage light only catches the outline, strongest on heads, shoulders and raised hands.
    float rim = t.r * uRimGain * (0.2 + 0.9 * vQ * vQ);
    vec3 col = uBase + uRim * rim;
    // Phones glow; the ones right in front of you stay dim so a raised phone never flares over the stage.
    vec3 phone = vec3(0.72, 0.84, 1.0) * t.g * (0.9 + 0.7 * vTw) * mix(0.15, 1.0, smoothstep(2.0, 4.5, vDepth));
    #ifdef SOFT
    // Out of focus: the blurred rim spreads, so keep only its strongest part; the body stays near-black.
    // The out-of-focus outline is where the blurred mask is half transparent.
    col = uBase + uRim * (4.0 * t.a * (1.0 - t.a)) * uRimGain * 0.13 * smoothstep(0.35, 0.8, vQ);
    float a = t.a * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(col + phone * 0.8, a);
    #else
    if (t.a < 0.5) discard;
    // Ordered-dither dissolve: people right at the camera and far away (the back crowd is only phone lights).
    float keep = smoothstep(0.6, 1.3, vDepth) * (1.0 - smoothstep(uFar.x, uFar.y, vDist));
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (n >= keep) discard;
    float fog = 1.0 - exp(-uFog * uFog * vDist * vDist);
    gl_FragColor = vec4(mix(col, uFogColor, fog) + phone * (1.0 - 0.6 * fog), 1.0);
    #endif
  }
`;

function silhouetteMaterial(map: THREE.Texture, fogColor: THREE.Color, soft: boolean) {
  return new THREE.ShaderMaterial({
    defines: soft ? { SOFT: '' } : {},
    uniforms: {
      uMap: { value: map },
      uTime: { value: 0 },
      uSize: { value: new THREE.Vector2(CELL.metres.w, CELL.metres.h) },
      uGrid: { value: new THREE.Vector2(CELL.cols, CELL.rows) },
      uShoulder: { value: SHOULDER },
      uSway: { value: S.sway },
      uWave: { value: S.wave },
      uBase: { value: BASE.clone() },
      uRim: { value: new THREE.Color('#8fc4ff') },
      uRimGain: { value: S.rim },
      uFogColor: { value: fogColor },
      uFog: { value: XP.fog },
      uFar: { value: new THREE.Vector2(S.farFade[0], S.farFade[1]) },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    // Drawn in the transparent pass, after the light beams and haze, so people always stand dark in front of the
    // light (as in a photo) instead of looking veiled when a beam happens to pass in front of them.
    transparent: true,
    depthWrite: !soft,
  });
}

/** A unit card, feet at the bottom: x −0.5..0.5, y 0..1, cut into rows so the arm wave can bend it. */
function cardGeometry(count: number) {
  const plane = new THREE.PlaneGeometry(1, 1, 1, 10).translate(0, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.index = plane.index;
  g.setAttribute('position', plane.getAttribute('position'));
  g.instanceCount = count;
  return g;
}

const attr = (data: Float32Array, size: number, dynamic = false) => {
  const a = new THREE.InstancedBufferAttribute(data, size);
  if (dynamic) a.setUsage(THREE.DynamicDrawUsage);
  return a;
};

/** Per-person look: shape, mirror, tilt ±6°, scale 0.85–1.15, and how they move. */
function personality(rand: () => number, shape: number) {
  const s = SHAPES[shape];
  const raised = hasRaisedArm(s);
  // Raised arms wave, but not everyone at once and not all the same: some hold still, phones barely move.
  const wave = !raised ? 0 : hasPhone(s) ? 0.2 : rand() < 0.45 ? 0.15 : 0.6 + rand() * 0.4;
  return {
    shape: [shape, rand() < 0.5 ? 1 : -1, (rand() - 0.5) * 2 * THREE.MathUtils.degToRad(6), 0.85 + rand() * 0.3],
    motion: [rand() * Math.PI * 2, 0.7 + rand() * 0.6, wave, rand()],
  };
}

// ── back layer: phone lights ──
const lightsMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 900 }, uNear: { value: new THREE.Vector2(S.farFade[0] - 8, S.farFade[0]) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 aSeed; // twinkle seed, warmth
      uniform float uTime;
      uniform float uPx;
      uniform vec2 uNear;
      varying float vGlow;
      varying float vWarm;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = -mv.z;
        float tw = 0.55 + 0.45 * sin(uTime * (0.8 + aSeed.x * 2.2) + aSeed.x * 60.0);
        // Now and then a phone flashes.
        float flash = pow(max(sin(uTime * 0.37 + aSeed.x * 91.0), 0.0), 60.0) * 2.5;
        // Only in the far crowd: near people hold their own phones (the mid layer draws those).
        vGlow = (tw + flash) * smoothstep(uNear.x, uNear.y, d);
        vWarm = aSeed.y;
        gl_PointSize = max(uPx * 0.16 / max(d, 1.0), 1.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vGlow;
      varying float vWarm;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float a = smoothstep(0.5, 0.0, length(p));
        a *= a;
        vec3 c = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.86, 0.62), vWarm);
        gl_FragColor = vec4(c * a * vGlow * 1.4, 1.0);
      }
    `,
  });

export function Crowd({ fogColor }: { fogColor: THREE.Color }) {
  const built = useMemo(() => {
    const mobile = isMobileView();
    const total = mobile ? XP.crowd.mobile : XP.crowd.desktop;
    const rand = rng(7);
    const atlas = buildAtlases();

    // ── mid crowd: where people stand ──
    const path = walkCurve.getSpacedPoints(160);
    const end = path[path.length - 1];
    const blocked = (x: number, z: number) =>
      // The aisle you walk down: narrow on the way, wider where you stand while the bands play (from u ≈ 0.78), so
      // nobody right in front of you dissolves while you watch.
      path.some((p, i) => (p.x - x) ** 2 + (p.z - z) ** 2 < (i / (path.length - 1) > 0.74 ? 1.0 : 0.6) ** 2) ||
      ((x - end.x) ** 2 < 1.7 ** 2 && z < end.z + 1.2); // a clear view of the barrier at the end
    const spots: { x: number; z: number }[] = [];
    let tries = 0;
    while (spots.length < total && tries++ < total * 40) {
      // Denser towards the middle and towards the stage.
      const u = rand() * 2 - 1;
      const x = Math.sign(u) * Math.pow(Math.abs(u), 1.2) * (mobile ? 11 : 14);
      const z = STAGE.barrierZ + 0.7 + 35.3 * Math.pow(rand(), 1.15); // the nearest stand 4 m ahead of where you start
      if (blocked(x, z)) continue;
      if (spots.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 0.38 ** 2)) continue;
      spots.push({ x, z });
    }
    const n = spots.length;
    const pos = new Float32Array(n * 3);
    const shape = new Float32Array(n * 4);
    const motion = new Float32Array(n * 4);
    spots.forEach((s, i) => {
      const p = personality(rand, pickShape(rand));
      pos.set([s.x, 0, s.z], i * 3);
      shape.set(p.shape, i * 4);
      motion.set(p.motion, i * 4);
    });
    const midGeo = cardGeometry(n);
    midGeo.setAttribute('aPos', attr(pos, 3));
    midGeo.setAttribute('aShape', attr(shape, 4));
    midGeo.setAttribute('aMotion', attr(motion, 4));
    const midMat = silhouetteMaterial(atlas.sharp, fogColor, false);
    const mid = new THREE.Mesh(midGeo, midMat);
    mid.frustumCulled = false;
    mid.renderOrder = 5;

    // ── foreground: a few big soft people, placed every frame relative to the camera ──
    const fgCount = S.foreground;
    const fgGeo = cardGeometry(fgCount);
    fgGeo.setAttribute('aPos', attr(new Float32Array(fgCount * 3), 3, true));
    fgGeo.setAttribute('aShape', attr(new Float32Array(fgCount * 4), 4, true));
    fgGeo.setAttribute('aMotion', attr(new Float32Array(fgCount * 4), 4, true));
    fgGeo.setAttribute('aAlpha', attr(new Float32Array(fgCount), 1, true));
    const fgMat = silhouetteMaterial(atlas.soft, fogColor, true);
    const fg = new THREE.Mesh(fgGeo, fgMat);
    fg.frustumCulled = false;
    fg.renderOrder = 10;
    const fgState = Array.from({ length: fgCount }, (_, i) => ({ cycle: Number.NaN, offset: rand() * 0.5, side: i % 2 ? 1 : -1, k: 0, scale: 1 }));

    // ── back: phone lights over the whole crowd area (they only show far away) ──
    const lightCount = mobile ? XP.phones.mobile : XP.phones.desktop;
    const lp = new Float32Array(lightCount * 3);
    const ls = new Float32Array(lightCount * 2);
    for (let i = 0; i < lightCount; i++) {
      const u = rand() * 2 - 1;
      lp.set([Math.sign(u) * Math.pow(Math.abs(u), 1.15) * 15, 1.85 + rand() * 0.5, STAGE.barrierZ + 0.6 + 40 * Math.pow(rand(), 1.6)], i * 3);
      ls.set([rand(), rand() < 0.2 ? 1 : 0], i * 2);
    }
    const lightGeo = new THREE.BufferGeometry();
    lightGeo.setAttribute('position', new THREE.BufferAttribute(lp, 3));
    lightGeo.setAttribute('aSeed', new THREE.BufferAttribute(ls, 2));
    const lightMat = lightsMaterial();
    const lights = new THREE.Points(lightGeo, lightMat);
    lights.frustumCulled = false;

    // ── dark ground under the crowd: gaps between people read as more crowd, not as lit floor ──
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: { uBase: { value: BASE.clone() } },
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uBase;
          varying vec2 vUv;
          void main() {
            // Soft at the sides; at the stage end it thins out so the barrier still catches the light.
            float a = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) * smoothstep(1.0, 0.95, vUv.y);
            gl_FragColor = vec4(uBase, a * 0.94);
          }
        `,
      }),
    );
    const gw = (mobile ? 11 : 14) * 2 + 4;
    const gz0 = STAGE.barrierZ + 0.4;
    const gz1 = 14;
    ground.scale.set(gw, 1, gz1 - gz0);
    ground.position.set(0, 0.015, (gz0 + gz1) / 2);

    return { atlas, mid, midMat, fg, fgMat, fgState, lights, lightMat, ground };
  }, [fogColor]);

  useEffect(
    () => () => {
      built.atlas.sharp.dispose();
      built.atlas.soft.dispose();
      for (const o of [built.mid, built.fg, built.lights, built.ground]) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    },
    [built],
  );

  const mood = useMemo(() => new THREE.Color(), []);
  const fade = useMemo(() => ({ v: 1 }), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const { midMat, fgMat, lightMat, fg, fgState } = built;
    midMat.uniforms.uTime.value = t;
    fgMat.uniforms.uTime.value = t;
    lightMat.uniforms.uTime.value = t;
    moodTarget(mood);
    const k = 1 - Math.exp(-2 * dt);
    (midMat.uniforms.uRim.value as THREE.Color).lerp(mood, k);
    (fgMat.uniforms.uRim.value as THREE.Color).lerp(mood, k);

    const cam = state.camera as THREE.PerspectiveCamera;
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    lightMat.uniforms.uPx.value = (state.size.height * state.viewport.dpr) / (2 * tanV);

    // Foreground people: spaced through the 3 m just ahead (1.6–4.6 m), drifting closer as you walk. As one passes
    // you it slides out to the side of the frame and fades; a new person fades in at the back with a new look.
    const tanH = tanV * cam.aspect;
    // Where "the top of the bottom third" is, as an angle above the horizontal, allowing for the camera looking up
    // at the stage: the foreground heads end there, so they frame the bottom of the view and never cover the stage.
    const pitch = Math.asin(THREE.MathUtils.clamp(cam.getWorldDirection(dir).y, -1, 1));
    const headAngle = Math.tan(pitch + Math.atan(-0.36 * tanV));
    const target = xp.orbiting ? 0 : THREE.MathUtils.clamp((cam.position.z - (STAGE.barrierZ + 2.6)) / 3, 0, 1);
    fade.v = THREE.MathUtils.lerp(fade.v, target, 1 - Math.exp(-4 * dt));
    const walked = 10 - cam.position.z;
    const SPAN = 3;
    const aPos = fg.geometry.getAttribute('aPos') as THREE.InstancedBufferAttribute;
    const aShape = fg.geometry.getAttribute('aShape') as THREE.InstancedBufferAttribute;
    const aMotion = fg.geometry.getAttribute('aMotion') as THREE.InstancedBufferAttribute;
    const aAlpha = fg.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute;
    let looks = false;
    fgState.forEach((f, i) => {
      const raw = (i * SPAN) / fgState.length + f.offset - walked * 0.9;
      const cycle = Math.floor(raw / SPAN);
      const d = 1.6 + (raw - cycle * SPAN);
      if (cycle !== f.cycle) {
        // A new person: new look, new side.
        f.cycle = cycle;
        const r = rng(1000 + i * 7919 + cycle * 104729);
        f.side = (i + cycle) % 2 ? 1 : -1;
        f.k = 0.35 + r() * 0.5;
        const p = personality(r, pickShape(r, (s) => f.k > 0.75 || !hasRaisedArm(s)));
        p.shape[3] = 0.95 + r() * 0.2;
        f.scale = p.shape[3];
        aShape.array.set(p.shape, i * 4);
        aMotion.array.set(p.motion, i * 4);
        looks = true;
      }
      // Sideways offset fixed in metres, so as they come closer they slide out towards the edge of the frame.
      // Never closer to the middle than their own width, so the stage centre stays clear.
      const half = 0.49 * f.scale;
      const x = f.side * Math.max(3.2 * tanH * f.k, half + 0.25);
      // Head top at the top of the bottom third of the frame.
      const base = cam.position.y + d * headAngle - HEAD_TOP * CELL.metres.h * f.scale;
      aPos.array.set([cam.position.x + x, base, cam.position.z - d], i * 3);
      const edge = 1 - THREE.MathUtils.smoothstep(Math.abs(x) - half, d * tanH * 0.85, d * tanH * 1.05);
      aAlpha.array[i] = THREE.MathUtils.smoothstep(d, 1.6, 2.3) * (1 - THREE.MathUtils.smoothstep(d, 3.9, 4.6)) * edge * fade.v;
    });
    aPos.needsUpdate = true;
    aAlpha.needsUpdate = true;
    if (looks) {
      aShape.needsUpdate = true;
      aMotion.needsUpdate = true;
    }
    fg.visible = fade.v > 0.01;
  });

  return (
    <group>
      <primitive object={built.ground} />
      <primitive object={built.lights} />
      <primitive object={built.mid} />
      <primitive object={built.fg} />
    </group>
  );
}
