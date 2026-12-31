'use client';

// The Cholo Bangladesh stage (see STAGE_NOTES.md), assembled from the stage kit and laid out by stageLayout.ts:
// pitched truss roof on corner towers, neon roof sign, arch LED screen (the band screen of the story), deck with a
// runway and round platform, two wings of LED columns crossed by red and green neon, delay towers, pyro and CO2.
// Static pieces are merged or instanced: the whole stage is about 30 draw calls.
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BRAND, XP } from '@/lib/experience';
import { xp } from '../state';
import { composeArch, drawScreen, loadFonts, loadImage, preloadBand, type ScreenView } from '../screen-art';
import { glowMaterial } from '../scene/shaders';
import { burst, damp, isMobileView, moodTarget, rng, STAGE } from '../scene/layout';
import { groundY, LAYOUT, ORIGIN_Z, roofY, wingZ } from './stageLayout';
import { buildTruss, TrussBeam, TrussKit, TrussTower } from './truss';
import { buildNeon, NeonKit, NeonLine, setNeonLevel, straight } from './neon';
import { buildLedColumns, LedColumn, type Column } from './led';
import { ArchOutlines, ArchScreen } from './arch';
import { NeonSign } from './sign';
import { buildScreen } from './screen';
import { PyroFountain, SmokeJet, type Fountain } from './effects';

const L = LAYOUT;
const C = L.colors;
/** Stage coordinates → world. */
const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, ORIGIN_Z + z);

const dark = new THREE.MeshStandardMaterial({ color: '#0e0f14', roughness: 0.8 });
const deckMat = new THREE.MeshStandardMaterial({ color: '#0c0d11', roughness: 0.42, metalness: 0.25 }); // polished black stage floor
const runwayMat = new THREE.MeshStandardMaterial({ color: '#0c0d11', roughness: 0.75 }); // matt: the visitor stands right above it at the end
const ground = new THREE.MeshStandardMaterial({ color: '#0b0c10', roughness: 0.9 });
const archBack = new THREE.MeshBasicMaterial({ color: '#07080b', side: THREE.BackSide });

/** What the arch screen should show right now. */
const screenView = (): ScreenView => {
  if (xp.phase === 'ending') return { mode: 'ending' };
  if (xp.band < 0 || xp.phase === 'idle') return { mode: 'idle' };
  return { mode: xp.phase, band: xp.bands[xp.band], index: xp.band, total: xp.bands.length };
};

