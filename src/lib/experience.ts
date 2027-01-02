// Immersive mode (/experience): every number worth tuning, and how the scroll story is laid out.
// No three.js here, so the page shell can import it without loading the 3D bundle.

export const XP = {
  // Walk: screens of scrolling from the arrival in the crowd to the first band on the LED wall.
  walkScreens: 2,
  // How quickly the camera catches up with the scroll (higher = snappier, lower = floatier walk).
  follow: 2.6,
  // Seconds the page takes to glide to a step after a button or key press.
  glide: 0.9,
  // Head bob while walking: height in metres, and metres per step.
  bob: { height: 0.045, stride: 1.4 },
  // Cursor look-around in the scroll story (degrees), and how fast the head follows the cursor.
  look: { yaw: 25, pitch: 10, ease: 3 },
  // Free look ("Look around 360°"): degrees per dragged pixel, and the orbit's limits.
  orbit: { speed: 0.3, minRadius: 34, maxRadius: 42, minY: 2.8, maxY: 24 },
  // Scene sizes. Phones and small screens get the smaller numbers.
  // crowd: silhouettes in the mid crowd. phones: twinkling phone lights over the far crowd (no bodies there).
  crowd: { desktop: 500, mobile: 340 },
  beams: { desktop: 16, mobile: 12 },
  beamDimOnScreen: 0.5, // beam brightness while a band is on the LED wall (1 = no change)
  phones: { desktop: 220, mobile: 140 },
  // Crowd look. foreground: big blurred people just ahead of you (5–8). farFade: metres over which mid-crowd
  // bodies dissolve into the haze (beyond it only phone lights remain). rim: strength of the stage-light outline.
  // sway: body sway in metres; wave: how far raised hands wave, in metres.
  silhouettes: { foreground: 7, farFade: [30, 40], rim: 0.7, sway: 0.035, wave: 0.2 },
  confetti: { desktop: 520, mobile: 260 },
  fixtures: 16,
  // Highest device pixel ratio the canvas renders at.
  // min: desktops render at least this, so edges stay smooth on ordinary (1x) monitors too. Lower it if a GPU struggles.
  // slowFrame: when frames take longer than this (seconds) for two seconds running, resolution drops a step, to `floor` at most.
  dpr: { min: 1.5, desktop: 2, mobile: 1, floor: 0.75, slowFrame: 0.0235 },
  // Edge smoothing (samples per pixel) on desktop, for thin neon and truss lines. 0 = off.
  smoothEdges: 4,
  // Field of view: landscape screens, and portrait phones (wider, so the stage still fits).
  fov: { landscape: 50, portrait: 70 },
  // Haze (fog density) and the LED glow (Bloom).
  fog: 0.008,
  bloom: { intensity: 0.85, radius: 0.5, threshold: 0.7 },
  // LED wall brightness (above 1 glows through Bloom; too high and text blurs).
  screenGlow: 0.92,
  vignette: { offset: 1.05, darkness: 1 },
  // Film grain over the whole frame (0 = none), so the filmed band members and the 3D share one "camera".
  grain: 0.035,
  // Depth of field while a band's members are on stage (desktop): blur per metre away from them, and its maximum.
  dof: { aperture: 0.00022, maxBlur: 0.0035 },
  // Beam colours before the first band (the photo's mix: white, blue, pink, amber). Each band's own colour is in
  // lineupBands (lib/event.ts) and tints the beams, haze and crowd rim light while that band is on the screen.
  arrivalColors: ['#FFFFFF', '#19AAF8', '#FF3D8B', '#FFB020'],
  // The LED wall's cross-fade between two bands, in seconds.
  screenFade: 0.8,
  // The band line-up on stage (a band's step; see MEMBERS_PLAN.md). Distances in metres, times in seconds.
  lineup: {
    height: 1.85, // the tallest a member can be, for framing the camera
    // A member's real height: members[].height, kept within min…max (people on a stage read as 1.70–1.85 m).
    person: { height: 1.78, min: 1.7, max: 1.85 },
    spacing: { wide: 1.7, portrait: 1.05 }, // between members in the front row
    maxWidth: 14, // the front row never gets wider than this
    front: -3, // stage z of the middle of the front row, 6 m in front of the arch screen (at -9); the ends curve back by `arc`
    arc: 1.5,
    riser: { w: 3.2, d: 2.2, h: 0.9, z: -7.4 }, // the drum riser, back centre
    dimTo: 0.2, // stage light level while the members come on
    enterDelay: 0.35, // after the step starts, before the first member
    stagger: 0.18, // between members coming on, left to right
    lift: 0.6, // a member's rise from under the stage
    overshoot: 1.5, // how far the rise overshoots before it settles (easeOutBack strength)
    warm: 0.5, // white spotlight → band colour, after the rise
    instruments: { stagger: 0.09, lift: 0.7, depth: 3.2 }, // between instruments, each one's rise, and from how far below (m)
    exitStagger: 0.09, // between members sinking away, in reverse order
    exitLift: 0.3, // a member's sink
    hoverScale: 1.04,
    dimOthers: 0.72, // light level of the other members while one is hovered or focused
    light: 0.8, // photo / video brightness under its spotlight (higher blooms white clothes)
    ambient: 0.22, // how much of the stage's mood colour also falls on the members
    lookClamp: 35, // degrees either side of the stage front the look-around may turn while flat members are on stage
    rim: 0.45, // band-coloured backlight on the edges of silhouettes only (photos and videos have none: it reads as an outline)
    // A group photo (one cut-out of the whole band). light, lift: brightness, and how
    // much dark clothes are opened up (1 = as shot, lower = brighter shadows). Keep light under the bloom threshold
    // (0.7), or faces and white prints glow. floor: the light pool's colour, picked up from the backdrop.
    // The rig on them: key = front light from above, left / right = the backdrop's colours wrapping in from the sides
    // (side: how strongly), bounce = floor colour on the lower legs. beam, pool: their
    // spotlight's shaft and its light on the floor. skin: how far
    // bright parts come down (1 = not at all), colour strength of skin, and how much of that correction is used.
    group: { light: 0.76, lift: 0.78, floor: '#C58FD6', key: '#FFEFDF', skin: [0.62, 1.2, 0.8], left: '#4A6CFF', right: '#FF3A78', side: 1.6, bounce: 0.3, beam: 0.24, pool: 0.38 },
    depth: 0.25, // relief from a depth map, desktop only
    texture: { desktop: 2048, mobile: 1024 }, // longest side of a member photo once loaded
    // Camera while the members are on: far enough back that the whole arch screen is in shot, the same for every band.
    // eye: height above the deck (about where the band photos were taken from, so the feet land on the floor).
    // back: metres from the arch screen (portrait: as far as it takes to fit `archWidth` metres across). The camera moves
    // further back by itself for a wide line-up. top: where the top of the arch sits, as a share of the half-screen
    // above the middle (1 = the very top edge). margin, fill: room beside the line-up (the HUD's side panels need it).
    camera: { eye: 1.2, back: 14.5, archWidth: 9.2, top: { wide: 0.9, portrait: 0.6 }, margin: 0.6, ease: 2.2, fill: { wide: 0.7, portrait: 0.94 } },
  },
} as const;

