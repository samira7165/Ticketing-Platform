// The stage, as one layout: every position and size of the Cholo Bangladesh stage (see STAGE_NOTES.md), in metres.
// Stage coordinates: origin = centre of the stage front edge, +x right, +y up, −z towards the back of the stage,
// +z towards the crowd. ORIGIN places that point in the world (the crowd and the camera walk use world coordinates).

export const ORIGIN_Z = -39.6; // so the round platform at the end of the runway stops just behind the front barrier

export const LAYOUT = {
  deck: { w: 24, d: 12, h: 1.8 },
  // 9 m in all: a 3 m wide runway out of the front centre, ending in a round platform (its centre at z = 6).
  runway: { w: 3, length: 9, platformR: 3, h: 1.2 },
  arch: { w: 10, h: 8.5, z: -9, outlineGap: 0.25 },
  // Pitched roof: eaves at x = ±span/2, ridge in the middle, from z = front (2 m cantilever) to z = back.
  roof: { span: 36, eave: 14, ridge: 19, front: 2, back: -12, tieDepth: 1.2 },
  towers: { x: 17, z: [0, -12], height: 16, size: 0.9 },
  // Thinner legs under the roof beside the arch (visible in the photo between the arch and the wings).
  legs: { x: 10.5, z: -1, size: 0.5 },
  sign: { width: 10, y: 15.6, z: 2.15 },
  wings: {
    inner: 6, outer: 32, z: -8, bend: 5, // the curve: z at the inner end, and how far the outer end comes forward
    rows: [1, 2.6, 4.2, 5.8, 7.4], // neon line heights, alternating red and green
    backRow: 1.5, // the second row of LED columns stands this far behind the first
    colWidth: [0.8, 2], colHeight: [3, 9], colDepth: 0.25,
    floating: 0.3, // share of columns that hang higher up as floating panels (as in the photo)
  },
  delay: { x: 42, z: 10, height: 13, size: 2, lamps: 6 },
  pyro: { fans: [-15, -7, 7, 15], cross: 3 },
  smoke: [-10, -4, 4, 10],
  fixtures: 16, // small lamps under the front eave beam
  truss: { chord: 0.045, lacing: 0.02, spacing: 1 }, // member radii; diagonal spacing (× section size)
  colors: {
    red: '#FF3355', green: '#22E06B', cyan: '#19D3F0', purple: '#5B4BFF', white: '#DDE6F0',
    truss: '#C9CED6', sky: '#05070D', spark: ['#FFE7A8', '#FFB347'], wash: '#FFD9A8',
  },
  // The look while a band's members are on stage: the green neon turns warm, the cyan LED columns deep violet (dimmer,
  // so they stay behind the band), and the light on the deck warm white.
  show: { green: '#FF9A4D', red: '#FF3D6E', led: '#5A2BD8', ledLevel: 0.6, deck: '#FFD8C2' },
  // Brightness of neon (above 1 glows through Bloom) and LED columns.
  glow: { neon: 1.45, led: 0.78, sign: 1.5 },
  // Lights: the warm front wash on the truss (two spots from front of house), and the light over the deck.
  light: { wash: 0.9, stage: 90 },
  // Beat for the neon and LED pulse, per band (beats per minute); idle before the first band.
  bpm: { idle: 100, bands: [118, 124, 96, 128, 110, 132] },
  // Pyro: particles per emitter (desktop; phones get half), and how long a cue fires (seconds).
  sparks: { fan: 650, cross: 700, life: [1.5, 2.3], speed: [15, 19], gravity: 9.8, trail: 0.12 },
  cues: { band: 3.2, ending: 4, arrival: 1.4, endingEvery: 6 },
} as const;

const R = LAYOUT.roof;
/** Height of the roof's top edge (the rafters) at x. */
export const roofY = (x: number) => R.eave + (R.ridge - R.eave) * Math.max(0, 1 - Math.abs(x) / (R.span / 2));

const Wg = LAYOUT.wings;
/** Where the wing stands (z) at x: straight beside the arch, curving towards the crowd at the outer ends. */
export const wingZ = (x: number) => {
  const t = Math.min(1, Math.max(0, (Math.abs(x) - Wg.inner) / (Wg.outer - Wg.inner)));
  return Wg.z + Wg.bend * t * t;
};

/** Floor height at a stage point: on the deck, or on the ground. */
export const groundY = (x: number, z: number) => (Math.abs(x) <= LAYOUT.deck.w / 2 && z <= 0 && z >= -LAYOUT.deck.d ? LAYOUT.deck.h : 0);