/** Everything static, built once. */
function buildStage(mobile: boolean, sign: string | null) {
  const rand = rng(31);
  const { deck, runway, arch, roof, towers, legs, wings, delay } = L;
  const half = roof.span / 2;

  // ── truss ──
  const kit = new TrussKit(mobile ? 2 : 1);
  for (const z of [roof.front, roof.back]) {
    TrussBeam(kit, P(-half - 1, roof.eave, z), P(half + 1, roof.eave, z), roof.tieDepth); // the deep eave truss
    TrussBeam(kit, P(-half, roof.eave + 0.3, z), P(0, roof.ridge, z), 0.6); // rafters
    TrussBeam(kit, P(half, roof.eave + 0.3, z), P(0, roof.ridge, z), 0.6);
    for (const x of [-12, -6, 0, 6, 12]) TrussBeam(kit, P(x, roof.eave + roof.tieDepth / 2, z), P(x, roofY(x) - 0.2, z), 0.3);
    for (const s of [-1, 1]) for (const x of [6, 12]) {
      TrussBeam(kit, P(s * x, roof.eave + roof.tieDepth / 2, z), P(s * (x - 6), roofY(x - 6) - 0.3, z), 0.25);
    }
  }
  TrussBeam(kit, P(0, roof.ridge, roof.front), P(0, roof.ridge, roof.back), 0.6); // ridge
  for (const s of [-1, 1]) {
    TrussBeam(kit, P(s * half, roof.eave, roof.front), P(s * half, roof.eave, roof.back), 0.8); // eaves
    TrussBeam(kit, P(s * 9, roofY(9), roof.front), P(s * 9, roofY(9), roof.back), 0.4); // purlins
    TrussBeam(kit, P(s * half, roof.eave + 0.3, roof.front), P(0, roof.ridge, roof.back), 0.3); // bracing
    TrussBeam(kit, P(s * half, roof.eave + 0.3, roof.back), P(0, roof.ridge, roof.front), 0.3);
    for (const z of towers.z) TrussTower(kit, P(s * towers.x, 0, z), towers.height, towers.size);
    TrussTower(kit, P(s * legs.x, deck.h, legs.z), roof.eave - roof.tieDepth / 2 - deck.h, legs.size);
    TrussTower(kit, P(s * delay.x, 0, delay.z), delay.height, delay.size); // scaffold delay towers
  }
  const trussMat = new THREE.MeshStandardMaterial({ color: C.truss, metalness: 0.35, roughness: 0.4 });
  const truss = buildTruss(kit, trussMat);

  // ── neon ──
  const neon = new NeonKit();
  const rw = runway.w / 2;
  for (const s of [-1, 1]) {
    // Red along the deck front, stepping down to the runway.
    NeonLine(neon, straight(P(s * deck.w / 2, deck.h, 0.03), P(s * (rw + 0.05), deck.h, 0.03), 6), C.red);
    NeonLine(neon, straight(P(s * (rw + 0.05), deck.h, 0.03), P(s * (rw + 0.05), runway.h, 0.03), 2), C.red);
    // Runway edges, dim white.
    NeonLine(neon, straight(P(s * rw, runway.h + 0.02, 0.05), P(s * rw, runway.h + 0.02, runway.length - runway.platformR * 2 + 0.4), 4), C.white, 0.05);
  }
  const ring = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    return P(Math.cos(a) * (runway.platformR + 0.03), runway.h, runway.length - runway.platformR + Math.sin(a) * (runway.platformR + 0.03));
  });
  NeonLine(neon, ring, C.red, 0.08, true);
  ArchOutlines(neon, arch.w, arch.h, arch.outlineGap, C.green, (x, y) => P(x, deck.h + y, arch.z + 0.05));

  // Wings: neon rows (with small kinks, as in the photo) in front of two rows of LED columns, and a purple strip.
  const columns: Column[] = [];
  for (const s of [-1, 1]) {
    wings.rows.forEach((h, i) => {
      const pts: THREE.Vector3[] = [];
      for (let x = wings.inner; x <= wings.outer + 0.01; x += 2.6) {
        const kink = x > wings.inner && x < wings.outer - 1 && rand() < 0.35 ? (rand() - 0.5) * 0.5 : 0;
        pts.push(P(s * x, h + kink, wingZ(x) + 0.45));
      }
      NeonLine(neon, pts, i % 2 === 0 ? C.red : C.green, 0.13);
    });
    NeonLine(neon, straight(P(s * (deck.w / 2), 0.25, wingZ(deck.w / 2) + 0.7), P(s * wings.outer, 0.25, wingZ(wings.outer) + 0.7), 8), C.purple, 0.14);

    for (const row of [0, 1]) {
      let x = wings.inner + 0.2 + rand() * 0.6;
      let k = 0;
      while (x < wings.outer) {
        const w = wings.colWidth[0] + rand() * (wings.colWidth[1] - wings.colWidth[0]);
        const cx = x + w / 2;
        const z = wingZ(cx) - 0.15 - row * wings.backRow;
        const floating = rand() < wings.floating;
        let h = wings.colHeight[0] + rand() * (wings.colHeight[1] - wings.colHeight[0]);
        const base = groundY(s * cx, z) + (floating ? 1.6 + rand() * 3 : 0);
        if (floating) h = Math.min(h, 5.5);
        const slope = (2 * wings.bend * Math.min(1, (cx - wings.inner) / (wings.outer - wings.inner))) / (wings.outer - wings.inner);
        if (!mobile || k % 2 === 0) {
          LedColumn(columns, { x: s * cx, y: base, z: ORIGIN_Z + z, w, h, d: wings.colDepth, turn: -s * Math.atan(slope), seed: rand() });
        }
        k++;
        x += w + 0.25 + rand() * 1.5;
      }
    }
  }
  const neonBuilt = buildNeon(neon, { [C.white]: 0.7, [C.purple]: 1.9, [C.green]: 1.25 });
  const led = buildLedColumns(columns, C.cyan, L.glow.led);

  // ── lamps: under the front eave truss, and on the delay towers ──
  const lampPos: THREE.Vector3[] = [];
  for (let i = 0; i < L.fixtures; i++) lampPos.push(P(-half + 2 + (i * (roof.span - 4)) / (L.fixtures - 1), roof.eave - roof.tieDepth / 2 - 0.3, roof.front + 0.3));
  for (const s of [-1, 1]) for (let i = 0; i < delay.lamps; i++) lampPos.push(P(s * delay.x + (i % 3 - 1) * 0.6, delay.height + 0.45 + Math.floor(i / 3) * 0.5, delay.z - 0.8));
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.9, 1.7), toneMapped: false });
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 10, 6), lampMat, lampPos.length);
  lampPos.forEach((p, i) => lamps.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  lamps.computeBoundingSphere();

  // ── sign ──
  const signArt = NeonSign('চলো বাংলাদেশ', sign);
  const signMat = new THREE.MeshBasicMaterial({
    map: signArt.texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    color: new THREE.Color(L.glow.sign, L.glow.sign, L.glow.sign),
  });

  // ── pyro and smoke ──
  const fans: Fountain[] = L.pyro.fans.map((x) => ({
    origin: P(x, roofY(x) + 0.4, roof.front), direction: new THREE.Vector3(Math.sign(x) * 0.12, 1, 0).normalize(), spread: 0.5, streams: 5,
  }));
  const cross: Fountain[] = [-1, 1].map((s) => ({
    origin: P(s * L.pyro.cross, roofY(L.pyro.cross) + 0.4, roof.front), direction: new THREE.Vector3(-s * 0.42, 1, 0.05).normalize(), spread: 0, streams: 1,
  }));
  const pyroFan = PyroFountain(fans, mobile ? L.sparks.fan / 2 : L.sparks.fan, rand);
  const pyroCross = PyroFountain(cross, mobile ? L.sparks.cross / 2 : L.sparks.cross, rand);
  const smoke = SmokeJet(L.smoke.map((x) => P(x, deck.h, 0.6)), mobile ? 24 : 40, rand);

  return { truss, trussMat, neon: neonBuilt, led, lamps, lampMat, signArt, signMat, pyroFan, pyroCross, smoke };
}

