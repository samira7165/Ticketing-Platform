'use client';

// The band on stage: on a band's scroll step its members rise one by one through the deck, each under a
// spotlight, in a real line-up (see MEMBERS_PLAN.md and XP.lineup for every number). Each member is, in order of
// preference: a Gaussian splat (real 3D; desktop on a fast connection), a looping cut-out video, a cut-out photo, or a
// dark silhouette. Photos and videos are upright billboards (turned about Y only) lit by the stage; splats are tinted
// by the same light. Loaded lazily inside the canvas once the stage shows. Reads xp.phase / xp.band; writes the stage
// light level, a pyro cue, the camera framing and the look-around limit to xp, and each member's screen position to
// lineup/store.ts (for the labels and hit areas).
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { XP } from '@/lib/experience';
import { memberCount, type Band, type BandMember } from '@/lib/event';
import { xp } from '../state';
import { beamMaterial, glowMaterial } from '../scene/shaders';
import { isMobileView, moodTarget } from '../scene/layout';
import { DECK_Y, RISER, lineupFraming, lineupSlots, type Slot } from './layout';
import { disposePhotosExcept, GROUND, groundOf, hazeMaterial, loadPhoto, photoNow, shadowMaterial, silhouette, standeeMaterial, uploads } from './standee';
import { buildInstruments, disposeInstruments, instrumentMaterial, type Prop } from './instruments';
import { clipSource, closeClip, openClip, type Clip } from './clips';
import type { Splat } from './splats';
import { emit, lineup } from './store';

const L = XP.lineup;
const MAX = 10;
const SPARKS = 14;
const CONE = 6.5;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutBack = (p: number) => { const c = L.overshoot; const q = p - 1; return 1 + (c + 1) * q * q * q + c * q * q; };
const easeIn = (p: number) => p * p * p;
/** A member's real height, within the range real people on a stage read as. */
const personHeight = (m: BandMember) => m.group?.height ?? THREE.MathUtils.clamp(m.height ?? L.person.height, L.person.min, L.person.max);
/** The still image for a member: the video's poster frame when there is one, else the photo. */
const still = (m: BandMember) => m.video?.poster ?? m.photo;

type Media = 'none' | 'splat' | 'video' | 'photo' | 'silhouette';
type Rig = {
  root: THREE.Group; body: THREE.Group; standee: THREE.Mesh; mat: THREE.ShaderMaterial;
  cone: THREE.Mesh; coneMat: THREE.ShaderMaterial; pool: THREE.Mesh; poolMat: THREE.ShaderMaterial;
  shadow: THREE.Mesh; shadowMat: THREE.ShaderMaterial; puff: THREE.Mesh; puffMat: THREE.ShaderMaterial;
  /** Contact shadows and reflection under a group photo. */
  ground: THREE.Mesh; groundMat: THREE.MeshBasicMaterial;
  slot: Slot | null; media: Media; aspect: number; scale: number; height: number;
  clip: Clip | null; splat: Splat | null; wantsSplat: boolean;
};

let blankMap: THREE.DataTexture | null = null;
function blank() {
  if (!blankMap) { blankMap = new THREE.DataTexture(new Uint8Array(4), 1, 1); blankMap.colorSpace = THREE.SRGBColorSpace; blankMap.needsUpdate = true; }
  return blankMap;
}