// ── The story ──
// One screen of scroll per step: arrival, the walk, then one step per band (its name, logo and members together), then the ending.
export type Step =
  | { kind: 'arrival'; index: number }
  | { kind: 'walk'; index: number }
  | { kind: 'members'; index: number; band: number }
  | { kind: 'ending'; index: number };

/** The story for a line-up of `bands` bands. ending: the last step; firstBand: the first band's step. */
export function makeStory(bands: number) {
  const steps: Step[] = [
    { kind: 'arrival', index: 0 },
    ...Array.from({ length: XP.walkScreens - 1 }, (_, i) => ({ kind: 'walk' as const, index: i + 1 })),
    ...Array.from({ length: bands }, (_, band) => ({ kind: 'members' as const, band, index: XP.walkScreens + band })),
    { kind: 'ending', index: XP.walkScreens + bands },
  ];
  return { steps, firstBand: XP.walkScreens, ending: steps.length - 1, simpleSteps: bands + 2 };
}
export type Story = ReturnType<typeof makeStory>;

/** How far along the camera path (0–1) a scroll position (in steps, fractional) puts you. The walk covers most of
 *  the way; the band steps creep closer; the ending reaches the front barrier. */
export function pathAt(step: number, story: { firstBand: number; ending: number }) {
  const keys: [number, number][] = [[0, 0], [story.firstBand, 0.78], [story.ending - 1, 0.93], [story.ending, 1]];
  if (step <= 0) return 0;
  for (let i = 1; i < keys.length; i++) {
    const [s1, u1] = keys[i];
    const [s0, u0] = keys[i - 1];
    if (step <= s1) return u0 + ((step - s0) / (s1 - s0)) * (u1 - u0);
  }
  return 1;
}

export const pad2 = (n: number) => String(n).padStart(2, '0');

// The visitor's last choice between the normal site and the experience. Remembered, never used to redirect.
export const MODE_KEY = 'gpc-mode';
export function rememberMode(mode: 'normal' | 'immersive') {
  try { localStorage.setItem(MODE_KEY, mode); } catch {}
}

// Official brand artwork the stage uses when it exists in public/ (the page checks on the server, so a missing file
// is never requested). sign: the roof's neon sign; without it the sign is drawn as outlined text. logo: the intro
// title, first one found; without any, a text placeholder. screen: the arch screen before the first band.
export const BRAND = {
  sign: '/brand/cholo-sign.svg',
  logo: ['/brand/cholo-logo.png', '/brand/cholo-bangladesh-480.webp'],
  screen: '/brand/cholo-bangladesh.png',
} as const;