export function Stage({ available }: { available: Set<string> }) {
  const mobile = useMemo(() => isMobileView(), []);
  const built = useMemo(() => buildStage(mobile, available.has(BRAND.sign) ? BRAND.sign : null), [mobile, available]);
  const screen = useMemo(() => ({ ...buildScreen(mobile), state: { key: '', dirty: true } }), [mobile]);
  const archGeo = useMemo(() => ArchScreen(L.arch.w, L.arch.h), []);
  const flare = useMemo(() => glowMaterial('#ffffff', 0), []);
  const wash = useMemo(() => [-1, 1].map((s) => {
    // Warm front wash from the front-of-house towers, so the truss reads as silver metal against the sky. A point
    // light with no falloff (rather than a spotlight) does the same job here and keeps the bundle smaller.
    const light = new THREE.PointLight(C.wash, L.light.wash, 0, 0);
    light.position.copy(P(s * 14, 18, 30));
    return light;
  }), []);
  const stageLight = useMemo(() => new THREE.PointLight('#ffffff', L.light.stage, 30, 1.6), []);
  const crowdLight = useMemo(() => new THREE.PointLight('#ffffff', 60, 40, 1.8), []);
  const mood = useMemo(() => new THREE.Color(), []);
  const cue = useMemo(() => ({ band: -1, ending: -1e9, arrival: false, start: -1, pyroAt: -1e9, dim: 1, show: 0 }), []);
  // Colours while the members are on stage (LAYOUT.show).
  const show = useMemo(() => ({
    neon: { [C.green]: new THREE.Color(L.show.green), [C.red]: new THREE.Color(L.show.red) },
    ledFrom: new THREE.Color(C.cyan).multiplyScalar(L.glow.led),
    ledTo: new THREE.Color(L.show.led).multiplyScalar(L.show.ledLevel),
    deck: new THREE.Color(L.show.deck),
  }), []);
  // ?pyro (dev server only): the full show, repeating, for review shots. A build-time constant in production.
  const review = process.env.NODE_ENV !== 'production' && new URLSearchParams(window.location.search).has('pyro');
  const { size, viewport, gl } = useThree();
  // Both screen pictures get their place on the graphics card before the show starts.
  useEffect(() => { screen.textures.forEach((x) => { x.needsUpdate = true; gl.initTexture(x); }); screen.state.dirty = true; }, [screen, gl]);

  // Fonts and the official logo first (the screen and the sign draw them), then redraw.
  useEffect(() => {
    let live = true;
    Promise.all([loadFonts(), loadImage(BRAND.screen, available)]).then(() => {
      if (!live) return;
      screen.state.dirty = true;
      built.signArt.redraw();
    });
    return () => { live = false; };
  }, [screen, built, available]);

  useEffect(() => () => screen.dispose(), [screen]);
  useEffect(() => () => {
    built.truss.mesh.geometry.dispose();
    built.led.mesh.geometry.dispose();
    built.led.material.dispose();
    for (const m of built.neon.meshes) m.geometry.dispose();
  }, [built]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const { neon, led, lampMat, pyroFan, pyroCross, smoke } = built;

    // The band screen: drawn once per change, then cross-faded by its shader.
    const s = screen.state;
    const key = `${xp.phase}:${xp.band}`;
    if (key !== s.key) {
      if (s.key) screen.swap(); // nothing to fade from on the very first picture
      s.key = key;
      s.dirty = true;
      Promise.all([preloadBand(xp.bands[xp.band], available), preloadBand(xp.bands[xp.band + 1], available)]).then(() => { s.dirty = true; });
    }
    if (s.dirty) {
      s.dirty = false;
      const v = screenView();
      const face = screen.face();
      drawScreen(screen.content.getContext('2d')!, v);
      composeArch(face.ctx, screen.content, v);
      face.texture.needsUpdate = true;
    }
    screen.shared.uMix.value = Math.min(1, screen.shared.uMix.value + Math.min(dt, 0.05) / XP.screenFade);
    screen.shared.uTime.value = t;

    // Cues: a small burst on arrival, the full show on every band change, repeating at the ending.
    if (cue.start < 0) cue.start = t;
    const fire = (dur: number, amount: number, crossToo: boolean, smokeToo = true) => {
      pyroFan.fire(t, dur, amount);
      if (crossToo) pyroCross.fire(t, dur, amount);
      if (smokeToo) smoke.fire(t, dur, 1);
    };
    if (!cue.arrival && xp.ready && t - cue.start > 1.2) { cue.arrival = true; fire(L.cues.arrival, 0.35, false); }
    // ?pyro (dev server only, for review shots): the full show, repeating.
    if (review && t - cue.ending > L.cues.endingEvery && xp.phase !== 'ending') { cue.ending = t; fire(L.cues.ending, 1, true); }
    if (xp.band >= 0 && xp.band !== cue.band && xp.phase !== 'ending') { cue.band = xp.band; fire(L.cues.band, 1, true, false); } // no white smoke in front of the band
    if (xp.band < 0) cue.band = -1;
    if (xp.phase === 'ending' && t - cue.ending > L.cues.endingEvery) { cue.ending = t; fire(L.cues.ending, 1, true); }
    if (xp.phase !== 'ending' && !review) cue.ending = -1e9;
    // The band's members are all on stage (lineup/Lineup.tsx): the full show again.
    if (xp.pyroAt !== cue.pyroAt) { if (cue.pyroAt > -1e9) fire(L.cues.band, 1, true, false); cue.pyroAt = xp.pyroAt; }
    for (const m of [pyroFan.material, pyroCross.material, smoke.material]) m.uniforms.uTime.value = t;
    smoke.material.uniforms.uPx.value = (size.height * viewport.dpr) / (2 * Math.tan(((state.camera as THREE.PerspectiveCamera).fov * Math.PI) / 360));

    // Beat: neon and LED columns pulse softly to the band's tempo and flash together when a band comes on.
    const bpm = xp.band >= 0 ? L.bpm.bands[xp.band % L.bpm.bands.length] : L.bpm.idle;
    const beat = Math.pow(1 - ((t * bpm) / 60) % 1, 3);
    const b = burst();
    const ending = xp.phase === 'ending' ? 0.5 + 0.5 * Math.sin(t * Math.PI * 4) : 0;
    // Dimmed while a band's members come on stage; the LED wall keeps enough light for the band's logo.
    cue.dim = damp(cue.dim, xp.stageDim, xp.stageDim < 1 ? 5 : 3, dt);
    const dim = cue.dim;
    cue.show = damp(cue.show, xp.phase === 'members' ? 1 : 0, 2.5, dt);
    setNeonLevel(neon, (0.88 + 0.16 * beat + b * 1.1 - ending * 0.12) * dim, show.neon, cue.show);
    (led.material.uniforms.uColor.value as THREE.Color).copy(show.ledFrom).lerp(show.ledTo, cue.show);
    led.material.uniforms.uLevel.value = (0.9 + 0.1 * beat + b * 0.7 + ending * 0.2) * (0.55 + 0.45 * dim);
    led.material.uniforms.uTime.value = t;

    (screen.reflection.uniforms.uEdge.value as THREE.Color).set(C.green).lerp(show.neon[C.green], cue.show).multiplyScalar(dim);

    const level = (1 + b * 2.2 + ending * 0.9) * dim;
    lampMat.color.setRGB(2 * level, 1.9 * level, 1.7 * level);
    flare.uniforms.uOpacity.value = b * 0.9;
    moodTarget(mood);
    mood.lerp(show.deck, cue.show * 0.8);
    stageLight.color.lerp(mood, 1 - Math.exp(-2 * dt));
    stageLight.intensity = L.light.stage * level;
    crowdLight.color.lerp(mood, 1 - Math.exp(-2 * dt));
  });

  const { deck, runway, arch, sign } = L;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -10]} material={ground}>
        <planeGeometry args={[180, 180]} />
      </mesh>

      {/* front barrier with a lit top edge */}
      <mesh position={[0, 0.55, STAGE.barrierZ]} material={dark}><boxGeometry args={[34, 1.1, 0.25]} /></mesh>
      <mesh position={[0, 1.12, STAGE.barrierZ]}>
        <boxGeometry args={[34, 0.05, 0.27]} />
        <meshBasicMaterial color={new THREE.Color(0.55, 0.55, 0.6)} toneMapped={false} />
      </mesh>

      {/* deck, runway, round platform */}
      <mesh position={P(0, deck.h / 2, -deck.d / 2)} material={deckMat}><boxGeometry args={[deck.w, deck.h, deck.d]} /></mesh>
      <mesh position={P(0, runway.h / 2, (runway.length - runway.platformR) / 2)} material={runwayMat}>
        <boxGeometry args={[runway.w, runway.h, runway.length - runway.platformR]} />
      </mesh>
      <mesh position={P(0, runway.h / 2, runway.length - runway.platformR)} material={runwayMat}>
        <cylinderGeometry args={[runway.platformR, runway.platformR, runway.h, 40]} />
      </mesh>

      {/* arch LED screen: the band screen (front), dark behind */}
      <mesh geometry={archGeo} position={P(0, deck.h, arch.z)} material={screen.material} />
      {/* its reflection in the deck, under everything that stands there */}
      <mesh position={P(0, deck.h + 0.006, arch.z / 2)} rotation-x={-Math.PI / 2} material={screen.reflection} renderOrder={-1}>
        <planeGeometry args={[deck.w, -arch.z]} />
      </mesh>
      <mesh geometry={archGeo} position={P(0, deck.h, arch.z - 0.05)} material={archBack} />

      <mesh position={P(0, sign.y, sign.z)} material={built.signMat}><planeGeometry args={[sign.width, sign.width / built.signArt.aspect]} /></mesh>

      <primitive object={built.truss.mesh} />
      <primitive object={built.truss.plates} />
      {built.neon.meshes.map((m, i) => <primitive key={i} object={m} />)}
      <primitive object={built.led.mesh} />
      <primitive object={built.lamps} />
      <primitive object={built.pyroFan.object} />
      <primitive object={built.pyroCross.object} />
      <primitive object={built.smoke.object} />

      {/* light burst at the stage lip when a band comes on */}
      <mesh position={P(0, 6, 0.5)} material={flare}><planeGeometry args={[46, 20]} /></mesh>

      <ambientLight intensity={0.12} />
      <primitive object={stageLight} position={P(0, 7, -2)} />
      <primitive object={crowdLight} position={[0, 9, -12]} />
      {wash.map((l, i) => <primitive key={i} object={l} />)}
    </group>
  );
}