function rigs(flat: THREE.BufferGeometry, cone: THREE.BufferGeometry, disc: THREE.BufferGeometry) {
  return Array.from({ length: MAX }, (): Rig => {
    const root = new THREE.Group();
    const body = new THREE.Group();
    const mat = standeeMaterial();
    const standee = new THREE.Mesh(flat, mat);
    body.add(standee);
    const coneMat = beamMaterial(CONE);
    const coneMesh = new THREE.Mesh(cone, coneMat);
    coneMesh.position.y = CONE;
    coneMesh.frustumCulled = false;
    const poolMat = glowMaterial('#ffffff', 0);
    const pool = new THREE.Mesh(disc, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.02;
    pool.scale.set(2.2, 2.2, 1);
    const shadowMat = shadowMaterial();
    const shadow = new THREE.Mesh(disc, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    shadow.scale.set(0.95, 0.5, 1);
    const puffMat = glowMaterial('#ffffff', 0);
    const puff = new THREE.Mesh(disc, puffMat);
    puff.position.y = 0.35;
    // Drawn flat over the floor (no depth test), after the light pool and before the people.
    // Always has a map, so putting a band's own on later doesn't need a new shader.
    const groundMat = new THREE.MeshBasicMaterial({ map: blank(), transparent: true, depthTest: false, depthWrite: false, fog: false });
    const ground = new THREE.Mesh(flat, groundMat);
    ground.visible = false;
    ground.renderOrder = 1;
    root.add(body, coneMesh, pool, shadow, puff, ground);
    root.visible = false;
    return {
      root, body, standee, mat, cone: coneMesh, coneMat, pool, poolMat, shadow, shadowMat, puff, puffMat, ground, groundMat,
      slot: null, media: 'none', aspect: 0.5, scale: 1, height: L.person.height, clip: null, splat: null, wantsSplat: false,
    };
  });
}

/** Splats only where they'll run well: a desktop-class screen on a fast connection that hasn't asked to save data. */
function splatsAllowed(mobile: boolean) {
  if (mobile) return false;
  const c = (navigator as Navigator & { connection?: { effectiveType?: string; saveData?: boolean } }).connection;
  return !c?.saveData && (c?.effectiveType ?? '4g') === '4g';
}

export default function Lineup({ available }: { available: Set<string> }) {
  const { camera, size, gl, scene } = useThree();
  const mobile = useMemo(() => isMobileView(), []);
  const reduce = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const geo = useMemo(() => ({
    flat: new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0),
    deep: new THREE.PlaneGeometry(1, 1, 64, 128).translate(0, 0.5, 0),
    cone: new THREE.CylinderGeometry(0.08, 0.8, CONE, 18, 1, true).translate(0, -CONE / 2, 0),
    disc: new THREE.PlaneGeometry(1, 1),
  }), []);
  const pool = useMemo(() => rigs(geo.flat, geo.cone, geo.disc), [geo]);
  const haze = useMemo(() => {
    const m = hazeMaterial();
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), m);
    mesh.visible = false;
    return { mesh, m };
  }, []);
  // The band's instruments (instruments.ts), rebuilt for each band.
  const props = useMemo(() => {
    const group = new THREE.Group();
    group.visible = false;
    return { group, list: [] as Prop[] };
  }, []);
  // One hidden mesh per material that comes and goes with a band. The graphics card frees a shader when its last user
  // is gone and would compile it again for the next band (a visible freeze), so these keep them.
  const keep = useMemo(() => {
    const g = new THREE.Group();
    g.visible = false;
    const box = new THREE.BoxGeometry(0.01, 0.01, 0.01);
    box.setAttribute('color', new THREE.BufferAttribute(new Float32Array(box.getAttribute('position').count * 3), 3));
    g.add(new THREE.Mesh(box, instrumentMaterial), new THREE.Mesh(geo.disc, shadowMaterial()));
    return g;
  }, [geo]);
  const sparks = useMemo(() => {
    const n = MAX * SPARKS;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.8 + Math.random() * 1.6;
      vel.set([Math.cos(a) * s, 2.2 + Math.random() * 2.4, Math.sin(a) * s * 0.6], i * 3);
    }
    const m = new THREE.PointsMaterial({ size: 0.07, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const points = new THREE.Points(g, m);
    points.frustumCulled = false;
    points.visible = false;
    return { points, vel };
  }, []);
  // The machine: which band is on stage, and since when it has been entering or leaving.
  const st = useRef({ band: -1, mode: 'idle' as 'idle' | 'enter' | 'leave', t0: 0, done: false, loadedFor: -2, slots: [] as Slot[], portrait: false });
  // The splat module (and Spark with it), once a band with a splat member comes on.
  const splatLib = useRef<typeof import('./splats') | null>(null);
  const splatLoading = useRef(false);
  const tmp = useMemo(() => ({
    v: new THREE.Vector3(), w: new THREE.Vector3(), white: new THREE.Color('#ffffff'), band: new THREE.Color(), c: new THREE.Color(),
    mood: new THREE.Color(), amb: new THREE.Color(), light: new THREE.Color(), none: new THREE.Color(0, 0, 0), floor: new THREE.Color(L.group.floor),
  }), []);

  /** Stops and frees a rig's video and splat. */
  const release = (r: Rig) => {
    if (r.clip) { closeClip(r.clip); r.clip = null; }
    if (r.splat) { splatLib.current?.closeSplat(r.splat); r.splat = null; }
    r.wantsSplat = false;
    r.media = 'none';
  };

  useEffect(() => () => {
    for (const r of pool) { release(r); r.mat.dispose(); r.coneMat.dispose(); r.poolMat.dispose(); r.shadowMat.dispose(); r.puffMat.dispose(); r.groundMat.dispose(); }
    Object.values(geo).forEach((g) => g.dispose());
    props.group.clear();
    disposeInstruments(props.list);
    props.list = [];
    sparks.points.geometry.dispose();
    xp.stageDim = 1; xp.beamsHold = false; xp.framing = null; xp.lookClamp = 0; xp.splatsOn = false;
    lineup.band = -1; emit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, geo, props, sparks]);

  const portraitNow = () => size.height > size.width;

  /** Puts a band's members on the rigs (positions, media) and builds its props. */
  function cast(band: Band) {
    const s = st.current;
    s.portrait = portraitNow();
    s.slots = lineupSlots(band.members, s.portrait).slice(0, MAX);
    const splats = splatsAllowed(mobile);
    pool.forEach((r, i) => {
      const slot = s.slots[i] ?? null;
      const prev = r.slot ? band.members[r.slot.member] : null;
      const same = !!slot && r.slot?.member === slot.member && prev === band.members[slot.member];
      if (!same) release(r);
      r.slot = slot;
      r.root.visible = !!slot;
      if (!slot) return;
      r.root.position.set(slot.x, slot.y, slot.z);
      if (same) return; // re-spaced after turning the phone: keep what's playing
      const m = band.members[slot.member];
      r.height = personHeight(m);
      // A group photo gets a spotlight, light pool and shadow as wide as the group.
      const wide = slot.width;
      r.cone.scale.x = wide ? wide / 1.6 : 1;
      r.pool.scale.set(wide ? wide + 3.6 : 2.2, wide ? 5 : 2.2, 1);
      r.shadow.scale.x = 0.95;
      r.shadow.visible = !wide; // a group has a shadow under each shoe instead (groundOf)
      r.standee.renderOrder = wide ? 2 : 0;
      r.mat.uniforms.uContrast.value = wide ? 1 : 1.08;
      r.mat.uniforms.uLift.value = wide ? L.group.lift : 1;
      r.mat.uniforms.uRig.value = wide ? 1 : 0;
      r.wantsSplat = splats && !!m.splat && available.has(m.splat);
      const src = clipSource(m, available, mobile);
      if (src) r.clip = openClip(src);
    });
    if (pool.some((r) => r.wantsSplat) && !splatLib.current && !splatLoading.current) {
      splatLoading.current = true;
      void import('./splats').then((lib) => { lib.ensureSpark(gl, scene); splatLib.current = lib; }, () => { splatLoading.current = false; });
    }
    props.group.clear();
    disposeInstruments(props.list);
    props.list = buildInstruments(s.slots, memberCount(band.members), band.color, DECK_Y, RISER, s.portrait);
    for (const p of props.list) { props.group.add(p.mesh); if (p.shadow) props.group.add(p.shadow); }
    lineup.screen = band.members.map(() => ({ x: 0, top: 0, bottom: 0, half: 0, shown: 0, drums: false, order: 0 }));
    for (const slot of s.slots) Object.assign(lineup.screen[slot.member], { drums: slot.drums, order: slot.order });
    const row = s.slots.filter((q) => !q.drums);
    const half = (q: Slot) => (q.width ?? 0) / 2;
    const w = (row.length ? Math.max(...row.map((q) => q.x + half(q))) - Math.min(...row.map((q) => q.x - half(q))) : 0) + 4;
    haze.mesh.scale.set(w, 0.9, 1);
    haze.mesh.position.set(0, DECK_Y, Math.max(...s.slots.map((q) => q.z)) + 0.7);
  }

  /** The best media a rig has ready right now: splat → video → photo (or poster) → silhouette. */
  function bestMedia(r: Rig, m: BandMember): Media {
    if (r.splat?.ready) return 'splat';
    if (r.clip?.ready && !r.clip.failed) return 'video';
    if (photoNow(still(m), available)) return 'photo';
    return 'silhouette';
  }

  /** Shows a rig's member as `media`, sized to their real height with the feet exactly on the deck. */
  function dress(r: Rig, m: BandMember, media: Media) {
    if (!r.slot) return;
    r.media = media;
    r.standee.visible = media !== 'splat';
    if (r.splat) r.splat.mesh.visible = media === 'splat';
    if (media === 'splat') return;
    let pad = 0;
    r.standee.geometry = geo.flat;
    r.mat.uniforms.uDepthAmt.value = 0;
    r.mat.uniforms.uSrgb.value = media === 'video' ? 1 : 0;
    if (media === 'video' && r.clip) {
      r.mat.uniforms.uMap.value = r.clip.texture;
      r.mat.uniforms.uTexel.value.copy(r.clip.texel);
      r.aspect = r.clip.aspect;
      pad = 20 / 1600; // prepare-member-video.mjs pads 20 px at 1600 px (the 720 px copy is that, scaled)
    } else if (media === 'photo') {
      const photo = photoNow(still(m), available)!;
      r.mat.uniforms.uMap.value = photo.texture;
      r.mat.uniforms.uTexel.value.copy(photo.texel);
      const deep = !!photo.depth && !mobile;
      r.standee.geometry = deep ? geo.deep : geo.flat;
      r.mat.uniforms.uDepth.value = deep ? photo.depth : null;
      r.mat.uniforms.uDepthAmt.value = deep ? L.depth : 0;
      r.aspect = photo.aspect;
      pad = photo.pad;
    } else {
      r.mat.uniforms.uMap.value = silhouette(r.slot.role);
      r.mat.uniforms.uTexel.value.set(1 / 256, 1 / 512);
      r.aspect = 0.5;
    }
    // The image is the person plus `pad` of empty space above and below: scale so the person is r.height tall.
    const h = r.height / (1 - 2 * pad);
    r.standee.scale.set(h * r.aspect, h, 1);
    r.standee.position.y = -h * pad;
    const photo = r.slot.width && media === 'photo' ? photoNow(still(m), available) : null;
    r.ground.visible = !!photo;
    if (photo) {
      r.groundMat.map = groundOf(photo);
      r.ground.scale.set(h * r.aspect * (1 + 2 * GROUND.side), h * (GROUND.to - GROUND.from), 1);
      r.ground.position.y = h * (1 - GROUND.to) - h * pad;
    }
  }

  // Rehearse the first band while the visitor is still in the crowd: put it on stage with its real photo and
  // instruments, compile in the background, draw it once into a tiny picture nobody sees (the same kind the scene is
  // really drawn to, scene/Effects.tsx), and clear the stage again. Graphics drivers only finish a shader when it is
  // first drawn with, so without this the first band comes on with a visible freeze.
  useEffect(() => {
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: mobile ? 0 : XP.smoothEdges });
    let live = true;
    const free = () => live && st.current.mode === 'idle' && xp.phase !== 'members';
    const into = (fn: () => void) => { const before = gl.getRenderTarget(); gl.setRenderTarget(target); fn(); gl.setRenderTarget(before); };
    const id = window.setTimeout(async () => {
      const band = xp.bands[0];
      if (!band) return;
      try {
        await Promise.all(band.members.map((m) => loadPhoto(still(m), m.depth, available, mobile ? L.texture.mobile : L.texture.desktop, !mobile)));
        if (!free()) return;
        let compiled: Promise<unknown> = Promise.resolve();
        into(() => { compiled = gl.compileAsync(scene, camera); });
        await compiled;
      } catch { return; }
      if (!free()) return;
      cast(band);
      for (const r of pool) if (r.slot) dress(r, band.members[r.slot.member], bestMedia(r, band.members[r.slot.member]));
      const was: [THREE.Object3D, boolean, boolean][] = [];
      scene.traverse((o) => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
      into(() => gl.render(scene, camera));
      for (const [o, visible, culled] of was) { o.visible = visible; o.frustumCulled = culled; }
      for (const r of pool) { release(r); r.root.visible = false; r.slot = null; }
      props.group.visible = false;
    }, 60);
    return () => { live = false; window.clearTimeout(id); target.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, mobile, available, pool, props]);

  useFrame((_, delta) => {
    const s = st.current;
    const now = performance.now() / 1000;
    const bands = xp.bands;

    // Stills: the current and the next band only; everything older is freed.
    if (xp.band !== s.loadedFor) {
      s.loadedFor = xp.band;
      const keep = new Set<string>();
      for (const b of [bands[xp.band], bands[xp.band + 1], bands[s.band]]) {
        for (const m of b?.members ?? []) {
          keep.add(still(m));
          void loadPhoto(still(m), m.depth, available, mobile ? L.texture.mobile : L.texture.desktop, !mobile);
        }
      }
      disposePhotosExcept(keep);
    }

    // The next band's photo goes to the graphics card (and its floor shadows are drawn) while nothing is moving on stage.
    if (uploads.length && (s.mode === 'idle' ? xp.phase !== 'members' : s.mode === 'enter' && now - s.t0 > 2.2)) {
      const next = uploads.shift()!;
      gl.initTexture(next.texture);
      gl.initTexture(groundOf(next));
    }

    const want = xp.phase === 'members' && xp.band >= 0 ? xp.band : -1;
    if (s.mode !== 'leave' && s.band >= 0 && want !== s.band) {
      s.mode = 'leave';
      s.t0 = now;
      // Straight on to the next band: the stage stays dim in between, with no flash.
      if (want < 0) { xp.stageDim = 1; xp.beamsHold = false; }
    }
    if (s.mode === 'idle' && want >= 0 && bands[want]) {
      s.band = want;
      s.mode = 'enter';
      s.t0 = now;
      s.done = false;
      cast(bands[want]);
      lineup.band = want;
      emit();
      if (!reduce) { xp.stageDim = L.dimTo; xp.beamsHold = true; }
    }
    if (s.mode === 'idle') {
      if (xp.framing) xp.framing = null;
      xp.lookClamp = 0;
      return;
    }
    const band = bands[s.band];
    if (!band) return;
    if (s.portrait !== portraitNow()) cast(band); // turned the phone: re-space the line-up

    const n = s.slots.length;
    const age = now - s.t0;
    tmp.band.set(band.color);
    moodTarget(tmp.mood);
    tmp.amb.copy(tmp.mood).multiplyScalar(L.ambient * xp.stageDim);
    const cam = camera as THREE.PerspectiveCamera;
    let allGone = s.mode === 'leave';
    let lastDone = true;
    let sparksOn = false;
    let flat = false;
    let splatsOn = false;
    const sp = sparks.points.geometry.attributes.position as THREE.BufferAttribute;
    const sc = sparks.points.geometry.attributes.color as THREE.BufferAttribute;
    const lib = splatLib.current;

    for (let i = 0; i < MAX; i++) {
      const r = pool[i];
      const slot = r.slot;
      if (!slot) continue;
      const m = band.members[slot.member];
      if (r.wantsSplat && lib && !r.splat) { r.splat = lib.openSplat(m.splat!, r.height, m.splatUp ?? '-y'); r.body.add(r.splat.mesh); }
      if (r.splat?.failed) { r.wantsSplat = false; lib?.closeSplat(r.splat); r.splat = null; }
      if (r.clip?.failed) { closeClip(r.clip); r.clip = null; }
      const media = bestMedia(r, m);
      if (media !== r.media) dress(r, m, media);
      if (media === 'splat') splatsOn = true; else flat = true;

      // Progress of this member: rise (0–1+), spotlight on, warmth, and the exit sink.
      let rise: number;
      let spot: number;
      let warm: number;
      let local = 0;
      if (s.mode === 'enter') {
        local = reduce ? age : age - L.enterDelay - slot.order * L.stagger;
        if (reduce) { rise = 1; spot = clamp01(age / 0.4); warm = spot; }
        else {
          const p = clamp01(local / L.lift);
          rise = local < 0 ? 0 : easeOutBack(p);
          spot = local < 0 ? 0 : 1;
          warm = clamp01((local - L.lift) / L.warm);
        }
        if (reduce ? age < 0.4 : local < L.lift + 0.2) lastDone = false;
        allGone = false;
      } else {
        const out = age - (n - 1 - slot.order) * L.exitStagger;
        const p = clamp01(out / L.exitLift);
        rise = reduce ? 1 - p : 1 - easeIn(p);
        spot = 1 - p;
        warm = 1 - p;
        if (p < 1) allGone = false;
      }

      // Hover / keyboard focus / open card: brighter and a touch bigger; the others dim a little.
      const lit = lineup.hover >= 0 ? lineup.hover : lineup.selected;
      const hovered = lit === slot.member;
      const dimmed = lit >= 0 && !hovered;
      r.scale += ((hovered ? L.hoverScale : 1) - r.scale) * (1 - Math.exp(-12 * delta));
      r.body.scale.setScalar(r.scale);
      r.body.position.y = reduce ? 0 : -(r.height + 0.35) * (1 - rise);
      // Photos and videos: upright, turned to the camera about Y only. Splats are real 3D: they face the crowd.
      r.root.rotation.y = media === 'splat' ? 0 : Math.atan2(cam.position.x - slot.x, cam.position.z - slot.z);

      // The light on the member: their spotlight (white, warming to the band colour) plus the stage's mood colour.
      const focus = hovered ? 1.35 : dimmed ? L.dimOthers : 1;
      const group = !!slot.width;
      // Real footage keeps its own colours: only a hint of the band colour falls on a group photo.
      tmp.c.copy(tmp.white).lerp(tmp.band, warm * (group ? 0.12 : 0.85));
      tmp.light.copy(tmp.c).multiplyScalar((group ? L.group.light : L.light) * (0.3 + 0.7 * spot) * focus).add(group ? tmp.none : tmp.amb);
      const opacity = reduce ? (s.mode === 'enter' ? spot : rise) : 1;
      if (media === 'splat' && r.splat) lib?.lightSplat(r.splat, tmp.light, opacity);
      else {
        (r.mat.uniforms.uLight.value as THREE.Color).copy(tmp.light);
        r.mat.uniforms.uRimAmt.value = (media === 'silhouette' ? L.rim : 0) * warm * (dimmed ? 0.6 : 1);
        (r.mat.uniforms.uRim.value as THREE.Color).copy(tmp.band);
        r.mat.uniforms.uOpacity.value = opacity;
        // The rim is stronger on the side facing the nearest beam on the deck.
        let near = Infinity;
        for (let k = 0; k < xp.beamAimCount; k++) { const d = xp.beamAims[k] - slot.x; if (Math.abs(d) < Math.abs(near)) near = d; }
        r.mat.uniforms.uRimSide.value = Number.isFinite(near) ? THREE.MathUtils.clamp(near / 2.5, -1, 1) : 0;
      }
      (r.coneMat.uniforms.uColor.value as THREE.Color).copy(tmp.c);
      r.coneMat.uniforms.uIntensity.value = (group ? L.group.beam : 0.42) * spot * focus;
      (r.poolMat.uniforms.uColor.value as THREE.Color).copy(group ? tmp.floor : tmp.c);
      r.poolMat.uniforms.uOpacity.value = (group ? L.group.pool : 0.5) * spot * focus;
      r.shadowMat.uniforms.uOpacity.value = 0.75 * clamp01(rise);
      r.groundMat.opacity = clamp01((rise - 0.7) / 0.3) * opacity;

      // Smoke puff and sparks at the feet as the member comes up.
      const puffT = s.mode === 'enter' && !reduce ? (local - L.lift * 0.35) / 0.9 : -1;
      if (puffT > 0 && puffT < 1) {
        r.puff.visible = true;
        r.puff.scale.setScalar(0.5 + puffT * 1.6);
        r.puffMat.uniforms.uOpacity.value = 0.32 * (1 - puffT);
        (r.puffMat.uniforms.uColor.value as THREE.Color).copy(tmp.c);
      } else r.puff.visible = false;
      const sparkT = s.mode === 'enter' && !reduce ? local - L.lift * 0.35 : -1;
      for (let k = 0; k < SPARKS; k++) {
        const j = i * SPARKS + k;
        if (sparkT > 0 && sparkT < 0.8) {
          sparksOn = true;
          const vx = sparks.vel[j * 3], vy = sparks.vel[j * 3 + 1], vz = sparks.vel[j * 3 + 2];
          sp.setXYZ(j, slot.x + vx * sparkT, slot.y + 0.05 + vy * sparkT - 4.9 * sparkT * sparkT, slot.z + 0.2 + vz * sparkT);
          const f = 1 - sparkT / 0.8;
          sc.setXYZ(j, 2.4 * f, 1.7 * f, 0.9 * f);
        } else sc.setXYZ(j, 0, 0, 0);
      }

      // Where this member is on screen, for the labels and hit areas.
      const out = lineup.screen[slot.member];
      if (out) {
        const top = slot.y + r.body.position.y + r.height * r.scale;
        tmp.v.set(slot.x, top, slot.z).project(cam);
        tmp.w.set(slot.x, slot.y, slot.z).project(cam);
        out.x = (tmp.w.x * 0.5 + 0.5) * size.width;
        out.top = (-tmp.v.y * 0.5 + 0.5) * size.height;
        out.bottom = (-tmp.w.y * 0.5 + 0.5) * size.height;
        // Half the member's width on screen, from their full standing height in pixels.
        const fullTop = (-tmp.v.set(slot.x, slot.y + r.height, slot.z).project(cam).y * 0.5 + 0.5) * size.height;
        out.half = Math.max(0, out.bottom - fullTop) * (media === 'splat' ? 0.3 : r.aspect * 0.5 * 0.92) * r.scale;
        out.shown = s.mode === 'enter' ? (reduce ? spot : clamp01(rise) * (local > L.lift ? 1 : 0.6)) : 0;
      }
    }
    sp.needsUpdate = true;
    sc.needsUpdate = true;
    sparks.points.visible = sparksOn;
    // Flat members (photos, videos) must not be seen from the side: the look-around stays within ±lookClamp of the
    // front while any are on stage. An all-splat line-up may be walked around freely.
    xp.lookClamp = flat ? L.lookClamp : 0;
    xp.splatsOn = splatsOn;

    // The instruments rise with the band, left to right, and sink with it.
    props.group.visible = true;
    for (const p of props.list) {
      let up: number;
      if (reduce) up = s.mode === 'enter' ? 1 : 0;
      else if (s.mode === 'enter') {
        const q = clamp01((age - L.enterDelay * 0.6 - p.order * L.instruments.stagger) / L.instruments.lift);
        up = q <= 0 ? 0 : easeOutBack(q);
      } else up = 1 - easeIn(clamp01((age - p.order * 0.02) / L.exitLift));
      p.mesh.visible = up > 0.001;
      p.mesh.position.y = p.y - L.instruments.depth * (1 - up);
      if (p.shadow) (p.shadow.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.8 * clamp01((up - 0.6) / 0.4);
    }
    haze.mesh.visible = true;
    (haze.m.uniforms.uColor.value as THREE.Color).copy(tmp.band).lerp(tmp.white, 0.5);
    haze.m.uniforms.uOpacity.value = (s.slots.some((q) => q.width) ? 0.05 : 0.22) * (s.mode === 'enter' ? clamp01(age / 0.8) : 1 - clamp01(age / 0.5));

    // After the last member: lights up in the band colour, beams moving again, a burst of pyro.
    if (s.mode === 'enter' && lastDone && !s.done) {
      s.done = true;
      xp.stageDim = 1;
      xp.beamsHold = false;
      if (!reduce) xp.pyroAt = performance.now();
    }

    // Camera framing while the line-up is on stage.
    const f = lineupFraming(s.slots, size.width / size.height, cam.fov);
    // Between two bands the camera stays at the stage; it only steps back when no band follows.
    xp.framing = s.mode === 'enter' || want >= 0 ? { ...f, amount: 1 } : null;

    if (s.mode === 'leave' && allGone) {
      s.mode = 'idle';
      s.band = -1;
      pool.forEach((r) => { release(r); r.root.visible = false; r.slot = null; });
      props.group.visible = false;
      haze.mesh.visible = false;
      xp.lookClamp = 0;
      xp.splatsOn = false;
      lineup.band = -1;
      lineup.hover = -1;
      emit();
    }
  });

  return (
    <group>
      {pool.map((r, i) => <primitive key={i} object={r.root} />)}
      <primitive object={props.group} />
      <primitive object={keep} />
      <primitive object={haze.mesh} />
      <primitive object={sparks.points} />
    </group>
  );
}
