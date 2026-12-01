// Delta Chorus: the seeded field shared by the live hero (DeltaField) and per-pass art (PassArt).
// See docs/art/delta-chorus.md for the idea behind every number here.

/** 32-bit string hash (FNV-1a) so a pass ID becomes a repeatable seed. */
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Small, fast seeded PRNG (mulberry32). Same seed, same sequence, every device. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 3D gradient noise (Perlin, improved), seeded. Returns roughly -1..1. Third axis is time. */
export function noise3(seed: number) {
  const rand = rng(seed);
  const p = new Uint8Array(512);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];

  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a: number, b: number, t: number) => a + t * (b - a);
  const grad = (h: number, x: number, y: number, z: number) => {
    const g = h & 15;
    const u = g < 8 ? x : y;
    const v = g < 4 ? y : g === 12 || g === 14 ? x : z;
    return ((g & 1) ? -u : u) + ((g & 2) ? -v : v);
  };

  return (x: number, y: number, z: number) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z;
    const B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z), u), lerp(grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1), u), lerp(grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1), u), v),
      w,
    );
  };
}

export type FieldOptions = {
  seed: number;
  /** Downstream direction in radians (π/2 = straight down). */
  flow: number;
  /** Meander width: higher = tighter bends. */
  scale: number;
  /** Domain warp strength: how much the channels braid. */
  warp: number;
  /** How far the noise can turn a particle away from downstream (radians). */
  turn?: number;
};

/**
 * The river: an angle at every point. Coordinates are normalised (divide pixels by the short side),
 * so the same seed braids the same way on a phone and a monitor.
 */
export function field(o: FieldOptions) {
  const n = noise3(o.seed);
  const turn = o.turn ?? 1.9;
  return (x: number, y: number, t = 0) => {
    const sx = x * o.scale, sy = y * o.scale;
    // Noise sampled through noise: the warp is what makes currents split and rejoin.
    const wx = n(sx + 5.2, sy + 1.3, t) * o.warp;
    const wy = n(sx + 1.7, sy + 9.2, t) * o.warp;
    const course = n(sx + wx, sy + wy, t * 0.5);
    const eddy = n(sx * 2.7 + wy, sy * 2.7 + wx, t) * 0.35;
    return o.flow + (course + eddy) * turn;
  };
}

/** The site palette, ordered slow → fast. */
export const PALETTE = {
  ink: '#0E1116',
  indigo: '#2B2F8F',
  gp: '#19AAF8',
  sun: '#FFD23F',
  paper: '#F6F3EC',
  go: '#3DDC84',
} as const;

/** Each night gets its own current colour on passes. */
export const NIGHT_HUES: Record<number, [string, string]> = {
  1: [PALETTE.gp, PALETTE.sun],
  2: [PALETTE.sun, PALETTE.gp],
  3: [PALETTE.go, PALETTE.sun],
};
